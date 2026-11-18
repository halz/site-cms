import "server-only";
import { directionsUrl, instagramProfileUrl, mapsEmbedUrl, reviewUrlFor } from "@/lib/domain/social";
import type { LpData } from "@/lib/domain/lp";
import { mapsEmbedKey } from "./config";
import { INSTAGRAM_FETCH_LIMIT } from "./instagram";
import { getConnection, getSocialSettings, listInstagramPosts } from "./store";

/** LP に自動で入る Instagram・Google の内容(地図・Instagram の投稿・スタッフの Instagram) */
export async function loadSocialLpData(shop: { name: string; address: string }): Promise<Pick<LpData, "map" | "instagram" | "reviewUrl"> & { staffInstagram: Record<string, string> }> {
  const [s, ig, google, embedKey] = await Promise.all([getSocialSettings(), getConnection("instagram"), getConnection("google"), mapsEmbedKey()]);
  const placeId = s.placeId ?? ((google?.meta?.placeId as string | null | undefined) ?? null);
  const place = { placeId, name: shop.name, address: shop.address };
  const posts = ig ? await listInstagramPosts(INSTAGRAM_FETCH_LIMIT) : [];
  return {
    map: { embedUrl: mapsEmbedUrl(embedKey, place), directionsUrl: directionsUrl(place), live: true },
    // 接続していればそのアカウント、していなければ設定で入れたアカウント名(リンクだけ)
    instagram: ig
      ? {
          username: ig.accountName,
          profileUrl: instagramProfileUrl(ig.accountName),
          connected: true,
          posts: posts.map((p) => ({ id: p.id, src: `/site-assets/ig/${p.id}`, permalink: p.permalink, alt: (p.caption ?? "").split("\n")[0].slice(0, 80) })),
        }
      : s.instagramHandle
        ? { username: s.instagramHandle, profileUrl: instagramProfileUrl(s.instagramHandle), connected: false, posts: [] }
        : null,
    reviewUrl: reviewUrlFor({ placeId, reviewUrl: s.reviewUrl }, (google?.meta?.newReviewUri as string | null | undefined) ?? null),
    staffInstagram: s.staffInstagram,
  };
}
