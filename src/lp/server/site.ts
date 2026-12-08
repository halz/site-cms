import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, lpPages, settings } from "@/lp/host/db";
import { normalizeLpDoc, siteHeaderOf } from "@/lp/core/doc";
import { type LpSite, type LpSiteHeader, mergeSite, normalizeLpSite } from "@/lp/core/site";

// サイト共通の設定(ナビとフッター)。ほかの設定と同じ settings テーブルの 1 行(key = "lp-site")。新しいテーブルは足さない。
// 下書き・公開の 2 段にはしない(全ページに効く小さな設定。保存するとすぐお客様のページへ反映される。反映は呼び出し側が invalidateLpInAction で行う)
const SITE_KEY = "lp-site";

/** 設定と、保存されているか(行があるか)。行が無いサイト(P3 より前から公開している・まだ保存していない)は、共通のヘッダー・フッターを使わない(公開 HTML を変えない) */
export async function readLpSite(): Promise<{ site: LpSite; saved: boolean }> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, SITE_KEY) });
  return { site: normalizeLpSite(row?.value), saved: row !== undefined };
}

export async function getLpSite(): Promise<LpSite> {
  return (await readLpSite()).site;
}

async function writeLpSite(value: LpSite): Promise<void> {
  await db.insert(settings).values({ key: SITE_KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

/**
 * 設定を直す。保存の直前に読み直して、その値(と、行がすでにあるか)を edit に渡す。edit が null を返したら、何も書かない(書いたときだけ、直した後の設定を返す)。
 * 自動で lp-site を初めて作る処理が、読み直しの時点で行がすでにあれば(持ち主が先に保存していた)、作るのをやめるために使う
 */
export async function updateLpSiteWith(edit: (current: LpSite, saved: boolean) => LpSite | null): Promise<LpSite | null> {
  const { site, saved } = await readLpSite();
  const next = edit(site, saved);
  if (!next) return null;
  const normalized = normalizeLpSite(next);
  await writeLpSite(normalized);
  return normalized;
}

/** 設定を直す(保存の直前に読み直して、その値に変更を重ねる)。直した後の設定を返す */
export async function updateLpSite(edit: (current: LpSite) => LpSite): Promise<LpSite> {
  const next = normalizeLpSite(edit(await getLpSite()));
  await writeLpSite(next);
  return next;
}

/** 管理画面からの保存: 画面を開いたときの値(base)から変えた分だけを、保存の直前に読み直した値に重ねる(core/site.ts の mergeSite) */
export const saveLpSiteMerged = (base: LpSite, next: LpSite): Promise<LpSite> => updateLpSite((current) => mergeSite(current, base, next));

/**
 * ホームのページの、公開中のヘッダーの設定(共通の設定がまだ無いときの代わり)。ホームが無い・まだ公開していなければ null。
 * 下書きは使わない(お客様に見えている見た目を、共通の設定の出発点にする)
 */
export async function getHomeHeader(): Promise<LpSiteHeader | null> {
  const row = await db.query.lpPages.findFirst({ where: and(eq(lpPages.isHome, true), isNotNull(lpPages.published)), columns: { published: true } });
  return row?.published ? siteHeaderOf(normalizeLpDoc(row.published).header) : null;
}
