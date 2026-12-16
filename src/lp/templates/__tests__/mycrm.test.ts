import { describe, expect, it } from "vitest";
import { buildPageKindDoc, buildTemplateDoc, getPageKind, LP_TEMPLATES, mycrmHint, withMycrm } from "..";

const menu = { id: 1, name: "カット", category: "cut", price: 4000, durationMin: 60, description: null };
const promo = { id: 1, name: "春", setPrice: 9000, regularPrice: 12000, menuText: "カット", startDate: null, endDate: null };
const types = (d: { sections: { type: string }[] }) => d.sections.map((s) => s.type);

describe("mycrmHint", () => {
  it("つながっていない・0 件なら null(今まで通り)", () => {
    expect(mycrmHint({ menus: [menu], promotions: [promo] })).toBeNull();
    expect(mycrmHint({ managedBy: "mycrm", menus: [], promotions: [] })).toBeNull();
  });
  it("メニューかプロモーションがあれば、あるものだけ", () => {
    expect(mycrmHint({ managedBy: "mycrm", menus: [menu], promotions: [] })).toEqual({ menus: true, promotions: false });
    expect(mycrmHint({ managedBy: "mycrm", menus: [], promotions: [promo] })).toEqual({ menus: false, promotions: true });
  });
});

describe("withMycrm", () => {
  it("ヒントが無ければ見本をそのまま返す", () => {
    expect(withMycrm(LP_TEMPLATES[0], null)).toBe(LP_TEMPLATES[0]);
  });
  it("全見本: 料金を「メニュー・料金」に置き換え(見本の ¥◯ は残らない)、プロモーションがあれば「キャンペーン」も入る", () => {
    for (const t of LP_TEMPLATES) {
      const hadPrice = t.sections.some((s) => s.type === "price");
      const doc = buildTemplateDoc(withMycrm(t, { menus: true, promotions: true }));
      expect(types(doc).includes("price")).toBe(false);
      if (hadPrice) {
        expect(types(doc).filter((x) => x === "menu")).toHaveLength(1);
        expect(types(doc).filter((x) => x === "campaign")).toHaveLength(1);
        expect(types(doc).indexOf("campaign")).toBe(types(doc).indexOf("menu") + 1);
      }
    }
  });
  it("プロモーションが 0 件なら「キャンペーン」は入れない。メニューが 0 件なら見本の料金のまま(プロモーションだけ足す)", () => {
    expect(types(buildTemplateDoc(withMycrm(LP_TEMPLATES[0], { menus: true, promotions: false })))).not.toContain("campaign");
    const only = types(buildTemplateDoc(withMycrm(LP_TEMPLATES[0], { menus: false, promotions: true })));
    expect(only).toContain("price");
    expect(only).toContain("campaign");
    expect(only).not.toContain("menu");
  });
  it("元の見本は書き換えない", () => {
    const before = JSON.stringify(LP_TEMPLATES[0]);
    withMycrm(LP_TEMPLATES[0], { menus: true, promotions: true });
    expect(JSON.stringify(LP_TEMPLATES[0])).toBe(before);
  });
  it("「メニュー・料金」の種類も、見本の料金の代わりに入る", () => {
    const kind = getPageKind("menu")!;
    const doc = buildPageKindDoc(withMycrm(kind, { menus: true, promotions: true }), null);
    expect(types(doc)).toContain("menu");
    expect(types(doc)).not.toContain("price");
    expect(JSON.stringify(doc)).not.toContain("メニュー名");
  });
});
