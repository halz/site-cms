import { describe, expect, it } from "vitest";
import { groupInReceivedOrder } from "../group";
import { groupMenus } from "../view";

const m = (id: number, category: string) => ({ id, name: `m${id}`, category, price: 1000, durationMin: 30, description: null });
// MyCRM から届く順(トリートメント → カット → カラー。あとから足したカットは、カットの中の最後)
const received = [m(7, "treatment"), m(2, "cut"), m(1, "cut"), m(9, "cut"), m(4, "color")];

describe("MyCRM とつないでいるときのメニューの並び(届いた順)", () => {
  it("カテゴリは最初に出てきた順、カテゴリの中は届いた順", () => {
    const g = groupInReceivedOrder(received);
    expect(g.map((x) => x.category)).toEqual(["treatment", "cut", "color"]);
    expect(g[1].items.map((x) => x.id)).toEqual([2, 1, 9]);
  });

  it("公開ページ(groupMenus): 届いた順のまま。名前は既知のものは日本語、知らないカテゴリ名はそのまま出す(落ちない)", () => {
    const g = groupMenus([...received, m(20, "nail")], [], true);
    expect(g.map((x) => x.category)).toEqual(["treatment", "cut", "color", "nail"]);
    expect(g.map((x) => x.label)).toEqual(["トリートメント・スパ", "カット", "カラー", "nail"]);
  });

  it("隠したメニューは出ない。全部隠したカテゴリも出ない", () => {
    const g = groupMenus(received, [7], true);
    expect(g.map((x) => x.category)).toEqual(["cut", "color"]);
  });

  it("つないでいないとき(今までどおり): 固定の順(カット → カラー → … → その他)に直す", () => {
    const g = groupMenus([...received, m(20, "nail")], [], false);
    expect(g.map((x) => x.category)).toEqual(["cut", "color", "treatment", "nail"]);
  });
});
