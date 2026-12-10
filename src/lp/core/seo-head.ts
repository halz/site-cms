// 公開ページの <head> に出す、検索・シェア用の情報(P9a)。純関数(Next.js の Metadata に写す前の、平らな形)。
// 仕様: spec/p9a-brief.md 2 章(3 正規 URL・4 シェア用の画像・6 検索に載せない・8 所有確認コード)
import type { LpSeoSettings } from "./seo-settings";

export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;
/** 自動で作る画像の置き場。ページの URL 名ごとに 1 枚(/site-assets/ は、ログイン不要・独自ドメインでも出る) */
export const AUTO_OG_PATH = "/site-assets/og";

export type HeadInput = {
  title: string;
  description: string; // ページの説明(空なら、サイトの設定の説明)
  canonical: string; // 絶対の URL
  origin: string;
  siteName: string; // サイト名(設定 → 店名)。空もある
  seo: Pick<LpSeoSettings, "siteDescription" | "shareImage" | "shareImageWidth" | "shareImageHeight" | "indexable" | "googleVerification" | "bingVerification">;
  /** 自動で作る画像の元(ページの URL 名と、画像に入れる文字)。作れない(店名が空)とき null */
  auto: { slug: string; version: string } | null;
  /** 検索に載せないページか(独自ドメインがあるのに、管理画面のドメインから開かれたとき。正規の URL は独自ドメイン側) */
  forceNoindex: boolean;
};

export type HeadMeta = {
  title: string;
  description: string | undefined;
  canonical: string;
  robots: { index: boolean; follow: boolean };
  og: { title: string; description: string | undefined; type: "website"; url: string; siteName: string | undefined; locale: "ja_JP"; image: { url: string; width: number; height: number; alt: string } | null };
  twitterCard: "summary_large_image" | "summary";
  googleVerification: string | undefined;
  bingVerification: string | undefined;
};

/** シェア用の画像の URL(絶対)・大きさ。サイトの設定の画像 → 無ければ自動で作る画像 → 作れなければ無し */
export function shareImageOf(i: Pick<HeadInput, "origin" | "seo" | "auto" | "siteName">): HeadMeta["og"]["image"] {
  const alt = i.siteName.trim() || "お店の画像";
  if (i.seo.shareImage && i.seo.shareImageWidth > 0 && i.seo.shareImageHeight > 0) return { url: `${i.origin}${i.seo.shareImage}`, width: i.seo.shareImageWidth, height: i.seo.shareImageHeight, alt };
  if (i.auto) return { url: `${i.origin}${AUTO_OG_PATH}/${i.auto.slug}?v=${i.auto.version}`, ...OG_IMAGE_SIZE, alt };
  return null;
}

export function buildHeadMeta(i: HeadInput): HeadMeta {
  const description = i.description.trim() || i.seo.siteDescription.trim() || undefined;
  const noindex = !i.seo.indexable || i.forceNoindex;
  const image = shareImageOf(i);
  return {
    title: i.title,
    description,
    canonical: i.canonical,
    robots: { index: !noindex, follow: !noindex },
    og: { title: i.title, description, type: "website", url: i.canonical, siteName: i.siteName.trim() || undefined, locale: "ja_JP", image },
    twitterCard: image ? "summary_large_image" : "summary",
    googleVerification: i.seo.googleVerification || undefined,
    bingVerification: i.seo.bingVerification || undefined,
  };
}

/** 文字の短い目印(自動で作る画像のキャッシュを、文字が変わったときだけ更新するため)。FNV-1a */
export function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let k = 0; k < text.length; k++) {
    h ^= text.charCodeAt(k);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}
