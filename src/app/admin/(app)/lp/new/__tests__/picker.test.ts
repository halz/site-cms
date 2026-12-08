// 見本を選ぶ画面: 見本が 2 / 4 / 12 件でも崩れない(件数・見出し・チップ・基本の形の入口)。
// 12 件は、見本の複製(テスト用のデータ。製品には入れない)で確かめる
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_DATA } from "@/lp/core/__tests__/fixtures";
import { LP_TEMPLATE_INDUSTRIES, LP_TEMPLATES, type LpTemplate } from "@/lp/templates";
import { TemplatePicker } from "../template-picker";

// 作成の処理(Server Action)は、この検査では呼ばない。サーバー専用の読み込みを空にして、画面だけを描く
vi.mock("server-only", () => ({}));
vi.mock("../../actions", () => ({ createLp: async () => null }));

const ctx = { pageCount: 0, slugs: [], homeTitle: null, canPublish: true, businessKindEmpty: true, urlOpts: { lpHosts: [], origin: "https://admin.example.com" } };
const render = (templates: readonly LpTemplate[], extra: Partial<Parameters<typeof TemplatePicker>[0]> = {}) =>
  renderToStaticMarkup(createElement(TemplatePicker, { templates, data: EMPTY_DATA, initialIndustry: "all", initialTemplate: null, priorityIndustry: null, notice: false, ctx, ...extra }));
const cards = (html: string) => (html.match(/name="template"/g) ?? []).length;

/** 12 件のテスト用データ: 3 つの業種 × 4(業種は見本の型の外なので、型を緩めて作る) */
const twelve = (): LpTemplate[] =>
  (["salon", "restaurant", "sign"] as const).flatMap((industry) => LP_TEMPLATES.map((t, i) => ({ ...t, id: `${industry}-${i}`, industry }) as unknown as LpTemplate));

describe("見本を選ぶ画面", () => {
  it("4 件: 業種のチップ(すべて 4・サロン 2・飲食 2)と、業種ごとの見出し・基本の形の入口・「これで作る」", () => {
    const html = render(LP_TEMPLATES);
    expect(cards(html)).toBe(4);
    expect(html).toContain('role="radiogroup"');
    expect(html).toMatch(/すべて<span[^>]*>4<\/span>/);
    expect(html).toMatch(/サロン<span[^>]*>2<\/span>/);
    expect(html).toMatch(/飲食<span[^>]*>2<\/span>/);
    expect((html.match(/<h3/g) ?? []).length).toBe(2);
    expect(html).toContain("見本を使わず、基本の形から始める");
    expect(html).toContain("見本を選んでください");
    expect(html).toContain("disabled");
    expect(html).toContain("お店に近いものを選んでください");
    expect(html).not.toContain("その見本は使えなくなりました");
  });

  it("2 件(1 つの業種だけ): チップも見出しも出さない。基本の形の入口はある", () => {
    const html = render(LP_TEMPLATES.filter((t) => t.industry === "salon"));
    expect(cards(html)).toBe(2);
    expect(html).not.toContain('role="radiogroup"');
    expect(html).not.toContain("<h3");
    expect(html).toContain("見本を使わず、基本の形から始める");
  });

  it("1 件でも崩れない(列の幅のまま左寄せ)", () => {
    const html = render([LP_TEMPLATES[0]]);
    expect(cards(html)).toBe(1);
    expect(html).toContain("見本を使わず");
  });

  it("12 件(3 業種 × 4): チップ 4 つ(すべて 12)・見出し 3 つ・カード 12 枚。業種で絞ると 4 枚", () => {
    const t = twelve();
    const html = render(t, { industries: [...LP_TEMPLATE_INDUSTRIES, { id: "sign", label: "看板屋" }] });
    expect(cards(html)).toBe(12);
    expect(html).toMatch(/すべて<span[^>]*>12<\/span>/);
    expect((html.match(/<h3/g) ?? []).length).toBe(3);
    expect(html).toContain("見本を使わず、基本の形から始める");
    expect(html).toMatch(/看板屋<span[^>]*>4<\/span>/);
    const only = render(t, { initialIndustry: "salon", industries: [...LP_TEMPLATE_INDUSTRIES, { id: "sign", label: "看板屋" }] });
    expect(cards(only)).toBe(4);
    expect(only).not.toContain("<h3");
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
    expect(cards(render(LP_TEMPLATES, { initialIndustry: "salon" }))).toBe(2);
  });
});
