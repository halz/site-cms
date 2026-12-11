import "server-only";
import { lpMeta, type LpData } from "@/lp/core/doc";
import { hasPlaceSection, type SeoCheckInput, seoCheck, seoSummary } from "@/lp/core/seo-check";
import { lpHost } from "@/lp/host/server";
import { getLpSettings, lpHosts } from "@/lp/server/settings";
import { listLpPages, type LpPage } from "@/lp/server/store";

// 「検索での見つかりやすさ」のチェックに要る、DB・環境の値を読む(計算は core/seo-check.ts)

/** ページごとに変わらない入力(サイトの設定・お店のデータ・環境)。編集画面のブラウザへも渡すので、JSON にできる値だけ・小さく */
export type SeoBase = Pick<SeoCheckInput, "seo" | "gbpCheck" | "includeProvider" | "lpHostSet"> & { data: SeoCheckInput["data"] };
/** 1 ページぶんの入力のうち、下書き(doc)以外 */
export type SeoContext = Omit<SeoCheckInput, "doc">;

/** チェックに要る分だけに絞ったお店のデータ(Instagram の投稿一覧など、大きいものは入れない) */
const slimData = (d: LpData): SeoBase["data"] => ({
  shop: d.shop,
  booking: d.booking,
  instagram: d.instagram ? { ...d.instagram, posts: [] } : null,
  contacts: d.contacts,
  map: d.map,
  today: d.today,
});

export async function loadSeoBase(opts: { includeProvider: boolean; data?: LpData }): Promise<SeoBase> {
  const [settings, data] = await Promise.all([getLpSettings(), opts.data ? Promise.resolve(opts.data) : lpHost.data.load({ live: false })]);
  return { seo: settings, gbpCheck: settings.gbpCheck, includeProvider: opts.includeProvider, lpHostSet: lpHosts().length > 0, data: slimData(data) };
}

/** そのページのチェックの入力(doc 以外)。pages = いまある全ページ */
export function seoContextFor(base: SeoBase, pages: readonly LpPage[], page: Pick<LpPage, "id" | "title">): SeoContext {
  const others = pages.filter((p) => p.id !== page.id && p.published);
  return {
    ...base,
    pageTitle: page.title,
    otherTitles: others.map((p) => lpMeta(p.published!, p.title, base.data.shop.name).title.trim()),
    otherPagesHavePlace: others.some((p) => hasPlaceSection(p.published!)),
  };
}

/** 全ページの下書きのチェック(一覧の札用)。要改善の数 = open */
export async function seoSummaries(includeProvider: boolean): Promise<Map<number, ReturnType<typeof seoSummary>>> {
  const [pages, base] = await Promise.all([listLpPages(), loadSeoBase({ includeProvider })]);
  return new Map(pages.map((p) => [p.id, seoSummary(seoCheck({ ...seoContextFor(base, pages, p), doc: p.draft }))]));
}
