// Web フォントを読むページだけ、時刻・電話・日付の数字(lp-time)と「STEP」「POINT」(lp-step)の印を足す。
// 端末の書体のページ(スタイルがあり、書体がゴシック体・明朝体)と従来方式の公開 HTML は、これまでと 1 バイトも変えない(main との比較: 272 ファイルのダンプも差 0)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_THEME, DEFAULT_LP_HEADER, type LpDoc, type LpSection } from "@/lp/core/doc";
import { ALL_CASES, FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";

const sections = (): LpSection[] => ALL_CASES.map(({ type, variant }, i) => richSection(type, variant, `c${i}`));
const doc = (theme: Partial<LpDoc["theme"]>): LpDoc => ({ v: 1, meta: { title: "", description: "" }, theme: { ...DEFAULT_LP_THEME, ...theme }, fixedCta: { mode: "none", items: [] }, header: { ...DEFAULT_LP_HEADER, enabled: false }, sections: sections() });
const render = (d: LpDoc) => renderToStaticMarkup(createElement(LpView, { doc: d, data: FULL_DATA }));
const STYLED = { style: "natural", color: { kind: "style" } } as const;

describe("lp-time・lp-step は、Web フォントを読むページだけ", () => {
  it("書体が「スタイルの書体」: 時刻・電話・日付の数字に lp-time、STEP・POINT に lp-step が付く", () => {
    const html = render(doc({ ...STYLED, font: "style" }));
    expect(html).toContain("lp-time");
    expect(html).toContain('class="lp-step">STEP</span>');
    expect(html).toContain('class="lp-step">POINT</span>');
    expect(html).toContain("data-lp-webfont");
  });

  for (const font of ["sans", "serif"] as const) {
    it(`書体が「${font}」(スタイルあり): lp-time・lp-step は出ない。数字は、これまでどおり lp-latin`, () => {
      const html = render(doc({ ...STYLED, font }));
      expect(html).not.toContain("lp-time");
      expect(html).not.toContain("lp-step");
      expect(html).not.toContain("data-lp-webfont");
      expect(html).toContain("lp-latin");
    });
  }

  it("従来方式(スタイルなし): lp-time・lp-step・data-lp-k は出ない", () => {
    const html = render(doc({}));
    expect(html).not.toMatch(/lp-time|lp-step|data-lp-k=/);
  });

  it("書体が違うだけの 2 つのページは、ルートの属性・<link> を除いて、同じ HTML(lp-time は lp-latin、lp-step は付かないだけ)", () => {
    const web = render(doc({ ...STYLED, font: "style" }));
    const dev = render(doc({ ...STYLED, font: "sans" }));
    // 読み込む Web フォントの印と、書体の変数(ルートの style 属性)を外す。lp-time = lp-latin の代わり、lp-step は印だけ
    const norm = (h: string) =>
      h
        .replace(/<link[^>]*>/g, "")
        .replace(/ data-lp-webfont=""/g, "")
        .replace(/ style="[^"]*"/, "") // 最初の style 属性 = ルートの CSS 変数
        .replace(/<span class="lp-step">STEP<\/span>/g, "<span>STEP</span>")
        .replace(/<span class="lp-step">POINT<\/span> /g, "POINT ")
        .replace(/\blp-time\b/g, "lp-latin");
    expect(norm(web)).toBe(norm(dev));
  });
});
