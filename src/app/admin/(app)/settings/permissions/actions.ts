"use server";

import { revalidatePath } from "next/cache";
import { requireGod } from "@/lib/auth";
import { audit, logAudit } from "@/lib/data/audit";
import { getPermissionSettings, getSmsSettings, savePermissionSettings, saveSmsSettings } from "@/lib/settings";

export type PermissionsState = { error?: string; ok?: string } | null;

/** 設定 → 権限の保存。変えられるのはオーナー(Godmode)だけ */
export async function savePermissions(_: PermissionsState, fd: FormData): Promise<PermissionsState> {
  await requireGod();
  const before = await getPermissionSettings();
  const after = {
    staffCanEditSale: fd.get("staffCanEditSale") === "on",
    staffCanVoidSale: fd.get("staffCanVoidSale") === "on",
    staffCanManageSms: fd.get("staffCanManageSms") === "on",
    staffCanEditLp: fd.get("staffCanEditLp") === "on",
    staffCanPublishLp: fd.get("staffCanPublishLp") === "on",
  };
  await savePermissionSettings(after);
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    await logAudit({ actor: "owner", action: "permissions.update", targetType: "settings", details: { before, after } });
  }
  // ボタンの出し分けが変わるので管理画面全体を更新
  revalidatePath("/", "layout");
  return { ok: "保存しました" };
}

/** 機能のオン・オフ(SMS 送信)。切り替えられるのはオーナー(Godmode)だけ */
export async function saveSmsFeature(enabled: boolean): Promise<PermissionsState> {
  await requireGod();
  const s = await getSmsSettings();
  if (s.enabled === enabled) return { ok: "変更はありません" };
  // Webhook の URL に入れる値は、初めてオンにしたときに作る
  await saveSmsSettings({ ...s, enabled, webhookSecret: s.webhookSecret ?? crypto.randomUUID().replace(/-/g, "") });
  await audit("settings.sms_feature", { actor: "owner", targetType: "settings", details: { enabled } });
  revalidatePath("/", "layout");
  return { ok: enabled ? "SMS 送信をオンにしました" : "SMS 送信をオフにしました" };
}
