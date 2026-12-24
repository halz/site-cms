import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import { jstDate } from "@/lib/domain/time";
import type { LpPlaceReview, LpPlaceReviews } from "@/lp/public-edge";
import { fetchJson } from "./http";

// Google マップの口コミ(Places API (New) の Place Details)。ビジネスプロフィールが未接続の店の道。
// Google の決まり: 保存してよいのは Place ID だけ。口コミの文・名前・画像の URL は、DB・キャッシュ・ログ・エラーの文に入れない。
// ここで残すのは「年月と呼び出しの回数」と、提供側が決めたオン・オフと月の上限だけ

export const PLACES_REVIEW_MAX = 5;
/** 月の上限の初めの値(Google の無料の枠と同じ) */
export const PLACES_LIMIT_DEFAULT = 1000;
export const PLACES_LIMIT_MAX = 1_000_000;

const ENABLED_KEY = "places_reviews_enabled";
const LIMIT_KEY = "places_reviews_limit";
const USAGE_KEY = "places_reviews_usage";

/** 提供側(Godmode)がオンにしたときだけ true(初めはオフ。お店のサイトの利用規約の記載を確かめてからオンにする) */
export async function getPlacesEnabled(): Promise<boolean> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, ENABLED_KEY) });
  return (row?.value as { on?: unknown } | undefined)?.on === true;
}

export async function savePlacesEnabled(on: boolean): Promise<void> {
  await db.insert(settings).values({ key: ENABLED_KEY, value: { on } }).onConflictDoUpdate({ target: settings.key, set: { value: { on } } });
}

export async function getPlacesLimit(): Promise<number> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, LIMIT_KEY) });
  const n = (row?.value as { limit?: unknown } | undefined)?.limit;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= PLACES_LIMIT_MAX ? n : PLACES_LIMIT_DEFAULT;
}

export async function savePlacesLimit(limit: number): Promise<void> {
  await db.insert(settings).values({ key: LIMIT_KEY, value: { limit } }).onConflictDoUpdate({ target: settings.key, set: { value: { limit } } });
}

/** 月の区切りは日本時間 */
const jstMonth = (now: Date) => jstDate(now).slice(0, 7);

export async function placesUsage(now: Date = new Date()): Promise<number> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, USAGE_KEY) });
  const v = row?.value as { month?: unknown; count?: unknown } | undefined;
  return v?.month === jstMonth(now) && typeof v.count === "number" ? v.count : 0;
}

/**
 * 呼び出し 1 回分を数える。オフ・上限 0・上限に達した後は、数えずに false。
 * 全部を 1 文で行う: 月(日本時間)は DB の時刻から決め、オン・上限も同じ文の中で読む(先に読んだ古い値では数えない)。
 * 行の月は前へ戻さない(前の月の時刻で遅れて届いた呼び出しは、新しい月の回数に数える)。
 * at は試験だけが指定する(アプリは指定しない = DB の今の時刻)
 */
export async function reservePlacesCall(at: string = "now"): Promise<boolean> {
  const limit = sql`coalesce((select json_extract(value, '$.limit') from settings where key = ${LIMIT_KEY} and json_type(value, '$.limit') = 'integer' and json_extract(value, '$.limit') between 0 and ${PLACES_LIMIT_MAX}), ${PLACES_LIMIT_DEFAULT})`;
  const on = sql`exists (select 1 from settings where key = ${ENABLED_KEY} and json_type(value, '$.on') = 'true')`;
  const stored = sql`ifnull(json_extract(settings.value, '$.month'), '')`;
  const month = sql`json_extract(excluded.value, '$.month')`;
  const used = sql`json_extract(settings.value, '$.count')`;
  const rows = await db.all(sql`
    insert into settings (key, value)
    select ${USAGE_KEY}, json_object('month', strftime('%Y-%m', ${at}, '+9 hours'), 'count', 1)
    where ${on} and ${limit} > 0
    on conflict (key) do update
    set value = json_object('month', max(${stored}, ${month}), 'count', case when ${stored} >= ${month} then ${used} + 1 else 1 end)
    where ${stored} < ${month} or ${used} < ${limit}
    returning key
  `);
  return rows.length > 0;
}

type Localized = { text?: string; languageCode?: string };
type ApiReview = {
  rating?: number;
  text?: Localized;
  originalText?: Localized;
  authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
  relativePublishTimeDescription?: string;
  googleMapsUri?: string;
  flagContentUri?: string;
};
type ApiPlace = { rating?: number; userRatingCount?: number; googleMapsUri?: string; reviews?: ApiReview[] };

/** 外から来た URL は https だけ使う(リンク・画像に入れるため) */
const https = (u: unknown) => (typeof u === "string" && u.startsWith("https://") ? u : null);
const lang = (t?: Localized) => t?.languageCode?.split("-")[0];

function toReview(r: ApiReview): LpPlaceReview[] {
  const text = (r.text?.text ?? r.originalText?.text ?? "").trim();
  if (!text) return [];
  const a = r.authorAttribution;
  return [
    {
      stars: Math.min(5, Math.max(0, Math.round(r.rating ?? 0))),
      text,
      author: a?.displayName?.trim() || "Google のユーザー",
      photo: https(a?.photoUri),
      profile: https(a?.uri),
      url: https(r.googleMapsUri),
      time: r.relativePublishTimeDescription ?? "",
      flag: https(r.flagContentUri),
      translated: Boolean(lang(r.text) && lang(r.originalText) && lang(r.text) !== lang(r.originalText)),
    },
  ];
}

/** Place Details を 1 回呼ぶ。失敗・時間切れ(4 秒)は null(公開ページを壊さない)。順は Google が返したまま */
export async function fetchPlaceReviews(placeId: string, key: string): Promise<LpPlaceReviews | null> {
  try {
    const r = await fetchJson<ApiPlace>(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=ja&regionCode=JP`, {
      headers: { "x-goog-api-key": key, "x-goog-fieldmask": "rating,userRatingCount,googleMapsUri,reviews" },
      timeoutMs: 4000,
      // 思わぬ転送先へキーを渡さない
      redirect: "error",
    });
    const items = (r.reviews ?? []).flatMap(toReview).slice(0, PLACES_REVIEW_MAX);
    if (!items.length) return null;
    return { average: typeof r.rating === "number" ? r.rating : null, total: typeof r.userRatingCount === "number" ? r.userRatingCount : null, url: https(r.googleMapsUri), items };
  } catch {
    return null;
  }
}
