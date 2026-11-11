import type { ReservationStatus, SubscriptionStatus } from "@/db/schema";
import { addDays, diffDays } from "./time";

/** サブスクの 1 期間の長さ。開始日から 30 日ごとに 1 回使える */
export const CYCLE_DAYS = 30;

export type SubscriptionLike = {
  startDate: string;
  status: SubscriptionStatus;
  suspendedOn: string | null;
  cancelledOn: string | null;
};

/** サブスクメニューが入っている予約(利用の記録) */
export type SubscriptionUse = { reservationId: number; date: string; status: ReservationStatus };

export type Cycle = { index: number; from: string; to: string };

/** その日を含む期間(開始日〜29 日後 が 1 回目)。開始前なら null */
export function cycleOf(start: string, date: string): Cycle | null {
  if (date < start) return null;
  const index = Math.floor(diffDays(start, date) / CYCLE_DAYS);
  const from = addDays(start, index * CYCLE_DAYS);
  return { index, from, to: addDays(from, CYCLE_DAYS - 1) };
}

/**
 * 利用できる最後の日。加入中は null(ずっと使える)。
 * 解約: 解約した日を含む期間の最後の日まで / 停止: 停止した日を含む期間の前日まで(その期間の支払いが確認できていない)
 */
export function lastValidDate(s: SubscriptionLike): string | null {
  if (s.status === "cancelled") {
    const c = cycleOf(s.startDate, s.cancelledOn && s.cancelledOn > s.startDate ? s.cancelledOn : s.startDate);
    return c ? c.to : null;
  }
  if (s.status === "suspended") {
    const c = cycleOf(s.startDate, s.suspendedOn && s.suspendedOn > s.startDate ? s.suspendedOn : s.startDate);
    return c ? addDays(c.from, -1) : null;
  }
  return null;
}

/** その日にサブスクが有効か(使える期間の中か) */
export function validOn(s: SubscriptionLike, date: string): boolean {
  if (date < s.startDate) return false;
  const last = lastValidDate(s);
  if (s.status === "active") return true;
  return last != null && last >= s.startDate && date <= last;
}

/** 回数に数えない予約(キャンセル・お断り)。無断キャンセルは使ったことになる */
const NOT_COUNTED: ReservationStatus[] = ["cancelled", "declined"];

/** その日を含む期間に、すでに使っている(予約している)ものがあれば返す */
export function findUseInCycle(s: SubscriptionLike, date: string, uses: SubscriptionUse[], excludeReservationId?: number): SubscriptionUse | undefined {
  const c = cycleOf(s.startDate, date);
  if (!c) return undefined;
  return uses.find((u) => u.reservationId !== excludeReservationId && !NOT_COUNTED.includes(u.status) && u.date >= c.from && u.date <= c.to);
}

/** その日にサブスクメニューを予約できるか。できないときは理由 */
export function canUseOn(s: SubscriptionLike, date: string, uses: SubscriptionUse[], excludeReservationId?: number): { ok: true } | { ok: false; reason: string } {
  if (!validOn(s, date)) return { ok: false, reason: "この日はサブスクの対象期間外です" };
  const used = findUseInCycle(s, date, uses, excludeReservationId);
  if (used) return { ok: false, reason: `この期間（${cycleOf(s.startDate, date)!.from}〜${cycleOf(s.startDate, date)!.to}）の1回分はすでに予約・利用済みです` };
  return { ok: true };
}

export type CycleState = "notStarted" | "available" | "booked" | "used" | "ended";

/** 今日時点の状態(カルテ・マイページの表示用) */
export function currentState(
  s: SubscriptionLike,
  today: string,
  uses: SubscriptionUse[],
): { state: CycleState; cycle: Cycle | null; use?: SubscriptionUse; nextRefill: string | null; validUntil: string | null } {
  const validUntil = lastValidDate(s);
  const cycle = cycleOf(s.startDate, today);
  if (!cycle) return { state: "notStarted", cycle: null, nextRefill: s.status === "active" ? s.startDate : null, validUntil };
  if (!validOn(s, today)) return { state: "ended", cycle, nextRefill: null, validUntil };
  const use = findUseInCycle(s, today, uses);
  const nextRefill = s.status === "active" ? addDays(cycle.to, 1) : null;
  if (!use) return { state: "available", cycle, nextRefill, validUntil };
  const done = use.status === "done" || use.status === "no_show" || use.date < today;
  return { state: done ? "used" : "booked", cycle, use, nextRefill, validUntil };
}

export const CYCLE_STATE_LABELS: Record<CycleState, string> = {
  notStarted: "開始前",
  available: "今回分 未使用",
  booked: "今回分 予約済み",
  used: "今回分 使用済み",
  ended: "利用期間終了",
};

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: "加入中",
  suspended: "停止中（支払い未確認）",
  cancelled: "解約済み",
};
