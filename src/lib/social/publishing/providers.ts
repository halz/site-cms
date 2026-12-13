import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { metaGraphVersion } from "../config";
import { fetchJson, SocialApiError } from "../http";

// LP の読み取り専用連携とは別の同意・トークン。呼び出し元は state をセッションと
// 照合し、トークンを含むアカウント全体を暗号化して保管する。
export type Provider = "instagram" | "facebook" | "x";
export type SocialAccount = {
  provider: Provider;
  accountId: string;
  displayName: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms
  unified?: boolean;
  configId?: string;
  clientBusinessId?: string;
};
type Callback = { code: string; redirectUri: string; verifier: string };
type Token = { access_token: string; refresh_token?: string; expires_in?: number };

const xApi = "https://api.x.com/2";
const fbApi = () => "https://graph.facebook.com/" + metaGraphVersion();
const igApi = () => "https://graph.instagram.com/" + metaGraphVersion();
const env = (key: string) => process.env[key]?.trim() || "";
function credentials(provider: Provider) {
  const key = provider === "x" ? "X_CLIENT" : provider.toUpperCase() + "_APP";
  return { client_id: env(key + "_ID"), client_secret: env(key + "_SECRET") };
}

export function isConfigured(provider: Provider) {
  const app = credentials(provider);
  return !!(app.client_id && app.client_secret);
}

function requireApp(provider: Provider) {
  if (!isConfigured(provider)) throw new SocialApiError("投稿用のアプリ設定がありません");
  return credentials(provider);
}

function query(url: string, params: Record<string, string>) {
  return url + "?" + new URLSearchParams(params);
}

