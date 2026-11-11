import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { customerSubscriptions, menus, reservationMenus, reservations } from "@/db/schema";
import { canUseOn, currentState, lastValidDate, type SubscriptionUse } from "@/lib/domain/subscription";

type Exec = Pick<typeof db, "select">;

/** サブスクのメニュー一覧(有効なもの) */
export async function listSubscriptionMenus() {
  return db.query.menus.findMany({ where: and(eq(menus.active, true), eq(menus.isSubscription, true)), orderBy: (m, { asc }) => [asc(m.sortOrder), asc(m.id)] });
}

/** お客様の加入(新しい順) */
export async function listCustomerSubscriptions(customerId: number) {
  return db.query.customerSubscriptions.findMany({
    where: eq(customerSubscriptions.customerId, customerId),
    with: { menu: true },
    orderBy: [desc(customerSubscriptions.id)],
  });
}

/** お客様がサブスクメニューを使った(予約した)記録 */
export async function subscriptionUses(customerId: number, menuIds: number[], exec: Exec = db): Promise<Map<number, SubscriptionUse[]>> {
  const map = new Map<number, SubscriptionUse[]>();
  if (!menuIds.length) return map;
  const rows = await exec
    .select({ menuId: reservationMenus.menuId, reservationId: reservations.id, date: reservations.date, status: reservations.status })
    .from(reservationMenus)
    .innerJoin(reservations, eq(reservations.id, reservationMenus.reservationId))
    .where(and(eq(reservations.customerId, customerId), inArray(reservationMenus.menuId, menuIds)));
  for (const r of rows) {
    if (r.menuId == null) continue;
    map.set(r.menuId, [...(map.get(r.menuId) ?? []), { reservationId: r.reservationId, date: r.date, status: r.status }]);
  }
  return map;
}

/** カルテ・マイページ用: 加入ごとの今日時点の状態 */
export async function subscriptionsWithState(customerId: number, today: string) {
  const subs = await listCustomerSubscriptions(customerId);
  const uses = await subscriptionUses(customerId, [...new Set(subs.map((s) => s.menuId))]);
  return subs.map((s) => ({ ...s, ...currentState(s, today, uses.get(s.menuId) ?? []) }));
}
export type SubscriptionWithState = Awaited<ReturnType<typeof subscriptionsWithState>>[number];

/** 予約に出す: 今日以降に使える加入のサブスクメニュー(メニュー ID ごと) */
export async function bookableSubscriptionMenuIds(customerId: number, today: string): Promise<Set<number>> {
  const subs = await listCustomerSubscriptions(customerId);
  const ids = subs.filter((s) => s.menu.active && s.menu.isSubscription && (s.status === "active" || (lastValidDate(s) ?? "") >= today)).map((s) => s.menuId);
  return new Set(ids);
}

/**
 * 予約を保存する前の確認: サブスクメニューごとに、その日に使える加入があり、その期間の 1 回分が残っているか。
 * 問題がなければ null、あればお客様向けの理由
 */
export async function checkSubscriptionBooking(
  customerId: number,
  menuIds: number[],
  date: string,
  excludeReservationId?: number,
  exec: Exec = db,
): Promise<string | null> {
  if (!menuIds.length) return null;
  const subMenus = await exec.select({ id: menus.id, name: menus.name }).from(menus).where(and(inArray(menus.id, menuIds), eq(menus.isSubscription, true)));
  if (!subMenus.length) return null;
  const subs = await exec.select().from(customerSubscriptions).where(and(eq(customerSubscriptions.customerId, customerId), inArray(customerSubscriptions.menuId, subMenus.map((m) => m.id))));
  const uses = await subscriptionUses(customerId, subMenus.map((m) => m.id), exec);
  for (const m of subMenus) {
    const mine = subs.filter((s) => s.menuId === m.id);
    if (!mine.length) return `「${m.name}」はサブスクにご加入のお客様だけが予約できます`;
    const results = mine.map((s) => canUseOn(s, date, uses.get(m.id) ?? [], excludeReservationId));
    if (!results.some((r) => r.ok)) {
      const reason = results.find((r): r is { ok: false; reason: string } => !r.ok)?.reason ?? "この日は予約できません";
      return `「${m.name}」: ${reason}`;
    }
  }
  return null;
}

/** サブスクメニューの ID(予約・会計で 0 円にする判定用) */
export async function subscriptionMenuIds(ids: number[], exec: Exec = db): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await exec.select({ id: menus.id }).from(menus).where(and(inArray(menus.id, ids), eq(menus.isSubscription, true)));
  return new Set(rows.map((r) => r.id));
}

/** 管理画面の予約フォーム用: お客様ごとに、今日以降に使えるサブスクメニューの ID */
export async function subscriberMenuMap(today: string): Promise<Record<number, number[]>> {
  const subs = await db.query.customerSubscriptions.findMany({ with: { menu: { columns: { active: true, isSubscription: true } } } });
  const map: Record<number, number[]> = {};
  for (const s of subs) {
    if (!s.menu.active || !s.menu.isSubscription) continue;
    if (s.status !== "active" && (lastValidDate(s) ?? "") < today) continue;
    map[s.customerId] = [...new Set([...(map[s.customerId] ?? []), s.menuId])];
  }
  return map;
}
