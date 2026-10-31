import "server-only";
import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { checkins, type CheckinMethod, customers, reservations } from "@/db/schema";
import { logAudit } from "@/lib/data/audit";
import { getLastVisit } from "@/lib/data/customers";
import { getReservationsForDate, menuLabel } from "@/lib/data/reservations";
import { decideCheckin, type CheckinDecision } from "@/lib/domain/checkin";
import { jstDate } from "@/lib/domain/time";

type Tx = Pick<typeof db, "query" | "select" | "insert" | "update">;

export type CheckinResult =
  | { kind: "reservation"; reservationId: number; checkinId: number }
  | { kind: "already"; reservationId: number }
  | { kind: "waiting"; checkinId: number; created: boolean; reason: Extract<CheckinDecision, { kind: "waiting" }>["reason"] };

/**
 * チェックインを確定する。当日の予約が 1 件ならその予約を来店済みに、なければ受付待ちを作る。
 * 同じお客様が続けて押しても予約・受付待ちは増えない(冪等)。
 * reservationId を渡すと(スタッフの手動チェックイン)、その予約だけを対象にする
 */
export async function performCheckIn(p: { customerId: number; method: CheckinMethod; actor: string; reservationId?: number; date?: string }): Promise<CheckinResult | null> {
  const date = p.date ?? jstDate();
  const action = p.method === "self" ? "checkin.self" : "checkin.staff";
  return db.transaction(
    async (tx) => {
      const customer = await tx.query.customers.findFirst({ where: eq(customers.id, p.customerId), columns: { id: true } });
      if (!customer) return null;

      const arrive = async (reservationId: number): Promise<CheckinResult | null> => {
        const updated = await tx
          .update(reservations)
          .set({ status: "checked_in", checkedInAt: new Date().toISOString(), checkinMethod: p.method })
          .where(and(eq(reservations.id, reservationId), eq(reservations.status, "booked")))
          .returning({ id: reservations.id });
        if (!updated.length) return null;
        const [c] = await tx
          .insert(checkins)
          .values({ customerId: p.customerId, reservationId, date, method: p.method, status: "linked", resolvedAt: new Date().toISOString() })
          .returning({ id: checkins.id });
        await logAudit({ actor: p.actor, action, targetType: "reservation", targetId: reservationId, details: { checkinId: c.id } }, tx);
        return { kind: "reservation", reservationId, checkinId: c.id };
      };

      if (p.reservationId) {
        const r = await tx.query.reservations.findFirst({ where: eq(reservations.id, p.reservationId), columns: { id: true, customerId: true, status: true } });
        if (!r || r.customerId !== p.customerId) return null;
        if (r.status === "checked_in" || r.status === "in_service" || r.status === "done") return { kind: "already", reservationId: r.id };
        return arrive(r.id);
      }

      const today = await tx.query.reservations.findMany({
        where: and(eq(reservations.customerId, p.customerId), eq(reservations.date, date)),
        columns: { id: true, status: true, startMin: true },
      });
      const d = decideCheckin(today);
      if (d.kind === "already") return d;
      if (d.kind === "reservation") {
        const r = await arrive(d.reservationId);
        if (r) return r;
      }
      // 受付待ち(すでにあればそれを返す)
      const existing = await tx.query.checkins.findFirst({
        where: and(eq(checkins.customerId, p.customerId), eq(checkins.date, date), eq(checkins.status, "waiting")),
        columns: { id: true },
      });
      const reason = d.kind === "waiting" ? d.reason : "none";
      if (existing) return { kind: "waiting", checkinId: existing.id, created: false, reason };
      const [c] = await tx
        .insert(checkins)
        .values({ customerId: p.customerId, date, method: p.method, status: "waiting", note: reason })
        .returning({ id: checkins.id });
      await logAudit({ actor: p.actor, action, targetType: "checkin", targetId: c.id, details: { reason } }, tx);
      return { kind: "waiting", checkinId: c.id, created: true, reason };
    },
    { behavior: "immediate" },
  );
}

export async function getCheckin(id: number) {
  return db.query.checkins.findFirst({ where: eq(checkins.id, id), with: { customer: true, reservation: true } });
}

/** 受付待ちを当日の予約に紐付ける(受付から予約を作ったとき) */
export async function linkCheckin(checkinId: number, reservationId: number, exec: Tx = db): Promise<boolean> {
  const updated = await exec
    .update(checkins)
    .set({ reservationId, status: "linked", resolvedAt: new Date().toISOString() })
    .where(and(eq(checkins.id, checkinId), eq(checkins.status, "waiting")))
    .returning({ id: checkins.id });
  return updated.length > 0;
}

export async function dismissCheckin(checkinId: number, actor: string): Promise<boolean> {
  const updated = await db
    .update(checkins)
    .set({ status: "dismissed", resolvedAt: new Date().toISOString() })
    .where(and(eq(checkins.id, checkinId), eq(checkins.status, "waiting")))
    .returning({ id: checkins.id });
  if (updated.length) await logAudit({ actor, action: "checkin.dismiss", targetType: "checkin", targetId: checkinId });
  return updated.length > 0;
}

export async function countWaiting(date: string): Promise<number> {
  const rows = await db.select({ id: checkins.id }).from(checkins).where(and(eq(checkins.date, date), eq(checkins.status, "waiting")));
  return rows.length;
}

/** 受付ページ用: 受付待ち・来店済・施術中・会計済(当日) */
export async function listReception(date: string) {
  const [waitingRows, list] = await Promise.all([
    db.query.checkins.findMany({
      where: and(eq(checkins.date, date), eq(checkins.status, "waiting")),
      orderBy: [asc(checkins.createdAt)],
      with: { customer: true },
    }),
    getReservationsForDate(date),
  ]);
  const waiting = await Promise.all(
    waitingRows.map(async (c) => {
      const [last, todays] = await Promise.all([
        getLastVisit(c.customerId, date),
        db.query.reservations.findMany({
          where: and(eq(reservations.customerId, c.customerId), eq(reservations.date, date), inArray(reservations.status, ["requested", "proposed", "booked"])),
          orderBy: [asc(reservations.startMin)],
          with: { menus: true },
        }),
      ]);
      return { ...c, last, todays };
    }),
  );
  const byStatus = (s: (typeof list)[number]["status"]) => list.filter((r) => r.status === s);
  return { waiting, arrived: byStatus("checked_in"), inService: byStatus("in_service"), done: byStatus("done") };
}

/** 管理画面のポーリング用: sinceId より後に作られたチェックイン(受付待ち・予約紐付け) */
export async function latestCheckinEvents(sinceId: number | null) {
  const rows = await db.query.checkins.findMany({
    where: sinceId == null ? undefined : gt(checkins.id, sinceId),
    orderBy: [desc(checkins.id)],
    limit: 20,
    with: { customer: { columns: { id: true, name: true } }, reservation: { columns: { id: true, startMin: true, status: true }, with: { menus: { columns: { name: true } } } } },
  });
  return rows.map((c) => ({
    id: c.id,
    customerId: c.customerId,
    name: c.customer.name,
    method: c.method,
    status: c.status,
    reservationId: c.reservationId,
    startMin: c.reservation?.startMin ?? null,
    menu: c.reservation ? menuLabel(c.reservation.menus) : null,
    createdAt: c.createdAt,
  }));
}

export async function latestCheckinId(): Promise<number> {
  const row = await db.query.checkins.findFirst({ orderBy: [desc(checkins.id)], columns: { id: true } });
  return row?.id ?? 0;
}
