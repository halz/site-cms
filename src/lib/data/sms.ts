import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, messageTasks, smsMessages, type SmsKind } from "@/db/schema";
import { audit } from "@/lib/data/audit";
import { monthStartIso, smsLength, SMS_MAX_LENGTH, toSmsNumber } from "@/lib/domain/sms";
import { jstDate } from "@/lib/domain/time";
import { fetchSmsResults, sendSms, type SmsDelivery } from "@/lib/notify/smslink";
import { getSmsSettings, smsEndpoint, type SmsSettings } from "@/lib/settings";

export type SmsResult = { ok: true; id: number } | { ok: false; error: string };

/** SMS を送れる状態か(機能オン・トークンと接続先あり)。送れないときは理由 */
export function smsReadyError(s: SmsSettings): string | null {
  if (!s.enabled) return "SMS 送信はオフになっています（設定 → 権限 の「機能」）";
  if (!s.apiToken) return "SMSLINK の API トークンが未設定です（設定 → SMS 連携）";
  if (s.env === "production" && !s.productionUrl) return "本番環境の URL が未設定です（設定 → SMS 連携）";
  return null;
}

/** 今月(JST)に使った通数。届いた分は実際の通数、送信中の分は 1 通として数える */
export async function smsUsageThisMonth(today = jstDate()): Promise<{ count: number; usage: number; failed: number }> {
  const [row] = await db
    .select({
      count: sql<number>`count(*)`,
      usage: sql<number>`coalesce(sum(case when ${smsMessages.status} = 'delivered' then coalesce(${smsMessages.usageCount}, 1) when ${smsMessages.status} = 'accepted' then 1 else 0 end), 0)`,
      failed: sql<number>`coalesce(sum(case when ${smsMessages.status} = 'failed' then 1 else 0 end), 0)`,
    })
    .from(smsMessages)
    .where(gte(smsMessages.createdAt, monthStartIso(today)));
  return { count: Number(row?.count ?? 0), usage: Number(row?.usage ?? 0), failed: Number(row?.failed ?? 0) };
}

/**
 * SMS を 1 通送り、結果を送信記録と監査ログに残す(失敗も残す)。
 * 送れない状態(オフ・未設定・携帯番号でない・月の上限)ならエラーを返して送らない
 */
export async function sendSmsTo(
  phone: string | null | undefined,
  text: string,
  meta: { kind: SmsKind; customerId?: number | null; reservationId?: number | null; messageTaskId?: number | null; actor?: string },
): Promise<SmsResult> {
  const s = await getSmsSettings();
  const notReady = smsReadyError(s);
  if (notReady) return { ok: false, error: notReady };
  const ep = smsEndpoint(s)!;
  const to = toSmsNumber(phone);
  if (!to) return { ok: false, error: "携帯電話の番号（070・080・090 など）が登録されていないため、SMS を送れません" };
  const body = text.trim();
  if (!body) return { ok: false, error: "本文を入力してください" };
  if (smsLength(body) > SMS_MAX_LENGTH) return { ok: false, error: `本文が長すぎます（改行は 2 文字として ${SMS_MAX_LENGTH} 文字まで）` };
  if (s.monthlyLimit != null) {
    const { usage } = await smsUsageThisMonth();
    if (usage >= s.monthlyLimit) return { ok: false, error: `今月の上限（${s.monthlyLimit} 通）に達したため送信を止めています（設定 → SMS 連携で変更できます）` };
  }

  const [row] = await db
    .insert(smsMessages)
    .values({
      customerId: meta.customerId ?? null,
      reservationId: meta.reservationId ?? null,
      messageTaskId: meta.messageTaskId ?? null,
      kind: meta.kind,
      to,
      body,
      status: "accepted",
    })
    .returning({ id: smsMessages.id });
  const r = await sendSms(ep, to, body, `rota-${row.id}`);
  await db
    .update(smsMessages)
    .set(r.ok ? { deliveryOrderId: r.deliveryOrderId } : { status: "failed", error: r.error })
    .where(eq(smsMessages.id, row.id));
  await audit("message.sms", {
    ...(meta.actor ? { actor: meta.actor } : {}),
    targetType: meta.customerId ? "customer" : "message",
    targetId: meta.customerId ?? row.id,
    details: { smsId: row.id, kind: meta.kind, to: maskPhone(to), env: s.env, ok: r.ok, ...(r.ok ? {} : { error: r.error }), text: body.slice(0, 200) },
  });
  return r.ok ? { ok: true, id: row.id } : { ok: false, error: r.error };
}

/** お客様に SMS を送る(登録の電話番号へ) */
export async function sendSmsToCustomer(
  customerId: number,
  text: string,
  meta: { kind: SmsKind; reservationId?: number | null; messageTaskId?: number | null; actor?: string },
): Promise<SmsResult> {
  const c = await db.query.customers.findFirst({ where: eq(customers.id, customerId), columns: { id: true, phone: true } });
  if (!c) return { ok: false, error: "お客様が見つかりません" };
  return sendSmsTo(c.phone, text, { ...meta, customerId });
}

