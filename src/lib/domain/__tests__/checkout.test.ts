import { describe, expect, it } from "vitest";
import { resolveDiscounts } from "../checkout";

const svc = (amount: number, menuId: number | null = 1) => ({ kind: "service" as const, name: "カット", amount, menuId });
const prod = (amount: number) => ({ kind: "product" as const, name: "シャンプー", amount });

describe("resolveDiscounts", () => {
  it("円の割引はマイナスの別行になる", () => {
    const r = resolveDiscounts([svc(5500), { kind: "discount", name: "学割", amount: 500, mode: "yen" }]);
    expect(r.error).toBeUndefined();
    expect(r.items.at(-1)).toEqual({ kind: "discount", name: "学割", amount: -500, menuId: null, discountExempt: false });
    expect(r.discount).toBe(500);
  });
  it("% の割引は 施術+物販−セット割 に対して計算し、1 円未満は切り捨て、名前に % を付ける", () => {
    const r = resolveDiscounts([svc(5500), prod(1999), { kind: "discount", name: "学割", amount: 0, mode: "percent", rate: 10 }], 1000);
    // (5500 + 1999 − 1000) × 10% = 649.9 → 649
    expect(r.items.at(-1)).toEqual({ kind: "discount", name: "学割（10%）", amount: -649, menuId: null, discountExempt: false });
  });
  it("名前が空なら「割引」、すでに % があれば付け足さない", () => {
    expect(resolveDiscounts([svc(1000), { kind: "discount", name: "", amount: 0, mode: "percent", rate: 5 }]).items.at(-1)?.name).toBe("割引（5%）");
    expect(resolveDiscounts([svc(1000), { kind: "discount", name: "誕生月 20%", amount: 0, mode: "percent", rate: 20 }]).items.at(-1)?.name).toBe("誕生月 20%");
  });
  it("施術・物販はプラス、物販に menuId は付けない", () => {
    const r = resolveDiscounts([svc(-3000), { kind: "product", name: "x", amount: 800, menuId: 9 }]);
    expect(r.items).toEqual([
      { kind: "service", name: "カット", amount: 3000, menuId: 1, discountExempt: false },
      { kind: "product", name: "x", amount: 800, menuId: null, discountExempt: false },
    ]);
  });
  it("0 円の割引行は保存しない", () => {
    expect(resolveDiscounts([svc(1000), { kind: "discount", name: "x", amount: 0, mode: "yen" }]).items).toHaveLength(1);
  });
  it("割引が合計を超える・% が範囲外はエラー", () => {
    expect(resolveDiscounts([svc(1000), { kind: "discount", name: "x", amount: 1500, mode: "yen" }]).error).toBe("割引が合計を超えています");
    expect(resolveDiscounts([svc(1000), { kind: "discount", name: "x", amount: 0, mode: "percent", rate: 120 }]).error).toBeDefined();
    expect(resolveDiscounts([svc(1000), { kind: "discount", name: "x", amount: 0, mode: "percent", rate: 0 }]).error).toBeDefined();
  });
  it("割引対象外の品目は % の対象金額に含めず、割引の合計もそれを超えられない", () => {
    const items = [svc(5000), { ...prod(3000), exempt: true }];
    const pct = resolveDiscounts([...items, { kind: "discount", name: "学割", amount: 0, mode: "percent", rate: 10 }]);
    expect(pct.base).toBe(5000);
    expect(pct.subtotal).toBe(8000);
    expect(pct.items.at(-1)?.amount).toBe(-500);
    expect(pct.items[1].discountExempt).toBe(true);
    expect(resolveDiscounts([...items, { kind: "discount", name: "x", amount: 5000, mode: "yen" }]).error).toBeUndefined();
    expect(resolveDiscounts([...items, { kind: "discount", name: "x", amount: 6000, mode: "yen" }]).error).toBe("割引が割引対象の金額（割引対象外を除く）を超えています");
    // すべて対象外なら割引できない
    expect(resolveDiscounts([{ ...svc(5000), exempt: true }, { kind: "discount", name: "x", amount: 100, mode: "yen" }]).error).toBeDefined();
  });
});
