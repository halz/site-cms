import "server-only";
import {
  GOOGLE_METRICS,
  type GPeriod,
  type GSpecialPeriod,
  isPlaceId,
  lastMonths,
  monthlyMetrics,
  type MonthlyMetrics,
  starNumber,
} from "@/lib/domain/social";
import { googleApp, type AppCredentials } from "./config";
import { fetchJson, SocialApiError } from "./http";
import { claimSync, type Connection, finishSync, getConnection, pruneReviews, saveConnection, updateConnection, upsertReviews } from "./store";

// Google ビジネスプロフィール(Business Profile API)。提供側の Google Cloud プロジェクトで API の利用申請が承認されている必要がある。
// 権限は business.manage だけ。リフレッシュトークンで 1 時間ごとのアクセストークンを取り直す。

const SCOPE = "https://www.googleapis.com/auth/business.manage";
const ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1";
const INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";
const ACTIONS = "https://mybusinessplaceactions.googleapis.com/v1";
const V4 = "https://mybusiness.googleapis.com/v4";
const PERF = "https://businessprofileperformance.googleapis.com/v1";

function describe(status: number, body: unknown): string {
  const e = (body as { error?: { message?: string; status?: string } | string; error_description?: string } | null)?.error;
  const msg = typeof e === "object" ? (e?.message ?? "") : "";
  if (e === "invalid_grant") return "Google の接続が切れました（許可の取り消し・期限切れ）。もう一度接続してください";
  if (status === 401) return "Google の接続が切れました。もう一度接続してください";
  if (status === 403 && /has not been used|disabled|quota/i.test(msg)) return "Google の Business Profile API が使えません。提供側の利用申請が承認されているか確認してください";
  if (status === 403) return "このお店を編集する権限が Google アカウントにありません（オーナーか管理者のアカウントで接続してください）";
  if (status === 429) return "Google の呼び出し回数の上限に達しました。しばらくしてからお試しください";
  if (status === 404) return "Google にお店が見つかりませんでした。お店を選び直してください";
  return `Google がエラーを返しました（${status}）`;
}

