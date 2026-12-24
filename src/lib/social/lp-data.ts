import "server-only";
import { directionsUrl, googleMapsPlaceUrl, instagramProfileUrl, mapsEmbedUrl, reviewMetaUsable, reviewStatsFresh } from "@/lib/domain/social";
import { type LpData, REVIEW_POOL } from "@/lp/public-edge";
import { socialApps } from "./config";
import { INSTAGRAM_FETCH_LIMIT } from "./instagram";
import { getPlacesEnabled, getPlacesLimit, placesUsage } from "./places-reviews";
import { getConnection, getSocialSettings, latestReviewsWithText, listInstagramPosts, reviewSummary } from "./store";

/** LP に自動で入る Instagram・Google の内容(地図・Instagram の投稿・スタッフの Instagram) */
export async function loadSocialLpData(shop: { name: string; address: string }, now: Date = new Date()): Promise<Pick<LpData, "map" | "instagram" | "googleReviews" | "googleReviewsMissing"> & { staffInstagram: Record<string, string> }> {
  const [s, ig, google, apps, placesOn, placesLimit, placesUsed] = await Promise.all([getSocialSettings(), getConnection("instagram"), getConnection("google"), socialApps(), getPlacesEnabled(), getPlacesLimit(), placesUsage(now)]);
  const embedKey = apps.mapsEmbedKey.value;
  const placeId = s.placeId ?? ((google?.meta?.placeId as string | null | undefined) ?? null);
  const place = { placeId, name: shop.name, address: shop.address };
  const posts = ig ? await listInstagramPosts(INSTAGRAM_FETCH_LIMIT) : [];
  // Google の口コミ(ビジネスプロフィールを接続し、お店を選んであるときだけ)
  const connected = Boolean(google?.locationName);
  const [reviews, summary] = connected ? await Promise.all([latestReviewsWithText(REVIEW_POOL, now), reviewSummary(now)]) : [[], null];
  const meta = google?.meta ?? {};
  // 未接続のときの Places の道。口コミはここでは取らない(このデータは公開ページのキャッシュに入る)
  const missing = [!placesOn && ("off" as const), !s.placeId && ("place" as const), !apps.placesApiKey.value && ("key" as const)].filter((x) => x !== false);
  // 上限 0・上限に達した後も Places の道のまま(公開ページは Google へのリンクだけになる)。この印は編集画面の説明にだけ使う
  const paused = placesLimit <= 0 ? ("zero" as const) : placesUsed >= placesLimit ? ("reached" as const) : undefined;
  // 最後に取り込めた日時が 30 日より前なら、連携に残っている平均・件数は古いので渡さない(口コミの文は、読む側で 30 日以内に絞ってある)
  const fresh = reviewStatsFresh(google?.lastSyncAt, now);
  // Google 全体の平均・件数(meta)を使うのは、最後に取り込めた日時が 30 日以内のときだけ。それ以外は 30 日以内の行の集計
  const useMeta = reviewMetaUsable(google?.lastSyncAt, now);
  return {
    map: { embedUrl: mapsEmbedUrl(embedKey, place), directionsUrl: directionsUrl(place), live: true },
    // 接続していればそのアカウント、していなければ設定で入れたアカウント名(リンクだけ)
    instagram: ig
      ? {
          username: ig.accountName,
          profileUrl: instagramProfileUrl(ig.accountName),
          connected: true,
          posts: posts.map((p) => ({ id: p.id, src: p.hasImage ? `/site-assets/ig/${p.id}` : null, permalink: p.permalink, alt: (p.caption ?? "").split("\n")[0].slice(0, 80), ...(p.hasImage ? {} : { video: p.mediaType === "VIDEO" }) })),
        }
      : s.instagramHandle
        ? { username: s.instagramHandle, profileUrl: instagramProfileUrl(s.instagramHandle), connected: false, posts: [] }
        : null,
    googleReviews: connected
      ? {
          average: !fresh ? null : useMeta && typeof meta.averageRating === "number" ? Math.round(meta.averageRating * 10) / 10 : (summary?.average ?? null),
          total: !fresh ? null : useMeta && typeof meta.totalReviewCount === "number" ? meta.totalReviewCount : (summary?.total ?? null),
          url: (meta.mapsUri as string | null | undefined) ?? googleMapsPlaceUrl(place),
          items: reviews.map((r) => ({ id: r.id, stars: r.stars, text: r.comment ?? "", name: r.reviewerName, date: r.createTime })),
        }
      : missing.length
        ? null
        : { via: "places", average: null, total: null, url: googleMapsPlaceUrl(place), items: [], ...(paused ? { paused } : {}) },
    ...(!connected && missing.length ? { googleReviewsMissing: missing } : {}),
    staffInstagram: s.staffInstagram,
  };
}
