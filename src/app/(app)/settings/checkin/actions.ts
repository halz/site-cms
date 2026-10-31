"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { saveCheckinSettings } from "@/lib/settings";

export type CheckinSettingsState = { error?: string; ok?: string } | null;

export async function saveCheckin(_: CheckinSettingsState, fd: FormData): Promise<CheckinSettingsState> {
  await requireAuth();
  await saveCheckinSettings({
    enabled: fd.get("enabled") === "on",
    autoOpenKarte: fd.get("autoOpenKarte") === "on",
    sound: fd.get("sound") === "on",
  });
  // メニュー・バッジ・ボタンの出し分けが変わるので管理画面全体を更新
  revalidatePath("/", "layout");
  revalidatePath("/book/checkin");
  return { ok: "保存しました" };
}
