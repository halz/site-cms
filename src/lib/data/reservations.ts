import "server-only";
import { and, asc, eq, gte, inArray, lt, notInArray, or } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { reservationSegments } from "@/lib/domain/steps";
import { menuLabel } from "@/lib/domain/visit";

export async function getReservationsForDate(date: string) {
  return db.query.reservations.findMany({
    where: eq(reservations.date, date),
    orderBy: [asc(reservations.startMin)],
    with: { customer: true, menus: { with: { menu: true } }, sale: { with: { items: true } }, staff: true },
  });
}
export type DayReservation = Awaited<ReturnType<typeof getReservationsForDate>>[number];

export async function getReservationsInRange(from: string, to: string) {
  return db.query.reservations.findMany({
    where: (r, { and, gte, lte }) => and(gte(r.date, from), lte(r.date, to), notInArray(r.status, ["cancelled", "declined"])),
    columns: { id: true, date: true, status: true },
  });
}

export async function getReservation(id: number) {
  return db.query.reservations.findFirst({
    where: eq(reservations.id, id),
    with: { customer: true, menus: { with: { menu: true } }, karte: true, sale: { with: { items: true } }, photos: { columns: { id: true } }, staff: true },
  });
}

export async function getUpcomingForCustomer(customerId: number, today: string) {
  return db.query.reservations.findMany({
    where: and(eq(reservations.customerId, customerId), gte(reservations.date, today), inArray(reservations.status, ["requested", "proposed", "booked", "checked_in"])),
    orderBy: [asc(reservations.date), asc(reservations.startMin)],
    with: { menus: true },
  });
}

export { menuLabel, visitLabel } from "@/lib/domain/visit";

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
    category: r.menus[0]?.category ?? null,
    color: r.color,
    note: r.note,
    firstVisit: firstVisit.has(r.customerId),
    staffId: r.staffId,
    staffName: r.staff?.name ?? null,
    // 工程(手が空く時間を斜線で見せる)
    segments: reservationSegments(r.menus, r.startMin, r.endMin).map((s) => ({ name: s.name, startMin: s.startMin, endMin: s.endMin, free: s.free })),
  }));
}

/** 会計待ち: 施術中、または前日以前の予約・来店済のまま会計されていないもの */
function awaitingWhere(today: string) {
  return or(
    eq(reservations.status, "in_service"),
    and(inArray(reservations.status, ["booked", "checked_in"]), lt(reservations.date, today)),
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
    where: (r, { and, gte, lte }) => and(gte(r.date, from), lte(r.date, to), inArray(r.status, ["requested", "proposed", "booked", "checked_in", "in_service"])),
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
