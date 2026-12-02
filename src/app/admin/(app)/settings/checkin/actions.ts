"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields } from "@/lib/domain/audit";
import { getCheckinSettings, saveCheckinSettings } from "@/lib/settings";

export type CheckinSettingsState = { error?: string; ok?: string } | null;

export async function saveCheckin(_: CheckinSettingsState, fd: FormData): Promise<CheckinSettingsState> {
  await requireAuth();
  const before = await getCheckinSettings();
  const after = { ...before, enabled: fd.get("enabled") === "on", autoOpenKarte: fd.get("autoOpenKarte") === "on", sound: fd.get("sound") === "on" };
  await saveCheckinSettings(after);
  await audit("settings.checkin", { targetType: "settings", details: { changes: diffFields(before, after) } });
  // メニュー・バッジ・ボタンの出し分けが変わるので管理画面全体を更新
  revalidatePath("/", "layout");
  revalidatePath("/book/checkin");
  return { ok: "保存しました" };
}