/** 監査ログ用: 番号の真ん中を伏せる */
export function maskPhone(n: string): string {
  return n.length >= 8 ? `${n.slice(0, 3)}-****-${n.slice(-4)}` : n;
}

/** 配信結果(Webhook・結果取得 API)を送信記録に反映する */
export async function applySmsDelivery(d: SmsDelivery): Promise<boolean> {
  if (d.status !== "delivered" && d.status !== "failed") return false;
  const updated = await db
    .update(smsMessages)
    .set({
      status: d.status,
      carrier: d.carrier,
      usageCount: d.usageCount,
      deliveredAt: d.deliveredAt,
      error: d.status === "failed" ? (d.errorCode ?? d.errorMessage ?? "failed") : null,
    })
    .where(eq(smsMessages.deliveryOrderId, d.deliveryOrderId))
    .returning({ id: smsMessages.id });
  return updated.length > 0;
}

/** 送信中のまま残っている分の結果を取りに行く(Webhook が届かなかったときの補い)。更新した件数 */
export async function refreshSmsStatuses(): Promise<number> {
  const s = await getSmsSettings();
  const ep = smsEndpoint(s);
  if (!ep) return 0;
  const pending = await db
    .select({ orderId: smsMessages.deliveryOrderId })
    .from(smsMessages)
    .where(and(eq(smsMessages.status, "accepted"), isNotNull(smsMessages.deliveryOrderId)))
    .orderBy(desc(smsMessages.id))
    .limit(100);
  const ids = pending.map((p) => p.orderId!).filter(Boolean);
  if (!ids.length) return 0;
  const res = await fetchSmsResults(ep, ids);
  if ("error" in res) return 0;
  let n = 0;
  for (const d of res) if (await applySmsDelivery(d)) n++;
  return n;
}

/** お客様の最近の SMS(カルテ用) */
export async function listCustomerSms(customerId: number, limit = 10) {
  return db.select().from(smsMessages).where(eq(smsMessages.customerId, customerId)).orderBy(desc(smsMessages.id)).limit(limit);
}

/** 最近の SMS(設定画面の送信記録) */
export async function listRecentSms(limit = 20) {
  return db.query.smsMessages.findMany({ orderBy: [desc(smsMessages.id)], limit });
}

/** 連絡キューの送信に使った SMS(task id → 最新の SMS) */
export async function smsForTasks(taskIds: number[]) {
  if (!taskIds.length) return new Map<number, typeof smsMessages.$inferSelect>();
  const rows = await db.select().from(smsMessages).where(inArray(smsMessages.messageTaskId, taskIds)).orderBy(desc(smsMessages.id));
  const map = new Map<number, typeof smsMessages.$inferSelect>();
  for (const r of rows) if (r.messageTaskId != null && !map.has(r.messageTaskId)) map.set(r.messageTaskId, r);
  return map;
}

/**
 * 毎朝の自動処理: 今日送る前日リマインドのうち、LINE 未連携で携帯番号のあるお客様に SMS で送り、送信済みにする(設定でオンのときだけ)。
 * 同じ番号への連続送信は届かないことがあるため、1 つの番号には 1 通だけ送り、残りは連絡画面に残す
 */
export async function sendDueRemindersBySms(today: string): Promise<{ sent: number; failed: number }> {
  const s = await getSmsSettings();
  if (!s.enabled || !s.autoReminder || smsReadyError(s)) return { sent: 0, failed: 0 };
  const tasks = await db.query.messageTasks.findMany({
    where: and(eq(messageTasks.kind, "reminder"), eq(messageTasks.status, "pending"), lte(messageTasks.dueDate, today)),
    with: { customer: { columns: { id: true, phone: true, lineUserId: true } } },
  });
  const used = new Set<string>();
  let sent = 0;
  let failed = 0;
  for (const t of tasks) {
    if (t.customer.lineUserId) continue; // LINE 連携済みのお客様は LINE で(連絡画面から)
    const to = toSmsNumber(t.customer.phone);
    if (!to || used.has(to)) continue;
    used.add(to);
    const r = await sendSmsTo(to, t.body, { kind: "task", customerId: t.customerId, reservationId: t.reservationId, messageTaskId: t.id, actor: "system" });
    if (r.ok) {
      sent++;
      await db.update(messageTasks).set({ status: "sent", channel: "sms", sentAt: new Date().toISOString() }).where(eq(messageTasks.id, t.id));
    } else {
      failed++;
      if (/上限|オフ|未設定/.test(r.error)) break; // 月の上限などは続けても送れない
    }
  }
  return { sent, failed };
}
