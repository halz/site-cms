import { placesApiKey } from "@/lib/social/config";
import { fetchPlaceReviews, getPlacesEnabled, getPlacesLimit, reservePlacesCall } from "@/lib/social/places-reviews";
import { getConnection, getSocialSettings } from "@/lib/social/store";
import { getLpSettings, lpPagesShowingGoogleReviews } from "@/lp/public";
import type { LpPlaceReviews } from "@/lp/public-edge";

// 公開 LP の Google の口コミ(Places API の道。「Google の口コミ」と、引用を選んだ「お客様の声」)が、画面に近づいたときにブラウザから 1 回呼ぶ。ログイン不要(proxy の認証対象外)。
// 返事は保存させない(Google の決まり)
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" };

/** 同じ時に重なった呼び出しは 1 回にまとめる(終わったら捨てる。結果は持ち続けない) */
let inflight: Promise<LpPlaceReviews | null> | null = null;

/** 条件を満たさないときは、Google を呼ばず、数えもしない */
async function load(): Promise<LpPlaceReviews | null> {
  const [lp, s, google, key, on, limit] = await Promise.all([getLpSettings(), getSocialSettings(), getConnection("google"), placesApiKey(), getPlacesEnabled(), getPlacesLimit()]);
  const placeId = s.placeId;
  if (!on || !lp.enabled || google?.locationName || !placeId || !key || limit <= 0) return null;
  if (!(await lpPagesShowingGoogleReviews()).some((p) => p.state === "published")) return null;
  // 数えるのは、実際に Google を呼ぶ直前だけ
  inflight ??= (async () => ((await reservePlacesCall()) ? fetchPlaceReviews(placeId, key) : null))().finally(() => {
    inflight = null;
  });
  return inflight;
}

export async function GET() {
  const reviews = await load().catch(() => null);
  // 0 件(呼べたが本文のある口コミがない)は、上限・失敗と分けて知らせる
  return Response.json(reviews && !reviews.items.length ? { reviews: null, empty: true } : { reviews }, { headers: HEADERS });
}

// HEAD は、書かないと GET が実行されて 1 回分を数えてしまう
export function HEAD() {
  return new Response(null, { headers: HEADERS });
}
