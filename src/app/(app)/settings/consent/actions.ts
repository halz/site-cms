"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { getConsentSettings, saveConsentSettings } from "@/lib/settings";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";

export type ConsentFormState = { error?: string; ok?: string } | null;

const Input = z.object({
  title: z.string().trim().min(1, "タイトルを入力してください").max(80),
  body: z.string().trim().min(1, "本文を入力してください").max(5000),
});

export async function saveConsentForm(_: ConsentFormState, fd: FormData): Promise<ConsentFormState> {
  await requireAuth();
  const parsed = Input.safeParse({ title: fd.get("title"), body: fd.get("body") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const categories = fd.getAll("categories").filter((c): c is string => typeof c === "string" && c in MENU_CATEGORY_LABELS);
  const s = await getConsentSettings();
  await saveConsentSettings({ ...s, ...parsed.data, categories });
  revalidatePath("/settings/consent");
  revalidatePath("/reservations", "layout");
  return { ok: "保存しました" };
}
