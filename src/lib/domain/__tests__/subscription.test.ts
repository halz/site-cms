import { describe, expect, it } from "vitest";
import { canUseOn, currentState, cycleOf, lastValidDate, type SubscriptionLike, validOn } from "../subscription";

const sub = (p: Partial<SubscriptionLike> = {}): SubscriptionLike => ({ startDate: "2026-11-01", status: "active", suspendedOn: null, cancelledOn: null, ...p });

describe("サブスクの期間", () => {
  it("開始日から 30 日ごと", () => {
    expect(cycleOf("2026-11-01", "2026-10-31")).toBeNull();
    expect(cycleOf("2026-11-01", "2026-11-01")).toEqual({ index: 0, from: "2026-11-01", to: "2026-11-30" });
    expect(cycleOf("2026-11-01", "2026-11-30")).toEqual({ index: 0, from: "2026-11-01", to: "2026-11-30" });
    expect(cycleOf("2026-11-01", "2026-12-01")).toEqual({ index: 1, from: "2026-12-01", to: "2026-12-30" });
    expect(cycleOf("2026-11-01", "2027-01-15")).toEqual({ index: 2, from: "2026-12-31", to: "2027-01-29" });
  });

  it("加入中はずっと有効、解約は解約日を含む期間の最後まで、停止は停止日を含む期間の前日まで", () => {
    expect(validOn(sub(), "2027-06-01")).toBe(true);
    expect(validOn(sub(), "2026-10-31")).toBe(false);
    const c = sub({ status: "cancelled", cancelledOn: "2026-12-10" });
    expect(lastValidDate(c)).toBe("2026-12-30");
    expect(validOn(c, "2026-12-30")).toBe(true);
    expect(validOn(c, "2026-12-31")).toBe(false);
    const s = sub({ status: "suspended", suspendedOn: "2026-12-05" });
    expect(lastValidDate(s)).toBe("2026-11-30");
    expect(validOn(s, "2026-11-20")).toBe(true);
    expect(validOn(s, "2026-12-05")).toBe(false);
    // 1 回目の期間で停止 = 使える日はない
    expect(validOn(sub({ status: "suspended", suspendedOn: "2026-11-03" }), "2026-11-03")).toBe(false);
  });

  it("1 期間に 1 回。キャンセル・お断りは数えず、無断キャンセルは数える。繰り越さない", () => {
    const uses = [{ reservationId: 1, date: "2026-11-10", status: "done" as const }];
    expect(canUseOn(sub(), "2026-11-20", uses).ok).toBe(false);
    expect(canUseOn(sub(), "2026-12-01", uses).ok).toBe(true);
    // 変更中の自分自身は数えない
    expect(canUseOn(sub(), "2026-11-20", uses, 1).ok).toBe(true);
    expect(canUseOn(sub(), "2026-11-20", [{ reservationId: 2, date: "2026-11-10", status: "cancelled" }]).ok).toBe(true);
    expect(canUseOn(sub(), "2026-11-20", [{ reservationId: 3, date: "2026-11-10", status: "no_show" }]).ok).toBe(false);
    // 前の期間に使わなくても、次の期間は 1 回だけ
    const two = [{ reservationId: 4, date: "2026-12-02", status: "booked" as const }];
    expect(canUseOn(sub(), "2026-12-20", two).ok).toBe(false);
    expect(canUseOn(sub({ status: "cancelled", cancelledOn: "2026-11-15" }), "2026-12-05", []).ok).toBe(false);
  });

  it("今日の状態と次の補充日", () => {
    expect(currentState(sub(), "2026-11-15", []).state).toBe("available");
    expect(currentState(sub(), "2026-11-15", []).nextRefill).toBe("2026-12-01");
    expect(currentState(sub(), "2026-11-15", [{ reservationId: 1, date: "2026-11-20", status: "booked" }]).state).toBe("booked");
    expect(currentState(sub(), "2026-11-25", [{ reservationId: 1, date: "2026-11-20", status: "done" }]).state).toBe("used");
    expect(currentState(sub({ startDate: "2026-12-01" }), "2026-11-15", []).state).toBe("notStarted");
    const c = currentState(sub({ status: "cancelled", cancelledOn: "2026-11-10" }), "2026-11-15", []);
    expect(c.nextRefill).toBeNull();
    expect(c.validUntil).toBe("2026-11-30");
    expect(currentState(sub({ status: "cancelled", cancelledOn: "2026-11-10" }), "2026-12-02", []).state).toBe("ended");
  });
});
