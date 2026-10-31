import { describe, expect, it } from "vitest";
import { decideCheckin, normalizeCheckinSettings, parseMenuLines, recalcLines, roundUpToStep } from "../checkin";

describe("decideCheckin", () => {
  it("予約がなければ受付待ち", () => {
    expect(decideCheckin([])).toEqual({ kind: "waiting", reason: "none" });
  });
  it("予約が 1 件ならその予約を来店済みに", () => {
    expect(decideCheckin([{ id: 5, status: "booked", startMin: 600 }])).toEqual({ kind: "reservation", reservationId: 5 });
  });
  it("予約が複数なら受付待ち(スタッフが判断)", () => {
    expect(
      decideCheckin([
        { id: 1, status: "booked", startMin: 600 },
        { id: 2, status: "booked", startMin: 900 },
      ]),
    ).toEqual({ kind: "waiting", reason: "multiple" });
  });
  it("承認待ち・提案中しかなければ受付待ち", () => {
    expect(decideCheckin([{ id: 1, status: "requested", startMin: 600 }])).toEqual({ kind: "waiting", reason: "pending" });
    expect(decideCheckin([{ id: 1, status: "proposed", startMin: 600 }])).toEqual({ kind: "waiting", reason: "pending" });
  });
  it("キャンセル済みは無視する", () => {
    expect(
      decideCheckin([
        { id: 1, status: "cancelled", startMin: 600 },
        { id: 2, status: "booked", startMin: 900 },
      ]),
    ).toEqual({ kind: "reservation", reservationId: 2 });
  });
  it("すでに来店済み・施術中・会計済みなら何もしない(冪等)", () => {
    expect(
      decideCheckin([
        { id: 1, status: "checked_in", startMin: 600 },
        { id: 2, status: "booked", startMin: 900 },
      ]),
    ).toEqual({ kind: "already", reservationId: 1 });
    expect(decideCheckin([{ id: 3, status: "in_service", startMin: 600 }])).toEqual({ kind: "already", reservationId: 3 });
    expect(decideCheckin([{ id: 4, status: "done", startMin: 600 }])).toEqual({ kind: "already", reservationId: 4 });
  });
});

describe("recalcLines / parseMenuLines", () => {
  const cut = { menuId: 1, name: "カット", category: "cut", price: 5000, durationMin: 60 };
  it("合計時間と料金を出す", () => {
    expect(recalcLines([cut, { menuId: null, name: "前髪", category: "other", price: 500, durationMin: 10 }])).toEqual({ durationMin: 70, price: 5500 });
  });
  it("カスタム行(menuId なし)を受け付ける", () => {
    const r = parseMenuLines([cut, { menuId: null, name: " 前髪カット ", category: "", price: 500, durationMin: 10 }]);
    expect(r.error).toBeUndefined();
    expect(r.lines?.[1]).toMatchObject({ menuId: null, name: "前髪カット", category: "other", price: 500, durationMin: 10, processStartMin: null });
  });
  it("空・名前なし・不正な数値を弾く", () => {
    expect(parseMenuLines([]).error).toBeTruthy();
    expect(parseMenuLines([{ ...cut, name: "" }]).error).toContain("名前");
    expect(parseMenuLines([{ ...cut, price: -1 }]).error).toContain("料金");
    expect(parseMenuLines([{ ...cut, durationMin: 1.5 }]).error).toContain("所要時間");
    expect(parseMenuLines("x").error).toBeTruthy();
  });
});

describe("settings / time", () => {
  it("設定は既定 off、不正値は既定に戻す", () => {
    expect(normalizeCheckinSettings(undefined)).toEqual({ enabled: false, autoOpenKarte: true, sound: true });
    expect(normalizeCheckinSettings({ enabled: "yes", sound: false })).toEqual({ enabled: false, autoOpenKarte: true, sound: false });
  });
  it("開始時刻を刻みに切り上げる", () => {
    expect(roundUpToStep(601, 15)).toBe(615);
    expect(roundUpToStep(600, 15)).toBe(600);
    expect(roundUpToStep(24 * 60 - 3, 15)).toBe(24 * 60 - 15);
  });
});
