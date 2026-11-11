import "server-only";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db/client";
import { menus, reservations, scheduleBlocks } from "@/db/schema";
import { handsBusy, type BookingRules, type MenuStep, type ScheduledVisit } from "@/lib/domain/booking";
import type { Slot } from "@/lib/domain/schedule";
import type { BookingSettings, ShopSettings } from "@/lib/settings";

/** 枠を押さえている予約(承認待ちも含む) */
export const HOLDING_STATUSES = ["requested", "proposed", "booked", "checked_in", "in_service", "done"] as const;

/** 予約に含まれるメニューを、施術する順(メニューの並び順)に並べる */
export function orderSteps<T extends { menuId?: number | null; id?: number }>(list: T[], sortOf: Map<number, number>): T[] {
  return [...list].sort(
    (a, b) => (sortOf.get(a.menuId ?? -1) ?? 1e9) - (sortOf.get(b.menuId ?? -1) ?? 1e9) || (a.id ?? 0) - (b.id ?? 0),
  );
}

type Exec = Pick<typeof db, "query" | "select">;

/** 期間内に枠を押さえている予約と、手が埋まっている時間帯(日付ごと) */
export async function getScheduledVisitsByDate(from: string, to: string, exec: Exec = db): Promise<Map<string, ScheduledVisit[]>> {
  const [list, allMenus] = await Promise.all([
    exec.query.reservations.findMany({
      where: and(gte(reservations.date, from), lte(reservations.date, to), inArray(reservations.status, [...HOLDING_STATUSES])),
      with: { menus: { with: { menu: true } } },
    }),
    exec.select({ id: menus.id, sortOrder: menus.sortOrder }).from(menus),
  ]);
  const sortOf = new Map(allMenus.map((m) => [m.id, m.sortOrder]));
  const out = new Map<string, ScheduledVisit[]>();
  for (const r of list) {
    const v = { id: r.id, startMin: r.startMin, endMin: r.endMin, staffId: r.staffId, busy: handsBusy(r.startMin, r.endMin, orderSteps(r.menus, sortOf) as MenuStep[]) };
    out.set(r.date, [...(out.get(r.date) ?? []), v]);
  }
  return out;
}

/** その日に枠を押さえている予約と、手が埋まっている時間帯 */
export async function getScheduledVisits(date: string, exec: Exec = db): Promise<ScheduledVisit[]> {
  return (await getScheduledVisitsByDate(date, date, exec)).get(date) ?? [];
}

export async function getBlocks(date: string, exec: Exec = db): Promise<Slot[]> {
  return exec
    .select({ id: scheduleBlocks.id, startMin: scheduleBlocks.startMin, endMin: scheduleBlocks.endMin })
    .from(scheduleBlocks)
    .where(eq(scheduleBlocks.date, date));
}

export async function listBlocks(from: string) {
  return db.select().from(scheduleBlocks).where(gte(scheduleBlocks.date, from)).orderBy(asc(scheduleBlocks.date), asc(scheduleBlocks.startMin));
}

export async function getBlocksInRange(from: string, to: string) {
  return db
    .select()
    .from(scheduleBlocks)
    .where(and(gte(scheduleBlocks.date, from), lte(scheduleBlocks.date, to)));
}

export function bookingRules(s: ShopSettings, b: BookingSettings): BookingRules {
  return {
    openMin: s.openMin,
    closeMin: s.closeMin,
    closedWeekdays: s.closedWeekdays,
    slotStepMin: s.slotStepMin,
    maxParallel: s.maxParallel,
    leadMin: b.leadHours * 60,
    horizonDays: b.horizonDays,
  };
}

/** Web 予約に出すメニュー(並び順)。サブスクメニューは除く(加入中のお客様にだけ別に出す) */
export async function listBookableMenus() {
  return db.query.menus.findMany({
    where: and(eq(menus.active, true), eq(menus.bookable, true), eq(menus.isSubscription, false)),
    orderBy: [asc(menus.sortOrder), asc(menus.id)],
  });
}

export async function countRequested() {
  const rows = await db.select({ id: reservations.id }).from(reservations).where(eq(reservations.status, "requested"));
  return rows.length;
}

export async function listRequested() {
  return db.query.reservations.findMany({
    where: inArray(reservations.status, ["requested", "proposed"]),
    orderBy: [asc(reservations.date), asc(reservations.startMin)],
    with: { customer: true, menus: true },
  });
}
