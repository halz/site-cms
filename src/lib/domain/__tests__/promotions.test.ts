import { describe, expect, it } from "vitest";
import { applyPromotions, type PromoRule } from "../promotions";
import { peakConcurrency } from "../schedule";

// menuId: 1=カット 5500, 2=カラー 7700, 3=リタッチ 5500, 4=トリートメント 3300
const rule = (over: Partial<PromoRule>): PromoRule => ({
  id: 1,
  name: "カット+カラー",
  setPrice: 11000,
  slots: [[1], [2, 3]],
  startDate: null,
  endDate: null,
  active: true,
  ...over,
});

describe("applyPromotions", () => {
  const lines = [
    { key: 0, menuId: 1, amount: 5500 },
    { key: 1, menuId: 2, amount: 7700 },
    { key: 2, menuId: 4, amount: 3300 },
  ];

  it("スロットが揃えばセット価格との差額を割引", () => {
    const res = applyPromotions(lines, [rule({})], "2026-10-01");
    expect(res).toEqual([{ promotionId: 1, name: "カット+カラー", saving: 2200, lineKeys: [0, 1] }]);
  });

  it("mix & match: スロット内のどのメニューでも成立", () => {
    const res = applyPromotions([{ key: 0, menuId: 1, amount: 5500 }, { key: 1, menuId: 3, amount: 6600 }], [rule({})], "2026-10-01");
    expect(res.map((r) => r.saving)).toEqual([1100]);
  });

  it("得にならない(差額0以下)なら適用しない", () => {
    const res = applyPromotions([{ key: 0, menuId: 1, amount: 5500 }, { key: 1, menuId: 3, amount: 5500 }], [rule({})], "2026-10-01");
    expect(res).toEqual([]);
  });

  it("揃わない・期間外・停止中は適用しない", () => {
    expect(applyPromotions([lines[0]], [rule({})], "2026-10-01")).toEqual([]);
    expect(applyPromotions(lines, [rule({ endDate: "2026-09-30" })], "2026-10-01")).toEqual([]);
    expect(applyPromotions(lines, [rule({ startDate: "2026-10-02" })], "2026-10-01")).toEqual([]);
    expect(applyPromotions(lines, [rule({ active: false })], "2026-10-01")).toEqual([]);
    expect(applyPromotions(lines, [rule({})], "2026-10-01", [1])).toEqual([]);
  });

  it("複数のセットは割引の大きい順に、明細を重複させず適用", () => {
    const res = applyPromotions(
      lines,
      [
        rule({}), // 2200 引き
        rule({ id: 2, name: "3点セット", setPrice: 13500, slots: [[1], [2], [4]] }), // 3000 引き
        rule({ id: 3, name: "カット+トリートメント", setPrice: 7800, slots: [[1], [4]] }), // 1000 引き
      ],
      "2026-10-01",
    );
    expect(res.map((r) => [r.promotionId, r.saving])).toEqual([[2, 3000]]);
  });
});

describe("peakConcurrency", () => {
  const existing = [
    { id: 1, startMin: 600, endMin: 750 }, // 10:00-12:30
    { id: 2, startMin: 660, endMin: 720 }, // 11:00-12:00
  ];
  it("重なりなしは1、1件と重なれば2、2件同時なら3", () => {
    expect(peakConcurrency(existing, { startMin: 780, endMin: 840 })).toBe(1);
    expect(peakConcurrency(existing, { startMin: 720, endMin: 800 })).toBe(2);
    expect(peakConcurrency(existing, { startMin: 690, endMin: 700 })).toBe(3);
    expect(peakConcurrency(existing, { startMin: 540, endMin: 700 })).toBe(3);
  });
  it("2件と重なっても同時刻でなければ2", () => {
    const ex = [
      { id: 1, startMin: 600, endMin: 660 },
      { id: 2, startMin: 700, endMin: 760 },
    ];
    expect(peakConcurrency(ex, { startMin: 630, endMin: 730 })).toBe(2);
  });
  it("自分自身は除外", () => {
    expect(peakConcurrency(existing, { startMin: 600, endMin: 750 }, 1)).toBe(2);
  });
});
