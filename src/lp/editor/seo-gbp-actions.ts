"use server";

import { revalidatePath } from "next/cache";
import { gbpKey } from "@/lp/core/seo-gbp";
import { lpHost } from "@/lp/host/server";
import { requireLpPublish } from "@/lp/server/guards";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";

export type GbpResult = { ok: true } | { error: string };

/**
 * 「Google ビジネスプロフィールと同じ表記か」の確認を記録する。公開できる人だけ。
 * same = 「同じです」(いまの店名・住所・電話の目印を残す。店舗情報が変わったら、また確かめる) / none = 「使っていません」
 * 目印は、ブラウザから受け取らず、サーバーがいまの店舗情報から作る
 */
export async function saveGbpCheck(kind: string): Promise<GbpResult> {
  try {
    await requireLpPublish();
  } catch (e) {
    return { error: e instanceof Error ? e.message : "保存できませんでした" };
  }
  if (kind !== "same" && kind !== "none") return { error: "保存できませんでした" };
  const [s, data] = await Promise.all([getLpSettings(), lpHost.data.load({ live: false })]);
  await saveLpSettings({ ...s, gbpCheck: { at: new Date().toISOString(), key: kind === "none" ? "" : gbpKey(data.shop), none: kind === "none" } });
  await lpHost.audit.record("lp.settings", { pageId: null, details: { gbpCheck: kind } });
  revalidatePath("/admin/lp");
  return { ok: true };
}
