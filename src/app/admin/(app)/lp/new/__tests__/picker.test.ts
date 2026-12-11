// 見本を選ぶ画面: 見本が 1 / 4 / 12 件でも崩れない(件数・見出し・チップ・基本の形の入口)。
// 製品の見本は 12 件(サロン・看板屋・飲食 × 4)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_DATA } from "@/lp/core/__tests__/fixtures";
import { LP_TEMPLATES, type LpTemplate } from "@/lp/templates";
import { TemplatePicker } from "../template-picker";

// 作成の処理(Server Action)は、この検査では呼ばない。サーバー専用の読み込みを空にして、画面だけを描く
vi.mock("server-only", () => ({}));
vi.mock("../../actions", () => ({ createLp: async () => null }));

const ctx = { pageCount: 0, slugs: [], homeTitle: null, canPublish: true, businessKindEmpty: true, urlOpts: { lpHosts: [], origin: "https://admin.example.com" } };
const render = (templates: readonly LpTemplate[], extra: Partial<Parameters<typeof TemplatePicker>[0]> = {}) =>
  renderToStaticMarkup(createElement(TemplatePicker, { templates, data: EMPTY_DATA, initialIndustry: "all", initialTemplate: null, priorityIndustry: null, notice: false, ctx, ...extra }));
const cards = (html: string) => (html.match(/name="template"/g) ?? []).length;

describe("見本を選ぶ画面", () => {
  it("12 件(製品の見本): 業種のチップ(すべて 12・サロン 4・看板屋 4・飲食 4)と、業種ごとの見出し 3 つ・基本の形の入口・「これで作る」", () => {
    const html = render(LP_TEMPLATES);
    expect(cards(html)).toBe(12);
    expect(html).toContain('role="radiogroup"');
    expect(html).toMatch(/すべて<span[^>]*>12<\/span>/);
    expect(html).toMatch(/サロン<span[^>]*>4<\/span>/);
    expect(html).toMatch(/看板屋<span[^>]*>4<\/span>/);
    expect(html).toMatch(/飲食<span[^>]*>4<\/span>/);
    expect((html.match(/<h3/g) ?? []).length).toBe(3);
    expect(html).toContain("見本を使わず、基本の形から始める");
    expect(html).toContain("見本を選んでください");
    expect(html).toContain("disabled");
    expect(html).toContain("お店に近いものを選んでください");
    expect(html).not.toContain("その見本は使えなくなりました");
  });

  it("4 件(1 つの業種だけ): チップも見出しも出さない。基本の形の入口はある", () => {
    const html = render(LP_TEMPLATES.filter((t) => t.industry === "salon"));
    expect(cards(html)).toBe(4);
    expect(html).not.toContain('role="radiogroup"');
    expect(html).not.toContain("<h3");
    expect(html).toContain("見本を使わず、基本の形から始める");
  });

  it("1 件でも崩れない(列の幅のまま左寄せ)", () => {
    const html = render([LP_TEMPLATES[0]]);
    expect(cards(html)).toBe(1);
    expect(html).toContain("見本を使わず");
  });

  it("業種で絞ると 4 枚(見出しは出さない)。看板屋でも同じ", () => {
    for (const industry of ["salon", "sign", "restaurant"]) {
      const only = render(LP_TEMPLATES, { initialIndustry: industry });
      expect(cards(only), industry).toBe(4);
      expect(only).not.toContain("<h3");
    }
  });

  it("カードの外枠は label(ラジオ)。「大きく見る」は label の外側のボタン", () => {
    const html = render(LP_TEMPLATES);
    const label = html.match(/<label class="group[^>]*>[\s\S]*?<\/label>/)?.[0] ?? "";
    expect(label).toContain('type="radio"');
    expect(label).not.toContain("<button");
    expect(html).toContain("を大きく見る");
  });

  it("選んでいる見本が URL から来たときは、バーに名前が出て「これで作る」が押せる", () => {
    const html = render(LP_TEMPLATES, { initialTemplate: "salon-pop" });
    expect(html).toMatch(/checked=""[^>]*value="salon-pop"|value="salon-pop"[^>]*checked=""/);
    expect(html).not.toContain("見本を選んでください");
  });

  it("見本が無くなっていたときは、注意の帯を出す", () => {
    expect(render(LP_TEMPLATES, { notice: true })).toContain("その見本は使えなくなりました。ほかのものを選んでください");
  });

  it("業種の初期値がサロンなら、サロンだけを出す", () => {
    expect(cards(render(LP_TEMPLATES, { initialIndustry: "salon" }))).toBe(4);
  });
});
