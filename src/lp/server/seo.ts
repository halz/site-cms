import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { LP_ASSET_ID_RE } from "@/lp/core/doc";
import { buildSiteView, headerFor } from "@/lp/core/site";
import { imageSize } from "@/lp/core/image-size";
import { siteOrigin } from "@/lp/core/seo-files";
import { buildPageSeo, ogCatchphrase, type PageSeo } from "@/lp/core/seo-page";
import { ogText, type OgText } from "@/lp/core/seo-og";
import { resolveSchemaType, siteNameOf } from "@/lp/core/seo-settings";
import { getLpAsset, getPublicLp, LP_CACHE_TAG, publishedPagesWithSection, type PublicLp } from "@/lp/server/store";
import { isAdminDomain, lpUrlOptions } from "@/lp/server/origin";
import { getLpSettings, lpHosts } from "@/lp/server/settings";

// 公開ページの <head>(検索・シェア用)と JSON-LD を決める(読み込み側)。決め方は core/seo-page.ts

/** ロゴとして出してよい最小の大きさ(Google のロゴの条件) */
const LOGO_MIN = 112;

/** ロゴの画像の大きさ。画像は変わらない(差し替えると別の ID)ので、長めにキャッシュする(公開の操作では消える) */
const logoSize = unstable_cache(
  async (id: string): Promise<{ width: number; height: number } | null> => {
    const a = await getLpAsset(id);
    return a ? imageSize(a.data) : null;
  },
  ["lp-logo-size"],
  { tags: [LP_CACHE_TAG], revalidate: 3600 },
);

export type PageSeoLoaded = { lp: Extract<PublicLp, { kind: "ok" }>; seo: PageSeo; settings: Awaited<ReturnType<typeof getLpSettings>> };

/** そのページの <head> と JSON-LD。公開していないページは null。1 回のアクセスの中では 1 度だけ作る(generateMetadata とページで共有) */
export const getPageSeo = cache(async (slug: string | null): Promise<PageSeoLoaded | null> => {
  const lp = await getPublicLp(slug);
  if (lp.kind !== "ok") return null;
  const [settings, opts, adminDomain] = await Promise.all([getLpSettings(), lpUrlOptions(), isAdminDomain()]);
  const page = lp.pages.find((p) => p.id === lp.id) ?? { slug: slug ?? "", isHome: slug == null };
  const site = buildSiteView(lp.site, lp.pages, lp.id, { saved: lp.siteSaved, homeHeader: lp.homeHeader });
  const logo = headerFor(lp.doc, site).logo;
  const logoId = logo?.startsWith("/site-assets/") ? logo.slice("/site-assets/".length) : null;
  const dims = logoId && LP_ASSET_ID_RE.test(logoId) ? await logoSize(logoId) : null;
  const type = resolveSchemaType(settings.schemaType, settings.businessKind);
  // 飲食店のメニュー: 「メニュー」のセクションを出しているページがただ 1 つに決まるときだけ(迷うときは出さない)
  let menuPage: { slug: string; isHome: boolean } | null = null;
  if (type === "Restaurant" || type === "CafeOrCoffeeShop") {
    const found = await publishedPagesWithSection("menu");
    if (found.length === 1) menuPage = found[0];
  }
  const seo = buildPageSeo({
    seo: settings,
    businessKind: settings.businessKind,
    doc: lp.doc,
    pageTitle: lp.title,
    data: lp.data,
    page: { slug: page.slug, isHome: page.isHome },
    publishedCount: lp.pages.length,
    homePublished: lp.pages.some((p) => p.isHome),
    homeLabel: lp.site.nav.homeLabel,
    opts,
    // 独自ドメインがあるのに管理画面のドメインから開かれたとき: 正規の URL は独自ドメイン側なので、こちらは検索に載せない
    forceNoindex: opts.lpHosts.length > 0 && adminDomain,
    logoPath: logo && dims && dims.width >= LOGO_MIN && dims.height >= LOGO_MIN ? logo : null,
    menuPage,
  });
  return { lp, seo, settings };
});

// ---- robots.txt・sitemap.xml・llms.txt・IndexNow のキー ----

export type SeoFileContext = { settings: Awaited<ReturnType<typeof getLpSettings>>; opts: { lpHosts: string[]; origin: string }; origin: string; serve: boolean };

/**
 * 検索用のファイルを出してよい状況か。出さない(= sitemap.xml・llms.txt は 404、robots.txt は「すべて拒否」)のは:
 *  ・「検索に載せる」がオフのとき
 *  ・独自ドメインがあるのに、管理画面のドメインで開かれたとき(正規の URL は独自ドメイン側)
 */
export async function seoFileContext(): Promise<SeoFileContext> {
  const [settings, opts, adminDomain] = await Promise.all([getLpSettings(), lpUrlOptions(), isAdminDomain()]);
  const onAdminDomainWithCustom = lpHosts().length > 0 && adminDomain;
  return { settings, opts, origin: siteOrigin(opts), serve: settings.enabled && settings.indexable && !onAdminDomainWithCustom };
}

// ---- 自動で作る画像 ----

/** /site-assets/og/<URL 名> の画像に入れる文字。公開していないページ・店名が空のときは null */
export async function getOgText(slug: string): Promise<OgText | null> {
  const found = await getOgSource(slug);
  return found ? ogText(found.name, found.catchphrase) : null;
}

async function getOgSource(slug: string): Promise<{ name: string; catchphrase: string } | null> {
  const lp = await getPublicLp(slug);
  if (lp.kind !== "ok") return null;
  const settings = await getLpSettings();
  return { name: siteNameOf(settings, lp.data.shop.name), catchphrase: ogCatchphrase(lp.doc, settings.siteDescription) };
}
