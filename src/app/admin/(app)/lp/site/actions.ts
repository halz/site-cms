"use server";

import { revalidatePath } from "next/cache";
import { lpHost } from "@/lp/host/server";
import { invalidateLpInAction } from "@/lp/server/cache";
import { requireLpPublish } from "@/lp/server/guards";
import { saveLpSiteMerged } from "@/lp/server/site";
import { type LpSite, normalizeLpSite } from "@/lp/core/site";

export type LpSiteFormState = { error?: string; ok?: string } | null;

/**
 * サイト共通のナビ・フッター・ヘッダーの見た目(複数ページのとき)を保存する。全ページに効く設定なので、公開できる人だけ。
 * 画面を開いたときの値(base)から変えた分だけを、保存の直前に読み直した値に重ねる(別の人が足したページを落とさない)。
 * 保存すると、すぐお客様のページへ反映される(下書き・公開の 2 段にはしない)
 */
export async function saveLpSiteAction(_: LpSiteFormState, fd: FormData): Promise<LpSiteFormState> {
  await requireLpPublish();
  let base: LpSite;
  let next: LpSite;
  try {
    base = normalizeLpSite(JSON.parse(String(fd.get("base") ?? "{}")));
    next = normalizeLpSite(JSON.parse(String(fd.get("next") ?? "{}")));
  } catch {
    return { error: "設定の内容を読み取れませんでした。ページを開き直してください" };
  }
  if (JSON.stringify(base) === JSON.stringify(next)) return { ok: "変更はありません" };
  const saved = await saveLpSiteMerged(base, next);
  await lpHost.audit.record("lp.settings", { pageId: null, details: { site: { navKind: saved.nav.kind, navItems: saved.nav.items.length, footer: saved.footer, sharedHeader: saved.header !== null } } });
  invalidateLpInAction();
  revalidatePath("/", "layout");
  return { ok: "保存しました。お客様のページに反映されています" };
}
