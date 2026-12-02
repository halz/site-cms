"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { messageTasks } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { sendLineToCustomer } from "@/lib/data/line-messages";
import { sendSmsToCustomer } from "@/lib/data/sms";
import { MESSAGE_KIND_LABELS } from "@/lib/data/messages";
import { getChannels } from "@/lib/notify";
import { getSettings } from "@/lib/settings";

async function setStatus(id: number, status: "pending" | "sent" | "skipped", channel: string | null, action?: string) {
  const task = await db.query.messageTasks.findFirst({ where: eq(messageTasks.id, id), columns: { customerId: true, kind: true, status: true } });
  await db
    .update(messageTasks)
    .set({ status, channel, sentAt: status === "pending" ? null : new Date().toISOString() })
    .where(eq(messageTasks.id, id));
  const a = action ?? (status === "sent" ? "message.sent" : status === "skipped" ? "message.skip" : "message.reopen");
  await audit(a, { targetType: "message", targetId: id, details: { customerId: task?.customerId, kind: task ? MESSAGE_KIND_LABELS[task.kind] : undefined, from: task?.status, channel } });
  revalidatePath("/", "layout");
}

export async function markSent(id: number, channel: string) {
  await requireAuth();
  await setStatus(id, "sent", channel);
}

export async function skipTask(id: number) {
  await requireAuth();
  await setStatus(id, "skipped", null);
}

export async function reopenTask(id: number) {
  await requireAuth();
  await setStatus(id, "pending", null);
}

/** メールの自動送信(RESEND_API_KEY / MAIL_FROM 設定時) */
export async function sendEmail(id: number): Promise<{ error?: string }> {
  await requireAuth();
  const task = await db.query.messageTasks.findFirst({ where: eq(messageTasks.id, id), with: { customer: true } });
  if (!task || task.status !== "pending") return { error: "送信対象が見つかりません" };
  const email = getChannels().find((c) => c.id === "email");
  if (!email?.autoSend || !email.available(task.customer)) return { error: "メール送信は設定されていません" };
  const s = await getSettings();
  try {
    await email.autoSend(task.customer, task.body, `【${s.shopName}】${MESSAGE_KIND_LABELS[task.kind]}`);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "送信に失敗しました" };
  }
  await setStatus(id, "sent", "email", "message.email");
  return {};
}

/** 公式 LINE から送る(LINE 連携済みのお客様・トークン設定時) */
export async function sendLine(id: number): Promise<{ error?: string }> {
  await requireAuth();
  const task = await db.query.messageTasks.findFirst({ where: eq(messageTasks.id, id) });
  if (!task || task.status !== "pending") return { error: "送信対象が見つかりません" };
  const r = await sendLineToCustomer(task.customerId, task.body, { kind: "task", reservationId: task.reservationId });
  if (!r.ok) {
    await audit("message.line", { targetType: "message", targetId: id, details: { customerId: task.customerId, ok: false, error: r.error } });
    return { error: r.error };
  }
  await setStatus(id, "sent", "line", "message.line");
  return {};
}

/** SMSLINK(API)で SMS を送る(SMS 機能がオン・接続設定済みのとき)。送れたら送信済みにする */
export async function sendSmsTask(id: number): Promise<{ error?: string }> {
  await requireAuth();
  const task = await db.query.messageTasks.findFirst({ where: eq(messageTasks.id, id) });
  if (!task || task.status !== "pending") return { error: "送信対象が見つかりません" };
  const r = await sendSmsToCustomer(task.customerId, task.body, { kind: "task", reservationId: task.reservationId, messageTaskId: task.id });
  if (!r.ok) return { error: r.error };
  await setStatus(id, "sent", "sms", "message.sent");
  return {};
}
