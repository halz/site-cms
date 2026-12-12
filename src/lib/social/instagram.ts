import "server-only";
import { createHmac } from "node:crypto";
import { sniffImageType } from "@/lp/public-edge";
import { instagramApp, metaGraphVersion, type MetaAppCredentials } from "./config";
import { fetchBytes, fetchJson, SocialApiError } from "./http";
import { claimSync, type Connection, finishSync, getConnection, insertImagelessInstagramMedia, insertInstagramMedia, knownMedia, saveConnection, setInstagramImage, updateConnection, updateInstagramMediaMeta } from "./store";

// Instagram(「Instagram API(統合ログイン)」= Facebook ログイン for Business)。
// 新しい Meta アプリでは「Instagram ログインの API」は使えないため、こちらを使う。
//   ログイン: www.facebook.com/dialog/oauth に Meta アプリ ID と設定 ID(config_id)を付けて送り出す
//   トークン: 戻ってきたコードを、サーバーから graph.facebook.com でビジネス連携のシステムユーザーのトークン(SUAT)に換える
//   アカウント: /me/assigned_instagram_accounts(お店がログイン中に共有した Instagram プロアカウント)
//   取得: graph.facebook.com/<Instagram アカウント ID> と /media(読むだけ。権限は instagram_basic)
// トークンの期限は設定(config_id)で決まる。切れたら、つなぎ直してもらう

/** LP に並べる・ギャラリーに取り込める投稿の数(新しい順) */
export const INSTAGRAM_FETCH_LIMIT = 24;
const IMAGE_MAX_BYTES = 6 * 1024 * 1024;

/** graph.facebook.com の URL。appsecret_proof(トークンとアプリシークレットの署名)を付けて、トークンだけでは呼べないようにする */
function graph(path: string, token: string, params: Record<string, string>, secret: string | null): string {
  const q = new URLSearchParams({ ...params, access_token: token });
  if (secret) q.set("appsecret_proof", createHmac("sha256", secret).update(token).digest("hex"));
  return `https://graph.facebook.com/${metaGraphVersion()}${path}?${q}`;
}

const RECONNECT = "Instagram の接続が切れました（期限切れ・お店側での連携の解除など）。もう一度接続してください";

function describe(status: number, body: unknown): string {
  const e = (body as { error?: { code?: number; message?: string; error_subcode?: number } } | null)?.error;
  if (e?.code === 190 || status === 401) return RECONNECT;
  if (e?.code === 4 || e?.code === 17 || e?.code === 32 || status === 429) return "Instagram の呼び出し回数の上限に達しました。しばらくしてからお試しください";
  if (/redirect_uri/i.test(e?.message ?? "")) return "Meta のアプリに、この管理画面の戻り先 URL が登録されていません（提供側の設定）";
  if (e?.code === 10 || e?.code === 200) return "Instagram の読み取りが許可されていません（Meta のアプリの権限 instagram_basic・テスターの承認を確かめてください）";
  return `Instagram（Meta）がエラーを返しました（${status}）`;
}

/** ログインの URL(Facebook ログイン for Business の画面。Instagram でも Facebook でもログインできる) */
export function instagramAuthorizeUrl(app: MetaAppCredentials, redirectUri: string, state: string): string {
  const q = new URLSearchParams({ client_id: app.id, config_id: app.configId, redirect_uri: redirectUri, response_type: "code", state });
  return `https://www.facebook.com/dialog/oauth?${q}`;
}

type TokenAnswer = { access_token?: string; token_type?: string; expires_in?: number };
type Account = { id: string; username?: string };
type Profile = { id?: string; username?: string; name?: string; followers_count?: number; media_count?: number };

export type InstagramAccount = { id: string; username: string };

/** 認可コードをトークンに換えて、お店が共有した Instagram アカウントを確かめ、接続を保存する(複数あれば 1 つ目) */
export async function connectInstagram(code: string, redirectUri: string): Promise<{ username: string }> {
  const app = await instagramApp();
  if (!app) throw new SocialApiError("Instagram 連携のアプリが設定されていません（提供側の設定）");
  const t = await fetchJson<TokenAnswer>(
    `https://graph.facebook.com/${metaGraphVersion()}/oauth/access_token?${new URLSearchParams({ client_id: app.id, client_secret: app.secret, redirect_uri: redirectUri, code })}`,
    {},
    describe,
  );
  if (!t.access_token) throw new SocialApiError("Meta からトークンを受け取れませんでした。もう一度接続してください");
  const token = t.access_token;
  const me = await fetchJson<{ client_business_id?: string; id?: string }>(graph("/me", token, { fields: "client_business_id" }, app.secret), {}, describe);
  const assigned = await fetchJson<{ data?: Account[] }>(graph("/me/assigned_instagram_accounts", token, { fields: "id,username" }, app.secret), {}, describe);
  const accounts: InstagramAccount[] = (assigned.data ?? []).filter((a) => /^\d{1,40}$/.test(a.id)).map((a) => ({ id: a.id, username: a.username ?? "" }));
  if (!accounts.length) throw new SocialApiError("Instagram のアカウントが共有されていません。ログインの途中で、お店の Instagram（プロアカウント）を選んでください");
  const first = accounts[0];
  const profile = await fetchProfile(first.id, token, app.secret);
  await saveConnection({
    provider: "instagram",
    accountId: first.id,
    accountName: profile.username ?? first.username,
    locationName: null,
    locationTitle: null,
    accessToken: token,
    refreshToken: null,
    tokenExpiresAt: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null, // 期限なしのトークンなら null
    meta: { clientBusinessId: me.client_business_id ?? null, accounts, followers: profile.followers_count ?? null, mediaCount: profile.media_count ?? null, name: profile.name ?? null },
  });
  return { username: profile.username ?? first.username };
}

