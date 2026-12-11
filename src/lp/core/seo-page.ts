// 公開ページ 1 枚ぶんの「検索・シェア用の情報」を決める(P9a)。<head> の内容と JSON-LD。純関数(読み込みは server/seo.ts)。
import type { LpData, LpDoc } from "./doc";
import { lpMeta } from "./doc";
import { resolveContacts } from "./contacts";
import { snsAccountLinks } from "./sns";
import { canonicalUrl, siteOrigin } from "./seo-files";
import { buildHeadMeta, shortHash, type HeadMeta } from "./seo-head";
import { pageJsonLd } from "./seo-jsonld";
import { OG_RENDER_VERSION, ogText } from "./seo-og";
import { resolveSchemaType, siteNameOf, type LpSeoSettings } from "./seo-settings";

export type PageSeoInput = {
  seo: LpSeoSettings;
  businessKind: string;
  doc: LpDoc;
  pageTitle: string;
  data: Pick<LpData, "shop" | "booking" | "instagram" | "contacts">;
  page: { slug: string; isHome: boolean };
  /** 公開中のページの数(2 つ以上でパンくず) */
  publishedCount: number;
  /** 公開中のホームのページがあるか。無いサイトでは、店舗情報の url はそのページ自身、パンくずは出さない(「/」が 404 や管理画面になるため) */
  homePublished: boolean;
  homeLabel: string;
  opts: { lpHosts: string[]; origin: string };
  forceNoindex: boolean;
  /** 112×112 以上と確かめた、ロゴの URL 名(/site-assets/...)。無ければ null */
  logoPath: string | null;
  /** 飲食店のメニューのページ(ただ 1 つに決まるときだけ) */
  menuPage: { slug: string; isHome: boolean } | null;
};

export type PageSeo = { head: HeadMeta; jsonLd: unknown[] };

/** 自動で作る画像に入れるキャッチコピー: そのページの最初の表示中のメインビジュアルの見出し → 無ければサイトの設定の説明 */
export function ogCatchphrase(doc: LpDoc, siteDescription: string): string {
  const hero = doc.sections.find((s) => !s.hidden && s.type === "hero");
  const title = hero && typeof (hero.props as { title?: unknown }).title === "string" ? ((hero.props as { title: string }).title).trim() : "";
  return title || siteDescription.trim();
}

/**
 * sameAs は「お店の Instagram」(プロフィールの URL が分かるもの)と、設定の「SNS・連絡先」に登録した X・YouTube・TikTok・Facebook・Threads のアカウント。
 * LINE など、プロフィールではないリンクは入れない。何も登録していなければ従来と同じ。検索のチェックの「SNS のアカウント」も、これを使う
 */
export function shopSameAs(data: Pick<LpData, "shop" | "booking" | "instagram" | "contacts"> & Partial<Pick<LpData, "sns">>): string[] {
  return [
    ...(data.instagram?.profileUrl ? [data.instagram.profileUrl] : []),
    ...resolveContacts(data)
      .filter((c) => c.kind === "instagram")
      .map((c) => c.href),
    ...snsAccountLinks(data.sns).map((l) => l.href),
  ];
}

export function buildPageSeo(i: PageSeoInput): PageSeo {
  const meta = lpMeta(i.doc, i.pageTitle, i.data.shop.name);
  const siteName = siteNameOf(i.seo, i.data.shop.name);
  const canonical = canonicalUrl(i.page, i.opts);
  const origin = siteOrigin(i.opts);
  const og = ogText(siteName, ogCatchphrase(i.doc, i.seo.siteDescription));
  const head = buildHeadMeta({
    title: meta.title,
    description: meta.description,
    canonical,
    origin,
    siteName,
    seo: i.seo,
    auto: og ? { slug: i.page.slug, version: shortHash(`${OG_RENDER_VERSION}\n${og.name}\n${og.catchphrase}`) } : null,
    forceNoindex: i.forceNoindex,
  });
  const sameAs = shopSameAs(i.data);
  const home = { slug: "", isHome: true };
  const jsonLd = pageJsonLd({
    shop: {
      type: resolveSchemaType(i.seo.schemaType, i.businessKind),
      name: siteName,
      address: i.data.shop.address,
      phone: i.data.shop.phone,
      url: i.homePublished ? canonicalUrl(home, i.opts) : canonical,
      shop: i.data.shop,
      sameAs,
      logo: i.logoPath ? `${origin}${i.logoPath}` : null,
      menuUrl: i.menuPage ? canonicalUrl(i.menuPage, i.opts) : null,
    },
    isHome: i.page.isHome,
    multiPage: i.publishedCount >= 2 && i.homePublished,
    homeName: i.homeLabel,
    homeUrl: canonicalUrl(home, i.opts),
    pageName: i.pageTitle,
    pageUrl: canonical,
  });
  return { head, jsonLd };
}
