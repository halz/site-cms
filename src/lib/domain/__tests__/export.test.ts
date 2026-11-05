import { describe, expect, it } from "vitest";
import { toCashCsv, toDailyCsv, toSalesCsv } from "../csv";
import { exportRange } from "../export-range";
import { summarizeDay } from "../report";

describe("書き出し", () => {
  it("期間の指定", () => {
    expect(exportRange(new URLSearchParams("month=2026-02"))).toEqual({ from: "2026-02-01", to: "2026-02-28", label: "2026-02" });
    expect(exportRange(new URLSearchParams("from=2026-10-01&to=2026-10-15"))).toEqual({ from: "2026-10-01", to: "2026-10-15", label: "2026-10-01_2026-10-15" });
    expect(exportRange(new URLSearchParams("from=2026-10-03&to=2026-10-03"))).toMatchObject({ label: "2026-10-03" });
    expect(exportRange(new URLSearchParams("from=2026-10-15&to=2026-10-01"))).toHaveProperty("error");
    expect(exportRange(new URLSearchParams("from=2025-01-01&to=2026-10-01"))).toHaveProperty("error");
    expect(exportRange(new URLSearchParams("from=2026-02-30&to=2026-03-01"))).toHaveProperty("error");
    expect(exportRange(new URLSearchParams(""))).toHaveProperty("error");
  });

  it("会計明細に伝票合計が入る", () => {
    const csv = toSalesCsv([
      { date: "2026-10-01", saleId: 7, customer: "山田", paymentMethod: "card", items: [{ kind: "service", name: "カット", amount: 5000 }, { kind: "discount", name: "学割（10%）", amount: -500 }] },
    ]);
    const lines = csv.slice(1).trim().split("\r\n");
    expect(lines[0]).toBe("日付,伝票番号,顧客,区分,品目,金額,支払方法,伝票合計");
    expect(lines[2]).toBe("2026-10-01,7,山田,割引,学割（10%）,-500,カード,4500");
  });

  it("日報は 1 日 1 行", () => {
    const summary = summarizeDay(
      [{ customerId: 1, paymentMethod: "cash", total: 4500, items: [{ kind: "service", amount: 5000 }, { kind: "discount", amount: -500 }] }],
      [],
      new Set([1]),
      [{ kind: "expense", amount: 300, paymentMethod: "cash" }],
    );
    const csv = toDailyCsv([{ date: "2026-10-01", summary, closedAt: "2026-10-01T12:00:00Z" }]);
    const [head, row] = csv.slice(1).trim().split("\r\n");
    const cols = head.split(",");
    const vals = row.split(",");
    const get = (k: string) => vals[cols.indexOf(k)];
    expect(get("売上合計")).toBe("4500");
    expect(get("割引")).toBe(String(summary.discountTotal));
    expect(get("現金")).toBe("4500");
    expect(get("支出")).toBe("300");
    expect(get("差し引き")).toBe("4200");
    expect(get("現金の差し引き")).toBe("4200");
    expect(get("新規")).toBe("1");
    expect(get("締め")).toBe("締め済み");
  });

  it("収入・支出は支出をマイナスで出す", () => {
    const csv = toCashCsv([
      { date: "2026-10-01", kind: "income", category: "雑収入", amount: 1000, paymentMethod: "cash", note: null },
      { date: "2026-10-01", kind: "expense", category: "消耗品", amount: 800, paymentMethod: "cash", note: "シャンプー, 詰め替え" },
    ]);
    expect(csv).toContain("2026-10-01,収入,雑収入,1000,現金,");
    expect(csv).toContain('2026-10-01,支出,消耗品,-800,現金,"シャンプー, 詰め替え"');
  });
});