async function fetchProfile(igId: string, token: string, secret: string | null): Promise<Profile> {
  return fetchJson<Profile>(graph(`/${igId}`, token, { fields: "id,username,name,followers_count,media_count" }, secret), {}, describe);
}

/** 共有された Instagram アカウントが複数あるとき、使うアカウントを選ぶ(次の取り込みから) */
export async function chooseInstagramAccount(id: string): Promise<InstagramAccount> {
  const conn = await getConnection("instagram");
  const accounts = ((conn?.meta?.accounts ?? []) as InstagramAccount[]).filter((a) => a.id === id);
  if (!conn || !accounts.length) throw new SocialApiError("アカウントを選び直してください");
  await updateConnection("instagram", { accountId: accounts[0].id, accountName: accounts[0].username, lastSyncAt: null });
  return accounts[0];
}

/** 使えるトークン(期限のあるトークンが切れていたら、つなぎ直してもらう) */
function usableToken(conn: Connection): string {
  if (conn.tokenExpiresAt && Date.parse(conn.tokenExpiresAt) < Date.now()) throw new SocialApiError(RECONNECT);
  return conn.accessToken;
}

type Media = {
  id: string;
  caption?: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
  children?: { data?: { media_type?: string; media_url?: string; thumbnail_url?: string }[] };
};

/** 一覧に出す写真の URL(動画はサムネイル、複数枚の投稿は 1 枚目) */
function imageOf(m: Media): string | null {
  if (m.media_type === "VIDEO") return m.thumbnail_url ?? null;
  if (m.media_type === "CAROUSEL_ALBUM") {
    const c = m.children?.data?.[0];
    if (c) return c.media_type === "VIDEO" ? (c.thumbnail_url ?? null) : (c.media_url ?? null);
  }
  return m.media_url ?? null;
}

/** 写真を取りに行く(取れない・画像でないときは null) */
async function fetchImage(url: string): Promise<{ type: string; bytes: Uint8Array } | null> {
  const bytes = await fetchBytes(url, IMAGE_MAX_BYTES);
  const type = bytes ? sniffImageType(bytes) : null;
  return bytes && type ? { type, bytes } : null;
}

export type SyncResult = { ok: true; added: number } | { ok: false; error: string } | { ok: true; skipped: true };

/**
 * 新しい投稿の写真を取り込み、フォロワー数などを更新する。
 * staleMinutes 分以内に取り込んだばかりなら何もしない(force = 今すぐ)
 */
export async function syncInstagram(opts: { force?: boolean; staleMinutes?: number } = {}): Promise<SyncResult> {
  const conn = await getConnection("instagram");
  if (!conn) return { ok: false, error: "Instagram は接続されていません" };
  if (!(await claimSync("instagram", opts.staleMinutes ?? 60, opts.force))) return { ok: true, skipped: true };
  try {
    const token = usableToken(conn);
    const secret = (await instagramApp())?.secret ?? null;
    const profile = await fetchProfile(conn.accountId, token, secret);
    const list = await fetchJson<{ data?: Media[] }>(
      graph(
        `/${conn.accountId}/media`,
        token,
        { fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}", limit: String(INSTAGRAM_FETCH_LIMIT) },
        secret,
      ),
      {},
      describe,
    );
    const known = await knownMedia(); // ID → 画像があるか(false = 画像なしで保存した動画)
    let added = 0;
    for (const m of list.data ?? []) {
      if (!m.id || !m.permalink || !/^https:\/\/(www\.)?instagram\.com\//.test(m.permalink)) continue;
      const post = { id: m.id, mediaType: m.media_type ?? "IMAGE", caption: m.caption?.slice(0, 2200) ?? null, permalink: m.permalink, postedAt: m.timestamp ? new Date(m.timestamp).toISOString() : new Date().toISOString() };
      const url = imageOf(m);
      const had = known.get(m.id);
      if (had !== undefined) {
        await updateInstagramMediaMeta(post);
        // 画像なしで保存した投稿に、画像の URL が返ってきたら、画像を取って行を更新する(ふつうのタイルに変わる)。取れなければ、画像なしのまま次の取り込みで試す
        if (had === false && url) {
          const img = await fetchImage(url);
          if (img) await setInstagramImage(m.id, img.type, img.bytes);
        }
        continue;
      }
      if (!url) {
        // 画像の URL が 1 つも返らない動画(著作権のある音源つきなど)は、画像なしの行として保存する(代わりのタイルを出す)。ほかの種類は飛ばす
        if (post.mediaType === "VIDEO") {
          await insertImagelessInstagramMedia(post);
          added++;
        }
        continue;
      }
      const img = await fetchImage(url);
      if (!img) continue; // URL は返ったのに取れなかった写真は、次の取り込みで試す
      await insertInstagramMedia({ ...post, contentType: img.type, data: img.bytes });
      added++;
    }
    await updateConnection("instagram", {
      accountName: profile.username ?? conn.accountName,
      meta: { ...(conn.meta ?? {}), followers: profile.followers_count ?? null, mediaCount: profile.media_count ?? null, name: profile.name ?? null },
    });
    await finishSync("instagram", null);
    return { ok: true, added };
  } catch (e) {
    const msg = e instanceof SocialApiError ? e.message : "Instagram の取り込みに失敗しました";
    if (!(e instanceof SocialApiError)) console.error("[instagram] sync failed", e instanceof Error ? e.message : e);
    await finishSync("instagram", msg);
    return { ok: false, error: msg };
  }
}
