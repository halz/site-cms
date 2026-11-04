import { describe, expect, it } from "vitest";
import { DEFAULT_MENU_FILTER, filterMenus, groupByCategory, isNarrowed, moveInCategory, type MenuRow, sortMenus } from "../menu-list";

const m = (id: number, category: string, sortOrder: number, over: Partial<MenuRow> = {}): MenuRow => ({
  id,
  name: `メニュー${id}`,
  category,
  price: 1000 * id,
  durationMin: 10 * id,
  bookable: true,
  active: true,
  description: null,
  sortOrder,
  ...over,
});

// 表示順: cut1, color2, cut3, perm4, color5
const all = [m(1, "cut", 0), m(2, "color", 1), m(3, "cut", 2), m(4, "perm", 3), m(5, "color", 4)];

describe("filterMenus", () => {
  it("既定では停止中を隠す", () => {
    const list = [...all, m(6, "cut", 5, { active: false })];
    expect(filterMenus(list, DEFAULT_MENU_FILTER).map((x) => x.id)).toEqual([1, 2, 3, 4, 5]);
    expect(filterMenus(list, { ...DEFAULT_MENU_FILTER, showInactive: true })).toHaveLength(6);
  });
  it("カテゴリ・Web 予約・検索で絞り込む", () => {
    const list = [m(1, "cut", 0, { name: "カット" }), m(2, "color", 1, { name: "カラー", bookable: false }), m(3, "cut", 2, { name: "前髪カット", description: "眉上" })];
    expect(filterMenus(list, { ...DEFAULT_MENU_FILTER, cats: ["color"] }).map((x) => x.id)).toEqual([2]);
    expect(filterMenus(list, { ...DEFAULT_MENU_FILTER, web: "off" }).map((x) => x.id)).toEqual([2]);
    expect(filterMenus(list, { ...DEFAULT_MENU_FILTER, q: "眉" }).map((x) => x.id)).toEqual([3]);
    expect(filterMenus(list, { ...DEFAULT_MENU_FILTER, q: "ｶｯﾄ" }).map((x) => x.id)).toEqual([1, 3]);
  });
  it("停止中の表示だけなら絞り込み中とは扱わない", () => {
    expect(isNarrowed({ ...DEFAULT_MENU_FILTER, showInactive: true })).toBe(false);
    expect(isNarrowed({ ...DEFAULT_MENU_FILTER, cats: ["cut"] })).toBe(true);
  });
});

describe("sortMenus / groupByCategory", () => {
  it("料金・所要・表示順で並べる", () => {
    expect(sortMenus(all, "price_desc").map((x) => x.id)).toEqual([5, 4, 3, 2, 1]);
    expect(sortMenus(all, "dur_asc").map((x) => x.id)).toEqual([1, 2, 3, 4, 5]);
    expect(sortMenus([...all].reverse(), "manual").map((x) => x.id)).toEqual([1, 2, 3, 4, 5]);
  });
  it("カテゴリの見出し順は固定で、中は与えた順", () => {
    expect(groupByCategory(all).map((g) => [g.category, g.items.map((x) => x.id)])).toEqual([
      ["cut", [1, 3]],
      ["color", [2, 5]],
      ["perm", [4]],
    ]);
  });
});

describe("moveInCategory", () => {
  it("同じカテゴリの中だけで入れ替え、他のカテゴリの位置は変えない", () => {
    expect(moveInCategory(all, 3, 0)).toEqual([3, 2, 1, 4, 5]);
    expect(moveInCategory(all, 2, 1)).toEqual([1, 5, 3, 4, 2]);
  });
  it("範囲外は端に寄せ、動かないときは null", () => {
    expect(moveInCategory(all, 1, 99)).toEqual([3, 2, 1, 4, 5]);
    expect(moveInCategory(all, 1, 0)).toBeNull();
    expect(moveInCategory(all, 4, 1)).toBeNull();
    expect(moveInCategory(all, 999, 0)).toBeNull();
  });
});
