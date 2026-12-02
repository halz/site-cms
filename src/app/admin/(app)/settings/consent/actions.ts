"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields } from "@/lib/domain/audit";
import { MAX_CONSENT_TYPES, normalizeConsentTypes, type ConsentType } from "@/lib/domain/consent";
import { getConsentSettings, saveConsentSettings } from "@/lib/settings";

export type ConsentFormState = { error?: string; ok?: string } | null;

/** 同意書の種類(文面と紐付けるメニュー)を保存する。画面側で組み立てた JSON を検証して正規化 */
export async function saveConsentTypes(_: ConsentFormState, fd: FormData): Promise<ConsentFormState> {
  await requireAuth();
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("types") ?? "[]"));
  } catch {
    return { error: "形式が正しくありません" };
  }
  if (!Array.isArray(raw)) return { error: "形式が正しくありません" };
  if (raw.length > MAX_CONSENT_TYPES) return { error: `同意書は ${MAX_CONSENT_TYPES} 種類までです` };
  for (const [i, t] of (raw as Partial<ConsentType>[]).entries()) {
    if (!(typeof t?.title === "string" && t.title.trim())) return { error: `${i + 1} 番目の同意書のタイトルを入力してください` };
    if (!(typeof t.body === "string" && t.body.trim())) return { error: `「${t.title.trim()}」の本文を入力してください` };
  }
  const before = await getConsentSettings();
  const types = normalizeConsentTypes(raw);
  await saveConsentSettings({ types });
  await audit("settings.consent", { targetType: "settings", details: { before: before.types.map((t) => t.title), after: types.map((t) => t.title), changes: diffFields(before, { types }) } });
  revalidatePath("/admin/settings/consent");
  revalidatePath("/admin/reservations", "layout");
  revalidatePath("/admin/checkout", "layout");
  return { ok: "保存しました" };
}
