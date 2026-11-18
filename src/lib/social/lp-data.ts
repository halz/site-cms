import "server-only";
import { directionsUrl, instagramProfileUrl, mapsEmbedUrl } from "@/lib/domain/social";
import type { LpData } from "@/lib/domain/lp";
import { mapsEmbedKey } from "./config";
import { INSTAGRAM_FETCH_LIMIT } from "./instagram";
import { getConnection, getSocialSettings, listInstagramPosts } from "./store";

/** Google のお店の Place ID(設定で選んだもの > ビジネスプロフィールのもの) */
export async function currentPlaceId(): Promise<string | null> {
  const [s, google] = await Promise.all([getSocialSettings(), getConnection("google")]);
  return s.placeId ?? ((google?.meta?.placeId as string | null | undefined) ?? null);
}

/** LP に自動で入る Instagram・Google の内容(地図・Instagram の投稿・スタッフの Instagram) */
export async function loadSocialLpData(shop: { name: string; address: string }): Promise<Pick<LpData, "map" | "instagram"> & { staffInstagram: Record<string, string> }> {
  const [s, ig, placeId] = await Promise.all([getSocialSettings(), getConnection("instagram"), currentPlaceId()]);
  const place = { placeId, name: shop.name, address: shop.address };
  const posts = ig ? await listInstagramPosts(INSTAGRAM_FETCH_LIMIT) : [];
  return {
    map: { embedUrl: mapsEmbedUrl(mapsEmbedKey(), place), directionsUrl: directionsUrl(place), live: true },
    instagram: ig
      ? {
          username: ig.accountName,
          profileUrl: instagramProfileUrl(ig.accountName),
          posts: posts.map((p) => ({ id: p.id, src: `/site-assets/ig/${p.id}`, permalink: p.permalink, alt: (p.caption ?? "").split("\n")[0].slice(0, 80) })),
        }
      : null,
    staffInstagram: s.staffInstagram,
  };
}
