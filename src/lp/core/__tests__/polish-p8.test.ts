// P8 の前の修正(design/polish-spec-before-p8.md)の純関数のテスト
import { describe, expect, it } from "vitest";
import { groupByKind } from "../industry";

const x = (kind: string, i: number) => ({ item: { kind }, i });

describe("F14: clients の「その他」", () => {
  const items = [x("法人", 0), x("その他", 1), x("", 2), x("法人", 3), x("", 4)];
  it("従来(引数なし): 種別なしは見出しの無い最後の組(従来のまま)", () => {
    const g = groupByKind(items);
    expect(g.map((e) => e.kind)).toEqual(["法人", "その他", ""]);
    expect(g.reduce((n, e) => n + e.items.length, 0)).toBe(5);
  });
  it("新方式: 種別なしを「その他」の組の末尾に入れる(組の順・全項目の数は同じ)", () => {
    const g = groupByKind(items, "その他");
    expect(g.map((e) => e.kind)).toEqual(["法人", "その他"]);
    expect(g[1].items.map((e) => e.i)).toEqual([1, 2, 4]);
    expect(g.reduce((n, e) => n + e.items.length, 0)).toBe(5);
  });
  it("「その他」の位置は入力した位置のまま", () => {
    expect(groupByKind([x("その他", 0), x("法人", 1), x("", 2)], "その他").map((e) => e.kind)).toEqual(["その他", "法人"]);
  });
  it("前後の空白を除いた「その他」と一致する(空白つきの入力も同じ組)", () => {
    const g = groupByKind([x(" その他 ", 0), x("", 1)], "その他");
    expect(g).toHaveLength(1);
    expect(g[0].items.map((e) => e.i)).toEqual([0, 1]);
  });
  it("「その他」の組が無いとき・種別なしだけ・種別ありだけは、今と同じ", () => {
    expect(groupByKind([x("法人", 0), x("", 1)], "その他").map((e) => e.kind)).toEqual(["法人", ""]);
    expect(groupByKind([x("", 0), x("", 1)], "その他").map((e) => e.kind)).toEqual([""]);
    expect(groupByKind([x("法人", 0), x("その他", 1)], "その他")).toEqual(groupByKind([x("法人", 0), x("その他", 1)]));
  });
});
