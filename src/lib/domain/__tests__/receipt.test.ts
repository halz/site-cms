import { describe, expect, it } from "vitest";
import { includedTax, isInvoiceNumber, needsRevenueStamp, receiptLines, receiptText } from "../receipt";

const sale = {
  saleId: 5,
  date: "2026-11-06",
  at: "2026-11-06T03:00:00Z",
  customerName: "佐藤 美咲",
  staffName: null,
  paymentMethod: "card",
  total: 10500,
  items: [
    { kind: "discount" as const, name: "セット割: カット＋カラー セット", amount: -2700 },
    { kind: "product" as const, name: "シャンプー", amount: 0 },
    { kind: "service" as const, name: "カット", amount: 5500 },
    { kind: "service" as const, name: "カラー", amount: 7700 },
  ],
};

describe("レシート", () => {
  it("内消費税(10%)は切り捨て", () => {
    expect(includedTax(11000)).toBe(1000);
    expect(includedTax(10500)).toBe(954);
    expect(includedTax(0)).toBe(0);
    expect(includedTax(-100)).toBe(0);
  });
  it("明細は 施術 → 物販 → 割引 の順。小計と割引", () => {
    const l = receiptLines(sale.items);
    expect(l.items.map((i) => i.kind)).toEqual(["service", "service", "product", "discount"]);
    expect(l.subtotal).toBe(13200);
    expect(l.discount).toBe(-2700);
  });
  it("収入印紙は 5 万円以上でカード以外", () => {
    expect(needsRevenueStamp(50000, "cash")).toBe(true);
    expect(needsRevenueStamp(49999, "cash")).toBe(false);
    expect(needsRevenueStamp(80000, "card")).toBe(false);
  });
  it("登録番号の形式", () => {
    expect(isInvoiceNumber("T1234567890123")).toBe(true);
    expect(isInvoiceNumber("1234567890123")).toBe(false);
    expect(isInvoiceNumber("T123")).toBe(false);
  });
  it("LINE の文面", () => {
    const t = receiptText(sale, { shopName: "Rota Hair", receiptFooter: "またのご来店をお待ちしております。" });
    expect(t).toContain("Rota Hair です。佐藤 美咲 様、本日はご来店ありがとうございました。");
    expect(t).toContain("【ご利用明細】11/6(金) 伝票 #5");
    expect(t.indexOf("カット ¥5,500")).toBeLessThan(t.indexOf("セット割"));
    expect(t).toContain("合計 ¥10,500（カード）");
    expect(t).toContain("（10%対象 内消費税 ¥954）");
    expect(t.trim().endsWith("またのご来店をお待ちしております。")).toBe(true);
    expect(receiptText({ ...sale, customerName: null }, { shopName: "X", receiptFooter: "" })).not.toContain("様、");
  });
});