export function googleAuthorizeUrl(app: AppCredentials, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: app.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

type Token = { access_token: string; expires_in?: number; refresh_token?: string };
const expiresAt = (sec: number | undefined) => new Date(Date.now() + ((sec ?? 3600) - 60) * 1000).toISOString();

async function tokenRequest(app: AppCredentials, params: Record<string, string>): Promise<Token> {
  return fetchJson<Token>("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: app.id, client_secret: app.secret, ...params }) }, describe);
}

/** 使えるアクセストークン(期限が近ければ取り直して保存する) */
async function accessToken(conn: Connection, force = false): Promise<string> {
  if (!force && conn.tokenExpiresAt && Date.parse(conn.tokenExpiresAt) > Date.now()) return conn.accessToken;
  const app = await googleApp();
  if (!app) throw new SocialApiError("Google 連携のアプリが設定されていません（提供側の設定）");
  if (!conn.refreshToken) throw new SocialApiError("Google の接続が切れました。もう一度接続してください");
  const t = await tokenRequest(app, { grant_type: "refresh_token", refresh_token: conn.refreshToken });
  await updateConnection("google", { accessToken: t.access_token, tokenExpiresAt: expiresAt(t.expires_in) });
  conn.accessToken = t.access_token;
  conn.tokenExpiresAt = expiresAt(t.expires_in);
  return t.access_token;
}

/** Google の API を呼ぶ(401 ならトークンを取り直して 1 回だけやり直す) */
async function call<T>(conn: Connection, url: string, init: RequestInit = {}): Promise<T> {
  const run = async (force: boolean) =>
    fetchJson<T>(url, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${await accessToken(conn, force)}`, "content-type": "application/json" } }, describe);
  try {
    return await run(false);
  } catch (e) {
    if (e instanceof SocialApiError && e.status === 401) return run(true);
    throw e;
  }
}

export type GoogleLocation = {
  account: string;
  accountName: string;
  location: string;
  title: string;
  address: string;
  placeId: string | null;
  mapsUri?: string | null;
};

type ApiLocation = {
  name: string;
  title?: string;
  storefrontAddress?: { administrativeArea?: string; locality?: string; addressLines?: string[] };
  metadata?: { placeId?: string; mapsUri?: string };
  regularHours?: { periods?: GPeriod[] };
  specialHours?: { specialHourPeriods?: GSpecialPeriod[] };
};

const addressOf = (l: ApiLocation) => [l.storefrontAddress?.administrativeArea, l.storefrontAddress?.locality, ...(l.storefrontAddress?.addressLines ?? [])].filter(Boolean).join("");

/** 接続した Google アカウントで管理しているお店の一覧 */
async function listLocations(conn: Connection): Promise<GoogleLocation[]> {
  const accounts = await call<{ accounts?: { name: string; accountName?: string }[] }>(conn, `${ACCOUNTS}/accounts?pageSize=20`);
  const out: GoogleLocation[] = [];
  for (const a of accounts.accounts ?? []) {
    const r = await call<{ locations?: ApiLocation[] }>(conn, `${INFO}/${a.name}/locations?${new URLSearchParams({ readMask: "name,title,storefrontAddress,metadata", pageSize: "100" })}`);
    for (const l of r.locations ?? []) {
      out.push({
        account: a.name,
        accountName: a.accountName ?? a.name,
        location: l.name,
        title: l.title ?? "",
        address: addressOf(l),
        placeId: isPlaceId(l.metadata?.placeId) ? l.metadata!.placeId! : null,
        mapsUri: l.metadata?.mapsUri && /^https:\/\/(maps\.google\.com|www\.google\.com\/maps|maps\.app\.goo\.gl)\//.test(l.metadata.mapsUri) ? l.metadata.mapsUri : null,
      });
    }
  }
  return out;
}

/** 認可コードをトークンに換えて接続を保存し、お店が 1 つならそのお店を選ぶ */
export async function connectGoogle(code: string, redirectUri: string): Promise<{ locations: number }> {
  const app = await googleApp();
  if (!app) throw new SocialApiError("Google 連携のアプリが設定されていません（提供側の設定）");
  const t = await tokenRequest(app, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
  if (!t.refresh_token) throw new SocialApiError("Google から長期の許可を受け取れませんでした。もう一度接続してください");
  const draft: Connection = {
    provider: "google",
    accountId: "",
    accountName: "",
    locationName: null,
    locationTitle: null,
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    tokenExpiresAt: expiresAt(t.expires_in),
    meta: null,
    lastSyncAt: null,
    syncStartedAt: null,
    lastError: null,
    connectedAt: "",
    updatedAt: "",
  };
  const locations = await listLocations(draft);
  if (!locations.length) throw new SocialApiError("この Google アカウントで管理しているお店（ビジネスプロフィール）が見つかりませんでした");
  const one = locations.length === 1 ? locations[0] : null;
  await saveConnection({
    provider: "google",
    accountId: one?.account ?? locations[0].account,
    accountName: one?.accountName ?? locations[0].accountName,
    locationName: one?.location ?? null,
    locationTitle: one?.title ?? null,
    accessToken: draft.accessToken,
    refreshToken: draft.refreshToken,
    tokenExpiresAt: draft.tokenExpiresAt,
    meta: { candidates: locations, placeId: one?.placeId ?? null, mapsUri: one?.mapsUri ?? null },
  });
  return { locations: locations.length };
}

/** 候補の中からお店を選ぶ */
export async function chooseGoogleLocation(location: string): Promise<GoogleLocation> {
  const conn = await getConnection("google");
  const candidates = ((conn?.meta?.candidates ?? []) as GoogleLocation[]).filter((c) => c.location === location);
  if (!conn || !candidates.length) throw new SocialApiError("お店を選び直してください");
  const c = candidates[0];
  await updateConnection("google", {
    accountId: c.account,
    accountName: c.accountName,
    locationName: c.location,
    locationTitle: c.title,
    meta: { ...(conn.meta ?? {}), placeId: c.placeId, mapsUri: c.mapsUri ?? null },
    lastSyncAt: null,
  });
  return c;
}

/** 選んだお店がある接続(無ければ例外) */
export async function requireLocation(): Promise<Connection & { locationName: string }> {
  const conn = await getConnection("google");
  if (!conn) throw new SocialApiError("Google ビジネスプロフィールが接続されていません");
  if (!conn.locationName) throw new SocialApiError("Google のお店を選んでください");
  return conn as Connection & { locationName: string };
}

// ---- 営業時間 ----

export type GoogleHours = { regular: GPeriod[] | undefined; special: GSpecialPeriod[] | undefined };

export async function getGoogleHours(conn: Connection & { locationName: string }): Promise<GoogleHours> {
  const l = await call<ApiLocation>(conn, `${INFO}/${conn.locationName}?${new URLSearchParams({ readMask: "regularHours,specialHours" })}`);
  return { regular: l.regularHours?.periods, special: l.specialHours?.specialHourPeriods };
}

export async function updateGoogleHours(conn: Connection & { locationName: string }, regular: GPeriod[], special: GSpecialPeriod[]): Promise<void> {
  await call(conn, `${INFO}/${conn.locationName}?${new URLSearchParams({ updateMask: "regularHours,specialHours" })}`, {
    method: "PATCH",
    body: JSON.stringify({ regularHours: { periods: regular }, specialHours: { specialHourPeriods: special } }),
  });
}

// ---- 予約ボタン(Place Actions) ----

export type ActionLink = { name: string; uri: string; placeActionType: string; providerType?: string; isEditable?: boolean };

export async function listBookingLinks(conn: Connection & { locationName: string }): Promise<ActionLink[]> {
  const r = await call<{ placeActionLinks?: ActionLink[] }>(conn, `${ACTIONS}/${conn.locationName}/placeActionLinks`);
  return (r.placeActionLinks ?? []).filter((l) => l.placeActionType === "APPOINTMENT" || l.placeActionType === "ONLINE_APPOINTMENT");
}

/** Google の「予約」ボタンの行き先を uri にする(編集できる既存のリンクがあれば書き換え、なければ作る) */
export async function setBookingLink(conn: Connection & { locationName: string }, uri: string): Promise<"created" | "updated" | "unchanged"> {
  const links = await listBookingLinks(conn);
  if (links.some((l) => l.uri === uri)) return "unchanged";
  const mine = links.find((l) => l.placeActionType === "APPOINTMENT" && l.isEditable !== false && l.providerType !== "AGGREGATOR_3P");
  if (mine) {
    await call(conn, `${ACTIONS}/${mine.name}?updateMask=uri`, { method: "PATCH", body: JSON.stringify({ uri, placeActionType: "APPOINTMENT" }) });
    return "updated";
  }
  await call(conn, `${ACTIONS}/${conn.locationName}/placeActionLinks`, { method: "POST", body: JSON.stringify({ uri, placeActionType: "APPOINTMENT", isPreferred: true }) });
  return "created";
}

// ---- 口コミ ----

type ApiReview = {
  name: string;
  reviewId: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  starRating?: string;
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewReply?: { comment?: string; updateTime?: string };
};

/** v4 の API で使うお店の名前(accounts/x/locations/y) */
const v4Location = (conn: Connection & { locationName: string }) => `${conn.accountId}/${conn.locationName}`;

/** 口コミを取り込む(新しい順に最大 200 件)。staleMinutes 分以内に取り込んだばかりなら何もしない */
export async function syncGoogleReviews(opts: { force?: boolean; staleMinutes?: number; now?: Date } = {}): Promise<{ ok: true; count?: number } | { ok: false; error: string }> {
  const conn = await getConnection("google");
  if (!conn?.locationName) return { ok: false, error: "Google のお店が選ばれていません" };
  if (!(await claimSync("google", opts.staleMinutes ?? 30, opts.force))) return { ok: true };
  try {
    const loc = conn as Connection & { locationName: string };
    const all: ApiReview[] = [];
    let pageToken: string | undefined;
    for (let i = 0; i < 4; i++) {
      const q = new URLSearchParams({ pageSize: "50", orderBy: "updateTime desc" });
      if (pageToken) q.set("pageToken", pageToken);
      const r = await call<{ reviews?: ApiReview[]; nextPageToken?: string; averageRating?: number; totalReviewCount?: number }>(loc, `${V4}/${v4Location(loc)}/reviews?${q}`);
      all.push(...(r.reviews ?? []));
      if (i === 0) await updateConnection("google", { meta: { ...(conn.meta ?? {}), averageRating: r.averageRating ?? null, totalReviewCount: r.totalReviewCount ?? null } });
      pageToken = r.nextPageToken;
      if (!pageToken) break;
    }
    await upsertReviews(
      all
        .filter((r) => r.reviewId && r.name)
        .map((r) => ({
          id: r.reviewId,
          name: r.name,
          stars: starNumber(r.starRating),
          comment: r.comment?.slice(0, 4000) ?? null,
          reviewerName: r.reviewer?.isAnonymous ? null : (r.reviewer?.displayName?.slice(0, 80) ?? null),
          createTime: r.createTime ?? new Date().toISOString(),
          updateTime: r.updateTime ?? r.createTime ?? new Date().toISOString(),
          replyComment: r.reviewReply?.comment ?? null,
          replyUpdateTime: r.reviewReply?.updateTime ?? null,
        })),
      opts.now,
    );
    // 取り込めた直後に、保存期間(30 日)を過ぎた口コミを消す。消せなくても、取り込みは成功のまま(読む側も 30 日以内だけを使う。毎朝の定期処理でも消す)
    await pruneReviews(opts.now).catch((e) => console.error("[google] review prune failed", e instanceof Error ? e.message : e));
    await finishSync("google", null);
    return { ok: true, count: all.length };
  } catch (e) {
    const msg = e instanceof SocialApiError ? e.message : "Google の口コミの取り込みに失敗しました";
    if (!(e instanceof SocialApiError)) console.error("[google] review sync failed", e instanceof Error ? e.message : e);
    await finishSync("google", msg);
    return { ok: false, error: msg };
  }
}

/** 口コミに返信する(comment = null なら返信を消す) */
export async function replyToReview(reviewName: string, comment: string | null): Promise<void> {
  const conn = await requireLocation();
  // 選んだお店の口コミだけ(名前の形を確かめる)
  if (!reviewName.startsWith(`${v4Location(conn)}/reviews/`)) throw new SocialApiError("この口コミには返信できません");
  if (comment === null) await call(conn, `${V4}/${reviewName}/reply`, { method: "DELETE" });
  else await call(conn, `${V4}/${reviewName}/reply`, { method: "PUT", body: JSON.stringify({ comment }) });
}

// ---- 実績 ----

/** 直近 6 か月の実績(月ごと)。Google の集計は数日遅れる。location = 画面で表示しているお店(選び直した直後の取り違えを防ぐ) */
export async function fetchGoogleMetrics(today: string, location?: string): Promise<MonthlyMetrics[]> {
  const conn = await requireLocation();
  if (location && location !== conn.locationName) throw new SocialApiError("Google のお店が変わりました。画面を開き直してください");
  const months = lastMonths(today, 6);
  const [sy, sm] = months[0].split("-").map(Number);
  const [ey, em, ed] = today.split("-").map(Number);
  const q = new URLSearchParams({
    "dailyRange.startDate.year": String(sy),
    "dailyRange.startDate.month": String(sm),
    "dailyRange.startDate.day": "1",
    "dailyRange.endDate.year": String(ey),
    "dailyRange.endDate.month": String(em),
    "dailyRange.endDate.day": String(ed),
  });
  for (const m of GOOGLE_METRICS) q.append("dailyMetrics", m.key);
  const r = await call<{ multiDailyMetricTimeSeries?: { dailyMetricTimeSeries?: Parameters<typeof monthlyMetrics>[0] }[] }>(
    conn,
    `${PERF}/${conn.locationName}:fetchMultiDailyMetricsTimeSeries?${q}`,
  );
  return monthlyMetrics((r.multiDailyMetricTimeSeries ?? []).flatMap((x) => x.dailyMetricTimeSeries ?? []), months);
}
