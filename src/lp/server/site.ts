import "server-only";
import { eq } from "drizzle-orm";
import { db, settings } from "@/lp/host/db";
import { type LpSite, mergeSite, normalizeLpSite } from "@/lp/core/site";

// サイト共通の設定(ナビとフッター)。ほかの設定と同じ settings テーブルの 1 行(key = "lp-site")。新しいテーブルは足さない。
// 下書き・公開の 2 段にはしない(全ページに効く小さな設定。保存するとすぐお客様のページへ反映される。反映は呼び出し側が invalidateLpInAction で行う)
const SITE_KEY = "lp-site";

export async function getLpSite(): Promise<LpSite> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, SITE_KEY) });
  return normalizeLpSite(row?.value);
}

async function writeLpSite(value: LpSite): Promise<void> {
  await db.insert(settings).values({ key: SITE_KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

/** 設定を直す(保存の直前に読み直して、その値に変更を重ねる)。直した後の設定を返す */
export async function updateLpSite(edit: (current: LpSite) => LpSite): Promise<LpSite> {
  const next = normalizeLpSite(edit(await getLpSite()));
  await writeLpSite(next);
  return next;
}

/** 管理画面からの保存: 画面を開いたときの値(base)から変えた分だけを、保存の直前に読み直した値に重ねる(core/site.ts の mergeSite) */
export const saveLpSiteMerged = (base: LpSite, next: LpSite): Promise<LpSite> => updateLpSite((current) => mergeSite(current, base, next));
