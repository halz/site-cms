import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import { jstDate } from "@/lib/domain/time";
import type { LpPlaceReview, LpPlaceReviews } from "@/lp/public-edge";
import { fetchJson } from "./http";

// Google マップの口コミ(Places API (New) の Place Details)。ビジネスプロフィールが未接続の店の道。
// Google の決まり: 保存してよいのは Place ID だけ。口コミの文・名前・画像の URL は、DB・キャッシュ・ログ・エラーの文に入れない。
// ここで残すのは「年月と呼び出しの回数」と、提供側が決めた月の上限だけ

export const PLACES_REVIEW_MAX = 5;
/** 月の上限の初めの値(Google の無料の枠と同じ) */
export const PLACES_LIMIT_DEFAULT = 1000;
export const PLACES_LIMIT_MAX = 1_000_000;

const LIMIT_KEY = "places_reviews_limit";
const USAGE_KEY = "places_reviews_usage";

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

/** 呼び出し 1 回分を数える。上限に達していれば数えずに false。1 文で書くので、同時に来ても上限を超えない */
export async function reservePlacesCall(limit: number, now: Date): Promise<boolean> {
  const month = jstMonth(now);
  const same = sql`ifnull(json_extract(${settings.value}, '$.month') = ${month}, 0)`;
  const used = sql`json_extract(${settings.value}, '$.count')`;
  const rows = await db
    .insert(settings)
    .values({ key: USAGE_KEY, value: { month, count: 1 } })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: sql`json_object('month', ${month}, 'count', case when ${same} then ${used} + 1 else 1 end)` },
      setWhere: sql`not ${same} or ${used} < ${limit}`,
    })
    .returning({ key: settings.key });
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
    });
    const items = (r.reviews ?? []).flatMap(toReview).slice(0, PLACES_REVIEW_MAX);
    if (!items.length) return null;
    return { average: typeof r.rating === "number" ? r.rating : null, total: typeof r.userRatingCount === "number" ? r.userRatingCount : null, url: https(r.googleMapsUri), items };
  } catch {
    return null;
  }
}
