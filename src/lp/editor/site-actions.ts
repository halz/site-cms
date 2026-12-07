"use server";

import { revalidatePath } from "next/cache";
import { bookingUrlError, CONTACT_KINDS, CONTACT_LIMITS, contactValueError, type LpContactMethod, LP_BUSINESS_KIND_MAX, LP_LIST_MAX } from "@/lp/core/doc";
import { normalizeContacts } from "@/lp/core/contacts";
import { lpHost } from "@/lp/host/server";
import { invalidateLpInAction } from "@/lp/server/cache";
import { requireLpPublish } from "@/lp/server/guards";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";

export type LpSiteSettingsState = { error?: string; ok?: string } | null;

/** 連絡手段の入力(フォームの contacts = JSON)を検査して、保存する形にする。エラーは、どの手段のどこが悪いかを知らせる */
function parseContacts(raw: string): { contacts: LpContactMethod[] } | { error: string } {
  let rows: unknown;
  try {
    rows = JSON.parse(raw || "[]");
  } catch {
    return { error: "連絡手段の内容を読み取れませんでした。ページを開き直してください" };
  }
  if (!Array.isArray(rows)) return { error: "連絡手段の内容を読み取れませんでした。ページを開き直してください" };
  if (rows.length > LP_LIST_MAX.contactSettings) return { error: `連絡手段は ${LP_LIST_MAX.contactSettings} 件までです` };
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const [i, r] of rows.entries()) {
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const value = typeof o.value === "string" ? o.value : "";
    // 長さは、種類を調べるより先に見る(画面の上限を超えた値は、切らずにエラー。切ると別の宛先になり得る)
    if (value.length > CONTACT_LIMITS.value) return { error: `連絡手段 ${i + 1}: 連絡先は ${CONTACT_LIMITS.value} 字までです（いまは ${value.length} 字）` };
    const kind = (CONTACT_KINDS as readonly unknown[]).includes(o.kind) ? (o.kind as (typeof CONTACT_KINDS)[number]) : null;
    if (!kind) return { error: `連絡手段 ${i + 1}: 種類を選んでください` };
    const problem = contactValueError(kind, value);
    if (problem) return { error: `連絡手段 ${i + 1}: ${problem}` };
    // ID は画面が付けたものを使う(セクション・固定ボタンが覚えている)。無い・重なるときは、新しく付ける
    let id = typeof o.id === "string" ? o.id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24) : "";
    if (!id || seen.has(id)) id = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
    seen.add(id);
    out.push({ id, kind, label: typeof o.label === "string" ? o.label.trim().slice(0, 12) : "", value });
  }
  const contacts = normalizeContacts(out);
  // 検査を通った手段は、すべて残るはず(残らないなら画面と食い違っている)
  if (contacts.length !== out.length) return { error: "連絡手段の内容を確認できませんでした。ページを開き直してください" };
  return { contacts };
}

/** LP 全体の設定: 業種(AI への前提)・予約ボタンの行き先(外部の予約サイト)・連絡手段。公開できる人だけ */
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
  // 連絡手段の欄が無いフォーム(古い画面)からの保存は、連絡手段を変えない
  const parsed = fd.has("contacts") ? parseContacts(String(fd.get("contacts") ?? "")) : { contacts: s.contacts };
  if ("error" in parsed) return { error: parsed.error };
  const next = { ...s, businessKind, bookingUrl: bookingUrl ? new URL(bookingUrl).toString() : null, contacts: parsed.contacts };
  const contactsChanged = JSON.stringify(next.contacts) !== JSON.stringify(s.contacts);
  if (next.businessKind === s.businessKind && next.bookingUrl === s.bookingUrl && !contactsChanged) return { ok: "変更はありません" };
  await saveLpSettings(next);
  await lpHost.audit.record("lp.settings", {
    pageId: null,
    // 連絡先の中身(電話番号・メール)は記録に残さず、種類の並びだけを残す
    details: { businessKind: [s.businessKind, next.businessKind], bookingUrl: [s.bookingUrl, next.bookingUrl], ...(contactsChanged ? { contacts: [s.contacts.map((c) => c.kind), next.contacts.map((c) => c.kind)] } : {}) },
  });
  // 公開ページのボタンの行き先が変わる
  invalidateLpInAction();
  revalidatePath("/admin/lp");
  revalidatePath("/admin/settings");
  return { ok: "保存しました" };
}
