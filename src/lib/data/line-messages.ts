import "server-only";
import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, lineMessages, reservations, type LineMessageKind } from "@/db/schema";
import { INACTIVE_STATUSES } from "@/lib/labels";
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

/** 管理画面のチャットで返信するための文面を「返信待ち」として残す(Push はしない) */
export async function recordLineDraft(customerId: number, text: string, meta: { kind: LineMessageKind; reservationId?: number | null }) {
  const [row] = await db
    .insert(lineMessages)
    .values({ customerId, reservationId: meta.reservationId ?? null, kind: meta.kind, body: text.trim(), status: "draft" })
    .returning();
  return row;
}

/** チャットで返信した記録。返信待ちの行があればそれを更新し、無ければ新しく残す */
export async function recordLineManual(customerId: number, text: string, meta: { kind: LineMessageKind; reservationId?: number | null; draftId?: number | null }) {
  const body = text.trim();
  if (meta.draftId) {
    const [row] = await db
      .update(lineMessages)
      .set({ body, status: "manual", error: null })
      .where(and(eq(lineMessages.id, meta.draftId), eq(lineMessages.customerId, customerId), eq(lineMessages.status, "draft")))
      .returning();
    if (row) return row;
  }
  const [row] = await db
    .insert(lineMessages)
    .values({ customerId, reservationId: meta.reservationId ?? null, kind: meta.kind, body, status: "manual" })
    .returning();
  return row;
}

/** チャットでの返信待ち(予約ごとに最新の履歴が draft のもの)。取り消し済みなどの予約は除く */
export async function listPendingLineDrafts() {
  const drafts = await db
    .select({ id: lineMessages.id, reservationId: lineMessages.reservationId, customerId: lineMessages.customerId, kind: lineMessages.kind })
    .from(lineMessages)
    .where(eq(lineMessages.status, "draft"))
    .orderBy(desc(lineMessages.id));
  const ids = [...new Set(drafts.map((d) => d.reservationId).filter((x): x is number => x != null))];
  if (!ids.length) return [];
  const latest = await db
    .select({ id: lineMessages.id, reservationId: lineMessages.reservationId })
    .from(lineMessages)
    .where(inArray(lineMessages.reservationId, ids))
    .orderBy(desc(lineMessages.id));
  const latestByReservation = new Map<number, number>();
  for (const m of latest) if (m.reservationId != null && !latestByReservation.has(m.reservationId)) latestByReservation.set(m.reservationId, m.id);
  const live = drafts.filter((d) => d.reservationId != null && latestByReservation.get(d.reservationId) === d.id);
  if (!live.length) return [];
  const rows = await db.query.reservations.findMany({
    where: and(inArray(reservations.id, live.map((d) => d.reservationId!)), notInArray(reservations.status, [...INACTIVE_STATUSES])),
    with: { customer: { columns: { id: true, name: true, lineName: true } }, menus: true },
  });
  const kindOf = new Map(live.map((d) => [d.reservationId!, d.kind]));
  return rows.map((r) => ({ ...r, draftKind: kindOf.get(r.id)! })).sort((a, b) => (a.date + a.startMin).localeCompare(b.date + b.startMin));
}
