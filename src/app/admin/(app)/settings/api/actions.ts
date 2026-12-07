"use server";

import { revalidatePath } from "next/cache";
import { requireGod } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { API_SWITCH_KEYS, type ApiSwitches } from "@/lib/domain/api-switches";
import { getApiSwitches, saveApiSwitches } from "@/lib/settings";

export type ApiSwitchesState = { error?: string; ok?: string } | null;

/** 設定 → API の保存。変えられるのはオーナー(Godmode)だけ */
export async function saveApiSwitchesAction(_: ApiSwitchesState, fd: FormData): Promise<ApiSwitchesState> {
  await requireGod();
  const before = await getApiSwitches();
  const after = Object.fromEntries(API_SWITCH_KEYS.map((k) => [k, fd.get(k) === "on"])) as ApiSwitches;
  if (JSON.stringify(before) === JSON.stringify(after)) return { ok: "変更はありません" };
  await saveApiSwitches(after);
  await audit("settings.api_switches", { actor: "owner", targetType: "settings", details: { before, after } });
  revalidatePath("/admin/settings/api");
  return { ok: "保存しました" };
}
