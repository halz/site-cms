import { describe, expect, it } from "vitest";
import { filterRows, type HistoryRow, itemSummary, periodRange, summarizeRows } from "../sales-history";

const row = (p: Partial<HistoryRow>): HistoryRow => ({
  key: "s1",
  saleId: 1,
  voidLogId: null,
  reservationId: 1,
  date: "2026-11-05",
  at: "2026-11-05T03:00:00Z",
  customerId: 1,
  customer: "山田 花子",
  staff: null,
  paymentMethod: "cash",
  total: 5500,
  items: [{ kind: "service", name: "カット", amount: 5500 }],
  edits: 0,
  voided: false,
  ...p,
});

const rows = [
  row({}),
  row({ key: "s2", saleId: 12, customer: "佐藤 美咲", paymentMethod: "card", total: 9800, items: [{ kind: "service", name: "カラー", amount: 7700 }, { kind: "product", name: "シャンプー", amount: 3300 }, { kind: "discount", name: "学割", amount: -1200 }], edits: 1 }),
  row({ key: "v9", saleId: null, voidLogId: 9, customer: "鈴木", total: 4000, voided: true }),
];

describe("会計履歴", () => {
  it("期間のプリセット", () => {
    // 2026-11-05 は木曜
    expect(periodRange("today", "2026-11-05")).toEqual({ from: "2026-11-05", to: "2026-11-05" });
    expect(periodRange("yesterday", "2026-11-01")).toEqual({ from: "2026-10-31", to: "2026-10-31" });
    expect(periodRange("week", "2026-11-05")).toEqual({ from: "2026-11-02", to: "2026-11-05" });
    expect(periodRange("week", "2026-11-08")).toEqual({ from: "2026-11-02", to: "2026-11-08" }); // 日曜
    expect(periodRange("month", "2026-11-05")).toEqual({ from: "2026-11-01", to: "2026-11-05" });
    expect(periodRange("lastMonth", "2026-03-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("検索と絞り込み", () => {
    expect(filterRows(rows, { q: "さとう" }).length).toBe(0);
    expect(filterRows(rows, { q: "佐藤" }).map((r) => r.key)).toEqual(["s2"]);
    expect(filterRows(rows, { q: "#12" }).map((r) => r.key)).toEqual(["s2"]);
    expect(filterRows(rows, { q: "12" }).map((r) => r.key)).toEqual(["s2"]);
    expect(filterRows(rows, { q: "ｼｬﾝﾌﾟｰ" }).map((r) => r.key)).toEqual(["s2"]); // 半角カナも
    expect(filterRows(rows, { payment: ["card"] }).map((r) => r.key)).toEqual(["s2"]);
    expect(filterRows(rows, { product: true }).map((r) => r.key)).toEqual(["s2"]);
    expect(filterRows(rows, { discount: true }).map((r) => r.key)).toEqual(["s2"]);
    expect(filterRows(rows, { edited: true }).map((r) => r.key)).toEqual(["s2"]);
    expect(filterRows(rows, { voided: true }).map((r) => r.key)).toEqual(["v9"]);
    expect(filterRows(rows, {}).length).toBe(3);
  });

  it("集計は削除済みを除く", () => {
    const s = summarizeRows(rows);
    expect(s).toMatchObject({ count: 2, total: 15300, average: 7650, discount: 1200, productTotal: 3300, voidedCount: 1 });
    expect(s.byPayment).toEqual({ cash: 5500, card: 9800, qr: 0, other: 0 });
    expect(summarizeRows([]).average).toBe(0);
  });

  it("品目の要約", () => {
    expect(itemSummary(rows[1].items)).toBe("カラー、シャンプー");
    expect(itemSummary([...rows[1].items, { kind: "service", name: "トリートメント", amount: 2000 }], 2)).toBe("カラー、シャンプー ほか1");
    expect(itemSummary([{ kind: "discount", name: "割引", amount: -100 }])).toBe("—");
  });
});

describe("会計を削除したあとの状態", async () => {
  const { parseVoidNext } = await import("../sales-history");
  it("4 つの状態だけ受け付け、それ以外は施術中", () => {
    expect(parseVoidNext("cancelled")).toBe("cancelled");
    expect(parseVoidNext("no_show")).toBe("no_show");
    expect(parseVoidNext("checked_in")).toBe("checked_in");
    expect(parseVoidNext("done")).toBe("in_service");
    expect(parseVoidNext(null)).toBe("in_service");
    expect(parseVoidNext("booked")).toBe("in_service");
  });
});