export function startOAuth(provider: Provider, redirectUri: string) {
  const { client_id } = requireApp(provider);
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const common = { client_id, redirect_uri: redirectUri, response_type: "code", state };
  let url: string;
  if (provider === "x") {
    url = query("https://x.com/i/oauth2/authorize", {
      ...common, scope: "tweet.read tweet.write users.read offline.access",
      code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
  } else if (provider === "instagram" && !env("INSTAGRAM_CONFIG_ID")) {
    url = query("https://www.instagram.com/oauth/authorize", {
      ...common, scope: "instagram_business_basic,instagram_business_content_publish",
    });
  } else {
    const config_id = env(provider.toUpperCase() + "_CONFIG_ID");
    url = query("https://www.facebook.com/dialog/oauth", {
      ...common, ...(config_id ? { config_id } : { scope: "pages_show_list,pages_read_engagement,pages_manage_posts" }),
    });
  }
  return { url, state, verifier };
}

// プロバイダーの応答・認可 URL・トークンはエラーに載せない。投稿は自動再送しない。
async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  let result: T;
  try {
    result = await fetchJson<T>(url, { ...init, redirect: "error", timeoutMs: 10000 }, (status, body) => {
      const code = (body as { error?: { code?: number } })?.error?.code;
      if (status === 401 || status === 403 || code === 190) return "投稿権限を確認して再接続してください";
      if (status === 429) return "SNS の呼び出し上限に達しました";
      return "SNS がリクエストを拒否しました（" + status + "）";
    });
  } catch (e) {
    if (e instanceof SocialApiError && e.status) throw new SocialApiError(e.message, e.status);
    throw new SocialApiError("SNS からの応答を確認できません。再送前に投稿先を確認してください");
  }
  if (!result || typeof result !== "object" || "error" in result) throw invalid();
  return result;
}
const invalid = () => new SocialApiError("SNS の応答を確認できません。投稿先の状態を確認してください");
const bearer = (token: string) => ({ Authorization: "Bearer " + token });
function required(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw invalid();
  return value;
}
function numeric(value: unknown): string {
  if (!/^\d{1,40}$/.test(required(value))) throw invalid();
  return String(value);
}
function tokenFields(t: Token) {
  return {
    accessToken: required(t?.access_token),
    ...(t?.expires_in && t.expires_in > 0 ? { expiresAt: Date.now() + 1000 * t.expires_in } : {}),
  };
}

async function xToken(params: Record<string, string>) {
  const { client_id, client_secret } = requireApp("x");
  const auth = Buffer.from(client_id + ":" + client_secret).toString("base64");
  const token = await request<Token>(xApi + "/oauth2/token", {
    method: "POST", headers: { Authorization: "Basic " + auth }, body: new URLSearchParams(params),
  });
  if (!token.expires_in) throw invalid();
  return { ...tokenFields(token), refreshToken: token.refresh_token || params.refresh_token };
}

async function directInstagram({ code, redirectUri }: Callback): Promise<SocialAccount[]> {
  const app = requireApp("instagram");
  const body = new FormData();
  for (const [k, v] of Object.entries({ ...app, code, grant_type: "authorization_code", redirect_uri: redirectUri })) body.set(k, v);
  const raw = await request<Token & { data?: Token[] }>("https://api.instagram.com/oauth/access_token", { method: "POST", body });
  const token = await request<Token>(query("https://graph.instagram.com/access_token", {
    grant_type: "ig_exchange_token", client_secret: app.client_secret, access_token: required((raw.data?.[0] ?? raw).access_token),
  }));
  const fields = tokenFields(token);
  if (!fields.expiresAt) throw invalid();
  const profile = await request<{ user_id: string; username: string }>(igApi() + "/me?fields=user_id,username", { headers: bearer(fields.accessToken) });
  return [{ provider: "instagram", accountId: numeric(profile.user_id), displayName: required(profile.username), ...fields }];
}

function graphAuth(url: string, token: string, secret: string) {
  const target = new URL(url);
  target.searchParams.set("appsecret_proof", createHmac("sha256", secret).update(token).digest("hex"));
  return target.toString();
}

type Page = { id: string; name?: string; username?: string; access_token?: string; tasks?: string[] };
type Pages = { data: Page[]; paging?: { next?: string; cursors?: { after?: string } } };

async function businessAccounts(provider: "instagram" | "facebook", { code, redirectUri }: Callback): Promise<SocialAccount[]> {
  const app = requireApp(provider);
  const endpoint = fbApi() + "/oauth/access_token";
  const short = await request<Token>(query(endpoint, { ...app, code, redirect_uri: redirectUri }));
  const unified = provider === "instagram";
  const token = unified ? short : await request<Token>(query(endpoint, {
    ...app, grant_type: "fb_exchange_token", fb_exchange_token: required(short.access_token),
  }));
  const fields = tokenFields(token);
  const get = <T>(path: string) => request<T>(graphAuth(fbApi() + path, fields.accessToken, app.client_secret), { headers: bearer(fields.accessToken) });
  const clientBusinessId = unified ? numeric((await get<{ client_business_id: string }>("/me?fields=client_business_id")).client_business_id) : undefined;
  const path = unified ? "/me/assigned_instagram_accounts?fields=id,username" : "/me/accounts?fields=id,name,access_token,tasks";
  const accounts: SocialAccount[] = [];
  let after = "";
  // 応答の next URL はたどらず、同じホストにカーソルだけを渡す。
  for (let i = 0; i < 5; i++) {
    const page = await get<Pages>(path + "&limit=100" + (after ? "&after=" + encodeURIComponent(after) : ""));
    if (!Array.isArray(page.data)) throw invalid();
    for (const row of page.data) {
      if (unified) {
        accounts.push({ provider, accountId: numeric(row.id), displayName: required(row.username), ...fields, unified, clientBusinessId, configId: env("INSTAGRAM_CONFIG_ID") });
      } else if (row.access_token && row.tasks?.some(t => t === "CREATE_CONTENT" || t === "PROFILE_PLUS_CREATE_CONTENT")) {
        accounts.push({ provider, accountId: numeric(row.id), displayName: required(row.name), accessToken: required(row.access_token) });
      }
    }
    if (!page.paging?.next || !page.paging.cursors?.after) break;
    after = page.paging.cursors.after;
  }
  if (!accounts.length) throw new SocialApiError("投稿できるアカウントがありません。共有先と投稿権限を確認してください");
  return accounts;
}

export async function finishOAuth(provider: Provider, callback: Callback): Promise<SocialAccount[]> {
  if (provider === "instagram" && !env("INSTAGRAM_CONFIG_ID")) return directInstagram(callback);
  if (provider !== "x") return businessAccounts(provider, callback);
  const fields = await xToken({
    grant_type: "authorization_code", code: callback.code, redirect_uri: callback.redirectUri, code_verifier: required(callback.verifier),
  });
  if (!fields.refreshToken) throw new SocialApiError("予約投稿のために X のオフラインアクセスを許可してください");
  const me = await request<{ data: { id: string; username: string } }>(xApi + "/users/me", { headers: bearer(fields.accessToken) });
  return [{ provider, accountId: numeric(me.data?.id), displayName: required(me.data?.username), ...fields }];
}

export async function refreshAccount(account: SocialAccount): Promise<SocialAccount> {
  if (account.provider === "x" && account.refreshToken) {
    return { ...account, ...await xToken({ grant_type: "refresh_token", refresh_token: account.refreshToken }) };
  }
  if (account.provider === "instagram" && !account.unified) {
    const next = await request<Token>(query("https://graph.instagram.com/refresh_access_token", {
      grant_type: "ig_refresh_token", access_token: account.accessToken,
    }));
    const fields = tokenFields(next);
    if (!fields.expiresAt) throw invalid();
    return { ...account, ...fields };
  }
  if (!account.expiresAt || account.expiresAt > Date.now() + 60_000) return account;
  throw new SocialApiError("投稿先の接続期限です。再接続してください");
}

type Content = { text: string; imageUrl?: string | null };

export async function publishPost(account: SocialAccount, { text, imageUrl }: Content): Promise<{ id: string }> {
  const { provider, accessToken, accountId } = account;
  const headers = bearer(required(accessToken));
  if (!text.trim() && !imageUrl) throw new SocialApiError("投稿内容がありません");
  if (account.expiresAt && account.expiresAt <= Date.now()) throw new SocialApiError("投稿先に再接続してください");
  if (provider === "x") {
    if (imageUrl) throw new SocialApiError("X はテキスト投稿のみ対応しています");
    const result = await request<{ data: { id: string } }>(xApi + "/tweets", {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ text }),
    });
    return { id: numeric(result.data?.id) };
  }

  if (imageUrl) {
    const url = URL.canParse(imageUrl) ? new URL(imageUrl) : null;
    if (url?.protocol !== "https:" || url.username || url.password) throw new SocialApiError("画像は公開 HTTPS URL を指定してください");
  }
  const direct = provider === "instagram" && !account.unified;
  const graph = (path: string) => direct ? igApi() + path : graphAuth(fbApi() + path, accessToken, requireApp(provider).client_secret);
  const post = (path: string, params: Record<string, string>) => request<{ id: string; post_id?: string }>(
    graph("/" + numeric(accountId) + "/" + path), { method: "POST", headers, body: new URLSearchParams(params) },
  );
  if (provider === "facebook") {
    const result = imageUrl ? await post("photos", { url: imageUrl, caption: text }) : await post("feed", { message: text });
    return { id: required(result.post_id ?? result.id) };
  }
  if (!imageUrl) throw new SocialApiError("Instagram には公開 JPEG 画像が必要です");
  const container = numeric((await post("media", { image_url: imageUrl, caption: text })).id);
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await sleep(1500);
    const { status_code } = await request<{ status_code: string }>(graph("/" + container + "?fields=status_code"), { headers });
    if (status_code === "FINISHED") {
      const result = await post("media_publish", { creation_id: container });
      return { id: numeric(result.id) };
    }
    if (status_code !== "IN_PROGRESS") throw new SocialApiError("Instagram 画像の処理に失敗しました。画像と投稿先を確認してください");
  }
  throw new SocialApiError("Instagram 画像の準備が完了しなかったため投稿していません");
}
