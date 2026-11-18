import { describe, expect, it } from "vitest";
import { slipMissing, toSlipDraft, type SlipOcrResult } from "../slip-draft";

const sups = [{ id: 1, name: "ABC美容商事" }];
const items = [{ id: 10, name: "アディクシー 8 サファイア", barcode: "4900000000001" }];
const base: SlipOcrResult = { supplierName: "ABC美容商事", purchaseDate: "2026-11-10", slipNo: "A-1", total: 3300, lines: [] };

describe("toSlipDraft", () => {
  it("読めた値はそのまま、品目は JAN と品名で照合", () => {
    const d = toSlipDraft({ ...base, lines: [{ name: "アディクシー 8 サファイア", janCode: "4900000000001", quantity: 3, unitCost: 1100, amount: 3300 }] }, sups, items);
    expect(d.supplierId).toBe(1);
    expect(d.lines).toEqual([{ itemId: 10, name: "アディクシー 8 サファイア", quantity: 3, unitCost: 1100 }]);
    expect(d.missingCount).toBe(0);
  });
  it("読めなかった単価・数量は 0 や 1 で埋めずに null", () => {
    const d = toSlipDraft({ ...base, lines: [{ name: "シャンプー", janCode: null, quantity: null, unitCost: null, amount: 2000 }] }, sups, items);
    expect(d.lines[0]).toEqual({ itemId: null, name: "シャンプー", quantity: null, unitCost: null });
    expect(d.missingCount).toBe(2);
  });
  it("単価が無ければ、金額と数量が両方読めたときだけ計算", () => {
    const d = toSlipDraft({ ...base, lines: [{ name: "x", janCode: null, quantity: 4, unitCost: null, amount: 2001 }] }, sups, items);
    expect(d.lines[0].unitCost).toBe(500);
  });
  it("品名なし・購入日なし・仕入先不明を数える", () => {
    const d = toSlipDraft({ ...base, supplierName: "知らない店", purchaseDate: "令和8年", lines: [{ name: "  ", janCode: null, quantity: 1, unitCost: 100, amount: 100 }] }, sups, items);
    expect(d.purchaseDate).toBeNull();
    expect(d.supplierId).toBeNull();
    expect(d.lines[0].name).toBeNull();
    expect(d.missingCount).toBe(3);
  });
});

describe("slipMissing", () => {
  it("空の必須欄がある行と購入日", () => {
    const r = slipMissing({
      purchaseDate: "",
      lines: [
        { name: "a", itemId: null, quantity: "1", unitCost: "0" },
        { name: "b", itemId: null, quantity: "1", unitCost: "" },
        { name: "", itemId: null, quantity: "", unitCost: "" },
        { name: "", itemId: 3, quantity: "", unitCost: "100" },
      ],
    });
    expect(r).toEqual({ date: true, rows: [2, 4] });
  });
});
