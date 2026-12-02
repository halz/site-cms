"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canManageSms } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { refreshSmsStatuses, sendSmsTo } from "@/lib/data/sms";
import { diffFields } from "@/lib/domain/audit";
import { getSmsSettings, saveSmsSettings, type SmsSettings } from "@/lib/settings";

export type SmsFormState = { error?: string; ok?: string } | null;

/** SMS 連携の設定を見る・変えられる人だけ(Godmode、または権限で許可されたスタッフ) */
async function requireSmsManager() {
  if (!(await canManageSms())) redirect("/admin/settings");
}

async function saveWithAudit(action: string, before: SmsSettings, after: SmsSettings) {
  await saveSmsSettings(after);
  const changes = diffFields(before, after, { ignore: ["enabled"] });
  if (Object.keys(changes).length) await audit(action, { targetType: "settings", details: { changes } });
  revalidatePath("/admin/settings/sms");
  revalidatePath("/admin/messages");
  revalidatePath("/admin/customers", "layout");
}

/** 接続(環境・本番 URL・API トークン)と送り方(上限・自動送信)。トークンは空欄なら変更しない */
export async function saveSmsConnection(_: SmsFormState, fd: FormData): Promise<SmsFormState> {
  await requireSmsManager();
  const s = await getSmsSettings();
  const env = fd.get("env") === "production" ? "production" : "sandbox";
  const productionUrl = String(fd.get("productionUrl") ?? "").trim().replace(/\/+$/, "") || null;
  // 開発中(next dev)だけ、ローカルの試験用サーバー(http://localhost)も入れられる
  const devLocal = process.env.NODE_ENV === "development" && /^http:\/\/localhost(:\d+)?$/.test(productionUrl ?? "");
  if (productionUrl && !devLocal && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(productionUrl))
    return { error: "本番の URL は https:// から始まるドメインだけを入れてください（例: https://xxxx.cpaasnow.com）" };
  if (env === "production" && !productionUrl) return { error: "本番に切り替えるには、契約時に案内された本番の URL を入れてください" };
  const token = String(fd.get("apiToken") ?? "").trim();
  if (token && (token.length < 16 || /\s/.test(token))) return { error: "API トークンは SMSLINK の管理画面「設定」に表示される値をそのまま貼り付けてください" };
  const limitRaw = String(fd.get("monthlyLimit") ?? "").normalize("NFKC").trim();
  const monthlyLimit = limitRaw ? Number(limitRaw) : null;
  if (monthlyLimit != null && !(Number.isInteger(monthlyLimit) && monthlyLimit >= 1 && monthlyLimit <= 1_000_000)) return { error: "月の上限は 1 以上の整数（通数）で入力してください" };

  await saveWithAudit("settings.sms", s, {
    ...s,
    env,
    productionUrl,
    apiToken: token || s.apiToken,
    monthlyLimit,
    autoBookingNotice: fd.get("autoBookingNotice") === "on",
    autoReminder: fd.get("autoReminder") === "on",
    webhookSecret: s.webhookSecret ?? crypto.randomUUID().replace(/-/g, ""),
  });
  return { ok: "保存しました" };
}

export async function clearSmsToken() {
  await requireSmsManager();
  const s = await getSmsSettings();
  await saveWithAudit("settings.sms", s, { ...s, apiToken: null });
}

/** Webhook の URL を作り直す(漏れたときなど)。SMSLINK の管理画面にも登録し直す */
export async function regenerateSmsWebhook() {
  await requireSmsManager();
  const s = await getSmsSettings();
  await saveWithAudit("settings.sms", s, { ...s, webhookSecret: crypto.randomUUID().replace(/-/g, "") });
}

/** テスト送信(開発環境なら本物は送られない)。送信記録と監査ログに残る */
export async function sendSmsTest(_: SmsFormState, fd: FormData): Promise<SmsFormState> {
  await requireSmsManager();
  const to = String(fd.get("to") ?? "");
  const text = String(fd.get("text") ?? "");
  const r = await sendSmsTo(to, text, { kind: "test" });
  revalidatePath("/admin/settings/sms");
  return r.ok ? { ok: "SMSLINK が受け付けました。結果は下の「送信の記録」に出ます（数十秒〜数分）" } : { error: r.error };
}

/** 送信中の分の結果を SMSLINK に問い合わせる */
export async function refreshSmsNow(): Promise<SmsFormState> {
  await requireSmsManager();
  const n = await refreshSmsStatuses();
  revalidatePath("/admin/settings/sms");
  return { ok: n ? `${n} 件の結果を更新しました` : "新しい結果はありませんでした" };
}
