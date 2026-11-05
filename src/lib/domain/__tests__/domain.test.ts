import { describe, expect, it } from "vitest";
import { toSalesCsv } from "../csv";
import { findRevisitCandidates, isBirthdayMonth, type VisitInfo } from "../followup";
import { summarizeDay, summarizeMonth, yen } from "../report";
import { findConflicts, freeRanges, layoutLanes } from "../schedule";
import { renderTemplate } from "../template";
import { addDays, diffDays, formatDateJa, hmToMin, isValidDate, jstDate, jstMinutes, minToHm, monthRange } from "../time";

describe("time", () => {
  it("JST で日付と時刻を返す", () => {
    const d = new Date("2026-09-29T15:30:00Z"); // JST 2026-09-30 00:30
    expect(jstDate(d)).toBe("2026-09-30");
    expect(jstMinutes(d)).toBe(30);
  });
  it("日付計算", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(diffDays("2026-09-01", "2026-10-16")).toBe(45);
    expect(formatDateJa("2026-10-03")).toBe("10/3(土)");
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("時刻変換と妥当性", () => {
    expect(minToHm(9 * 60 + 5)).toBe("09:05");
    expect(hmToMin("14:30")).toBe(870);
    expect(hmToMin("25:00")).toBeNull();
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-02-28")).toBe(true);
  });
});

describe("schedule", () => {
  const existing = [
    { id: 1, startMin: 600, endMin: 660 },
    { id: 2, startMin: 720, endMin: 810 },
  ];
  it("重なる予約を検出し、隣接は重複扱いしない", () => {
    expect(findConflicts(existing, { startMin: 650, endMin: 700 }).map((c) => c.id)).toEqual([1]);
    expect(findConflicts(existing, { startMin: 660, endMin: 720 })).toEqual([]);
    expect(findConflicts(existing, { startMin: 600, endMin: 660 }, 1)).toEqual([]);
  });
  it("重なった予約は別の列に並べる", () => {
    const laid = layoutLanes([
      { id: 1, startMin: 600, endMin: 720 },
      { id: 2, startMin: 630, endMin: 690 },
      { id: 3, startMin: 800, endMin: 860 },
    ]);
    const byId = Object.fromEntries(laid.map((l) => [l.id, l]));
    expect([byId[1].lane, byId[1].lanes]).toEqual([0, 2]);
    expect([byId[2].lane, byId[2].lanes]).toEqual([1, 2]);
    expect([byId[3].lane, byId[3].lanes]).toEqual([0, 1]);
  });
  it("営業時間内の空きを返す", () => {
    expect(freeRanges(existing, 600, 900)).toEqual([
      { startMin: 660, endMin: 720 },
      { startMin: 810, endMin: 900 },
    ]);
  });
});

describe("template", () => {
  it("差し込みと未定義の空文字化", () => {
    expect(renderTemplate("{name}様 {time}〜 {x}", { name: "佐藤", time: "10:00" })).toBe("佐藤様 10:00〜 ");
  });
});

describe("report", () => {
  it("日報を集計する", () => {
    const s = summarizeDay(
      [
        { total: 6000, paymentMethod: "cash", customerId: 1, items: [{ kind: "service", amount: 5500 }, { kind: "product", amount: 1000 }, { kind: "discount", amount: -500 }] },
        { total: 7700, paymentMethod: "card", customerId: 2, items: [{ kind: "service", amount: 7700 }] },
      ],
      [{ status: "done" }, { status: "done" }, { status: "cancelled" }, { status: "no_show" }],
      new Set([2]),
    );
    expect(s.total).toBe(13700);
    expect(s.averagePerCustomer).toBe(6850);
    expect(s.byPayment).toEqual({ cash: 6000, card: 7700, qr: 0, other: 0 });
    expect([s.serviceTotal, s.productTotal, s.discountTotal]).toEqual([13200, 1000, -500]);
    expect([s.newCustomers, s.repeatCustomers]).toEqual([1, 1]);
    expect([s.reservations, s.cancelled, s.noShow]).toEqual([3, 1, 1]);
  });
  it("収入・支出の調整を差し引きと現金残に反映する", () => {
    const s = summarizeDay(
      [{ total: 6000, paymentMethod: "cash", customerId: 1, items: [{ kind: "service", amount: 6000 }] }],
      [],
      new Set(),
      [
        { kind: "income", amount: 1000, paymentMethod: "cash" },
        { kind: "expense", amount: 300, paymentMethod: "cash" },
        { kind: "expense", amount: 2000, paymentMethod: "card" },
      ],
    );
    expect([s.incomeTotal, s.expenseTotal, s.net, s.cashNet]).toEqual([1000, 2300, 4700, 6700]);
  });
  it("金額表示", () => {
    expect(yen(15500)).toBe("¥15,500");
    expect(yen(-1000)).toBe("-¥1,000");
  });
  it("月次集計", () => {
    const m = summarizeMonth([
      { date: "2026-10-01", total: 20000, salesCount: 3 },
      { date: "2026-10-02", total: 10000, salesCount: 1 },
    ]);
    expect(m).toEqual({ total: 30000, salesCount: 4, openDays: 2, averagePerCustomer: 7500, averagePerDay: 15000 });
  });
});

describe("followup", () => {
  const base: VisitInfo = {
    customerId: 1,
    lastVisitDate: "2026-08-01",
    lastMenuNames: ["カット"],
    cycleDays: 45,
    hasFutureReservation: false,
    allowContact: true,
  };
  it("サイクル経過・次回予約なし・連絡可の顧客だけ抽出", () => {
    const today = "2026-09-20"; // 50日経過
    const res = findRevisitCandidates(
      [
        base,
        { ...base, customerId: 2, hasFutureReservation: true },
        { ...base, customerId: 3, allowContact: false },
        { ...base, customerId: 4, lastVisitDate: "2026-09-01" }, // 19日
        { ...base, customerId: 5, cycleDays: null }, // 既定60日 → まだ
        { ...base, customerId: 6, lastVisitDate: "2025-01-01" }, // 古すぎ
      ],
      today,
      60,
    );
    expect(res.map((r) => r.customerId)).toEqual([1]);
    expect(res[0].daysSince).toBe(50);
  });
  it("誕生月判定", () => {
    expect(isBirthdayMonth("1990-09-14", "2026-09-01")).toBe(true);
    expect(isBirthdayMonth("1990-10-14", "2026-09-01")).toBe(false);
    expect(isBirthdayMonth(null, "2026-09-01")).toBe(false);
  });
});

describe("csv", () => {
  it("BOM付き・エスケープ", () => {
    const csv = toSalesCsv([
      { date: "2026-10-01", saleId: 1, customer: '山田 "花子"', paymentMethod: "cash", items: [{ kind: "service", name: "カット,シャンプー", amount: 5500 }] },
    ]);
    expect(csv.startsWith("﻿日付,")).toBe(true);
    expect(csv).toContain('2026-10-01,1,"山田 ""花子""",施術,"カット,シャンプー",5500,現金');
  });
});
