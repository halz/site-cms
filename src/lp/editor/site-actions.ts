"use server";

import { revalidatePath } from "next/cache";
import { bookingUrlError, LP_BUSINESS_KIND_MAX } from "@/lp/core/doc";
import { lpHost } from "@/lp/host/server";
import { invalidateLpInAction } from "@/lp/server/cache";
import { requireLpPublish } from "@/lp/server/guards";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";

export type LpSiteSettingsState = { error?: string; ok?: string } | null;

/** LP 全体の設定: 業種(AI への前提)と、予約ボタンの行き先(外部の予約サイト)。公開できる人だけ */
export async function saveLpSiteSettings(_: LpSiteSettingsState, fd: FormData): Promise<LpSiteSettingsState> {
  try {
    await requireLpPublish();
  } catch (e) {
    return { error: e instanceof Error ? e.message : "保存できませんでした" };
  }
  const businessKind = String(fd.get("businessKind") ?? "").trim().slice(0, LP_BUSINESS_KIND_MAX);
  const bookingUrl = String(fd.get("bookingUrl") ?? "").trim();
  const error = bookingUrlError(bookingUrl);
  if (error) return { error };
  const s = await getLpSettings();
  const next = { ...s, businessKind, bookingUrl: bookingUrl ? new URL(bookingUrl).toString() : null };
  if (next.businessKind === s.businessKind && next.bookingUrl === s.bookingUrl) return { ok: "変更はありません" };
  await saveLpSettings(next);
  await lpHost.audit.record("lp.settings", {
    pageId: null,
    details: { businessKind: [s.businessKind, next.businessKind], bookingUrl: [s.bookingUrl, next.bookingUrl] },
  });
  // 公開ページのボタンの行き先が変わる
  invalidateLpInAction();
  revalidatePath("/admin/lp");
  revalidatePath("/admin/settings");
  return { ok: "保存しました" };
}
