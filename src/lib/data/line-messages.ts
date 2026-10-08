import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, lineMessages, type LineMessageKind } from "@/db/schema";
import { pushLine } from "@/lib/notify/line";
import { getBookingSettings } from "@/lib/settings";

/** お客様に公式 LINE から送り、結果を履歴に残す(失敗も残す) */
export async function sendLineToCustomer(
  customerId: number,
  text: string,
  meta: { kind: LineMessageKind; reservationId?: number | null },
): Promise<{ ok: boolean; error?: string }> {
  const [c, s] = await Promise.all([db.query.customers.findFirst({ where: eq(customers.id, customerId) }), getBookingSettings()]);
  if (!c?.lineUserId) return { ok: false, error: "このお客様は LINE と連携していません" };
  if (!s.messagingToken) return { ok: false, error: "公式アカウントのアクセストークンが未設定です（設定 → Web 予約・LINE）" };
  const r = await pushLine(s.messagingToken, c.lineUserId, text);
  await db.insert(lineMessages).values({
    customerId,
    reservationId: meta.reservationId ?? null,
    kind: meta.kind,
    body: text.trim(),
    status: r.ok ? "sent" : "failed",
    error: r.ok ? null : r.error,
  });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

export async function listLineMessages(customerId: number, limit = 20) {
  return db.select().from(lineMessages).where(eq(lineMessages.customerId, customerId)).orderBy(desc(lineMessages.id)).limit(limit);
}

/** 予約について最後に送った LINE(確定・お断りの通知) */
export async function lastLineForReservation(reservationId: number) {
  const [row] = await db
    .select()
    .from(lineMessages)
    .where(eq(lineMessages.reservationId, reservationId))
    .orderBy(desc(lineMessages.id))
    .limit(1);
  return row ?? null;
}

/** LINE で送れる状態か(トークン設定済み) */
export async function isLineMessagingReady() {
  return Boolean((await getBookingSettings()).messagingToken);
}
