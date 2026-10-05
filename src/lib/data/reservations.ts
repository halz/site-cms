import "server-only";
import { and, asc, eq, gte, inArray, lt, ne, or } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";

export async function getReservationsForDate(date: string) {
  return db.query.reservations.findMany({
    where: eq(reservations.date, date),
    orderBy: [asc(reservations.startMin)],
    with: { customer: true, menus: true, sale: true },
  });
}
export type DayReservation = Awaited<ReturnType<typeof getReservationsForDate>>[number];

export async function getReservationsInRange(from: string, to: string) {
  return db.query.reservations.findMany({
    where: (r, { and, gte, lte }) => and(gte(r.date, from), lte(r.date, to), ne(r.status, "cancelled")),
    columns: { id: true, date: true, status: true },
  });
}

export async function getReservation(id: number) {
  return db.query.reservations.findFirst({
    where: eq(reservations.id, id),
    with: { customer: true, menus: true, karte: true, sale: { with: { items: true } } },
  });
}

/** 同じ日の有効な予約(キャンセル・無断以外) */
export async function getActiveSlots(date: string) {
  return db
    .select({ id: reservations.id, startMin: reservations.startMin, endMin: reservations.endMin })
    .from(reservations)
    .where(and(eq(reservations.date, date), inArray(reservations.status, ["booked", "in_service", "done"])));
}

export async function getUpcomingForCustomer(customerId: number, today: string) {
  return db.query.reservations.findMany({
    where: and(eq(reservations.customerId, customerId), gte(reservations.date, today), eq(reservations.status, "booked")),
    orderBy: [asc(reservations.date), asc(reservations.startMin)],
    with: { menus: true },
  });
}

export function menuLabel(menus: { name: string }[]): string {
  return menus.map((m) => m.name).join("・") || "メニュー未設定";
}

/** 指定日より前に来店(会計済)がない = 新規の顧客ID */
export async function findFirstVisitCustomerIds(customerIds: number[], date: string): Promise<Set<number>> {
  if (!customerIds.length) return new Set();
  const visited = await db
    .selectDistinct({ customerId: reservations.customerId })
    .from(reservations)
    .where(
      and(inArray(reservations.customerId, customerIds), eq(reservations.status, "done"), lt(reservations.date, date)),
    );
  const set = new Set(visited.map((v) => v.customerId));
  return new Set(customerIds.filter((id) => !set.has(id)));
}

export function toTimelineItems(list: DayReservation[], firstVisit: Set<number>) {
  return list.map((r) => ({
    id: r.id,
    startMin: r.startMin,
    endMin: r.endMin,
    status: r.status,
    customerName: r.customer.name,
    menu: menuLabel(r.menus),
    note: r.note,
    firstVisit: firstVisit.has(r.customerId),
  }));
}

/** 会計待ち: 施術中、または前日以前の予約のまま会計されていないもの */
function awaitingWhere(today: string) {
  return or(
    eq(reservations.status, "in_service"),
    and(eq(reservations.status, "booked"), lt(reservations.date, today)),
  );
}

export async function getAwaitingCheckout(today: string) {
  return db.query.reservations.findMany({
    where: awaitingWhere(today),
    orderBy: (r, { asc, desc }) => [desc(r.status), asc(r.date), asc(r.startMin)],
    with: { customer: true, menus: true },
  });
}

export async function countAwaitingCheckout(today: string) {
  const rows = await db
    .select({ id: reservations.id })
    .from(reservations)
    .where(awaitingWhere(today));
  return rows.length;
}

/** 検索メニュー用: 期間内の予約(予約中・施術中) */
export async function getUpcomingReservations(from: string, to: string) {
  const list = await db.query.reservations.findMany({
    where: (r, { and, gte, lte }) => and(gte(r.date, from), lte(r.date, to), inArray(r.status, ["booked", "in_service"])),
    orderBy: [asc(reservations.date), asc(reservations.startMin)],
    with: { customer: { columns: { name: true } }, menus: { columns: { name: true } } },
  });
  return list.map((r) => ({
    id: r.id,
    date: r.date,
    startMin: r.startMin,
    status: r.status,
    customerName: r.customer.name,
    menu: menuLabel(r.menus),
  }));
}
