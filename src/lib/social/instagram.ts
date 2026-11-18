import "server-only";
import { sniffImageType } from "@/lib/domain/lp";
import { instagramApp, metaGraphVersion, type AppCredentials } from "./config";
import { fetchBytes, fetchJson, SocialApiError } from "./http";
import { claimSync, finishSync, getConnection, insertInstagramMedia, knownMediaIds, saveConnection, updateConnection, updateInstagramMediaMeta } from "./store";

// Instagram(Instagram ログインの API)。店のアカウントはプロアカウント(ビジネス・クリエイター)が必要。
// 使う権限は instagram_business_basic だけ(プロフィールと投稿を読む)。
// トークン: 1 時間のトークン → 60 日のトークンに交換。期限が近づいたら延長する(60 日放っておくと延長できず、つなぎ直しになる)

const SCOPE = "instagram_business_basic";
/** LP に並べる・ギャラリーに取り込める投稿の数(新しい順) */
export const INSTAGRAM_FETCH_LIMIT = 24;
const IMAGE_MAX_BYTES = 6 * 1024 * 1024;
/** 期限まで 30 日を切ったら延長する */
const REFRESH_BEFORE_DAYS = 30;

const graph = (path: string, params: Record<string, string>) => `https://graph.instagram.com/${metaGraphVersion()}${path}?${new URLSearchParams(params)}`;

function describe(status: number, body: unknown): string {
  const e = (body as { error?: { code?: number; message?: string; error_subcode?: number } } | null)?.error;
  if (status === 400 && e?.code === 190) return "Instagram の接続の期限が切れました。もう一度接続してください";
  if (e?.code === 4 || e?.code === 17 || status === 429) return "Instagram の呼び出し回数の上限に達しました。しばらくしてからお試しください";
  if (status === 400 && /redirect_uri/i.test(e?.message ?? "")) return "Instagram のアプリに、この管理画面の戻り先 URL が登録されていません（提供側の設定）";
  return `Instagram がエラーを返しました（${status}）`;
}

export function instagramAuthorizeUrl(app: AppCredentials, redirectUri: string, state: string): string {
  const q = new URLSearchParams({ client_id: app.id, redirect_uri: redirectUri, response_type: "code", scope: SCOPE, state });
  return `https://www.instagram.com/oauth/authorize?${q}`;
}

type TokenAnswer = { access_token?: string; user_id?: string | number; data?: { access_token?: string; user_id?: string | number }[] };
type LongToken = { access_token: string; expires_in?: number };
type Profile = { user_id?: string; id?: string; username?: string; name?: string; account_type?: string; followers_count?: number; media_count?: number };

const expiresAt = (sec: number | undefined) => new Date(Date.now() + (sec ?? 60 * 86400) * 1000).toISOString();

/** 認可コードを 60 日のトークンに換えて、接続を保存する */
export async function connectInstagram(code: string, redirectUri: string): Promise<{ username: string }> {
  const app = await instagramApp();
  if (!app) throw new SocialApiError("Instagram 連携のアプリが設定されていません（提供側の設定）");
  const form = new URLSearchParams({ client_id: app.id, client_secret: app.secret, grant_type: "authorization_code", redirect_uri: redirectUri, code });
  const short = await fetchJson<TokenAnswer>("https://api.instagram.com/oauth/access_token", { method: "POST", body: form }, describe);
  const first = short.data?.[0] ?? short;
  if (!first.access_token) throw new SocialApiError("Instagram からトークンを受け取れませんでした");
  const long = await fetchJson<LongToken>(
    `https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: app.secret, access_token: first.access_token })}`,
    {},
    describe,
  );
  const profile = await fetchProfile(long.access_token);
  if (profile.account_type && !["BUSINESS", "MEDIA_CREATOR", "CREATOR"].includes(profile.account_type)) {
    throw new SocialApiError("プロアカウント（ビジネス・クリエイター）の Instagram だけ接続できます。Instagram のアプリの設定でプロアカウントに切り替えてください");
  }
  const username = profile.username ?? "";
  await saveConnection({
    provider: "instagram",
    accountId: String(profile.user_id ?? profile.id ?? first.user_id ?? ""),
    accountName: username,
    locationName: null,
    locationTitle: null,
    accessToken: long.access_token,
    refreshToken: null,
    tokenExpiresAt: expiresAt(long.expires_in),
    meta: { followers: profile.followers_count ?? null, mediaCount: profile.media_count ?? null, name: profile.name ?? null },
  });
  return { username };
}

async function fetchProfile(token: string): Promise<Profile> {
  return fetchJson<Profile>(graph("/me", { fields: "user_id,username,name,account_type,followers_count,media_count", access_token: token }), {}, describe);
}

/** 期限が近いトークンを延長する(延長できたら新しいトークン) */
async function freshToken(conn: { accessToken: string; tokenExpiresAt: string | null }): Promise<string> {
  const exp = conn.tokenExpiresAt ? Date.parse(conn.tokenExpiresAt) : 0;
  if (exp && exp < Date.now()) throw new SocialApiError("Instagram の接続の期限が切れました。もう一度接続してください");
  if (exp && exp - Date.now() > REFRESH_BEFORE_DAYS * 86400_000) return conn.accessToken;
  const r = await fetchJson<LongToken>(
    `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: conn.accessToken })}`,
    {},
    describe,
  );
  await updateConnection("instagram", { accessToken: r.access_token, tokenExpiresAt: expiresAt(r.expires_in) });
  return r.access_token;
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

export type SyncResult = { ok: true; added: number } | { ok: false; error: string } | { ok: true; skipped: true };

/**
 * 新しい投稿の写真を取り込み、フォロワー数などを更新する。トークンの延長もここで行う。
 * staleMinutes 分以内に取り込んだばかりなら何もしない(force = 今すぐ)
 */
export async function syncInstagram(opts: { force?: boolean; staleMinutes?: number } = {}): Promise<SyncResult> {
  const conn = await getConnection("instagram");
  if (!conn) return { ok: false, error: "Instagram は接続されていません" };
  if (!(await claimSync("instagram", opts.staleMinutes ?? 60, opts.force))) return { ok: true, skipped: true };
  try {
    const token = await freshToken(conn);
    const profile = await fetchProfile(token);
    const list = await fetchJson<{ data?: Media[] }>(
      graph("/me/media", {
        fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}",
        limit: String(INSTAGRAM_FETCH_LIMIT),
        access_token: token,
      }),
      {},
      describe,
    );
    const known = await knownMediaIds();
    let added = 0;
    for (const m of list.data ?? []) {
      if (!m.id || !m.permalink || !/^https:\/\/(www\.)?instagram\.com\//.test(m.permalink)) continue;
      const post = { id: m.id, mediaType: m.media_type ?? "IMAGE", caption: m.caption?.slice(0, 2200) ?? null, permalink: m.permalink, postedAt: m.timestamp ? new Date(m.timestamp).toISOString() : new Date().toISOString() };
      if (known.has(m.id)) {
        await updateInstagramMediaMeta(post);
        continue;
      }
      const url = imageOf(m);
      const bytes = url ? await fetchBytes(url, IMAGE_MAX_BYTES) : null;
      const type = bytes ? sniffImageType(bytes) : null;
      if (!bytes || !type) continue; // 取れなかった写真は次の取り込みで試す
      await insertInstagramMedia({ ...post, contentType: type, data: bytes });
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
