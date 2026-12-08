// 左寄せのスタイルで、中央に置いた細い枠を左にそろえるための印(P5c。design/style-review-p5.md 5.4)が、HTML に出ていること。
// 印の意味(narrow・full・col・measure・read・start・startx)は ui/section-kit.tsx の LpRole、見た目は lp-style.css。色帯の最後の予約(CTA)には付けない
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_THEME, type LpDoc, type LpSection } from "@/lp/core/doc";
import { FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";

const doc = (sections: LpSection[], theme: Partial<LpDoc["theme"]> = {}): LpDoc => ({
  v: 1,
  meta: { title: "", description: "" },
  theme: { ...DEFAULT_LP_THEME, ...theme },
  fixedCta: { mode: "none", items: [] },
  header: { enabled: false } as unknown as LpDoc["header"],
  sections,
});
const render = (type: LpSection["type"], variant: string, theme: Partial<LpDoc["theme"]> = { style: "bold", color: { kind: "style" }, font: "style" }) =>
  renderToStaticMarkup(createElement(LpView, { doc: doc([richSection(type, variant, "x")], theme), data: FULL_DATA }));
const marks = (html: string, role: string) => [...html.matchAll(/data-lp-k="([^"]*)"/g)].filter((m) => m[1].split(" ").includes(role)).length;

describe("左寄せにそろえる印(新方式)", () => {
  const cases: [LpSection["type"], string, string][] = [
    ["flow", "vertical", "col"],
    ["price", "list", "full"],
    ["price", "columns", "full"],
    ["news", "list", "full"],
    ["news", "latest", "full"],
    ["faq", "list", "full"],
    ["faq", "list", "read"],
    ["faq", "accordion", "read"],
    ["concept", "center", "start"],
    ["concept", "center", "measure"],
    ["hero", "center", "startx"],
    ["hero", "center", "col"],
    ["hero", "center", "start"],
  ];
  it.each(cases)("%s / %s: 印 %s が付く", (type, variant, role) => {
    expect(marks(render(type, variant), role), `${type}/${variant} ${role}`).toBeGreaterThan(0);
  });

  it("色帯の最後の予約(CTA)・数字で見る(中央 4 列)には、左へそろえる印を付けない(中央のまま)", () => {
    for (const [type, variant] of [["cta", "band"], ["stats", "row"]] as const) {
      const html = render(type, variant);
      for (const role of ["narrow", "full", "col", "measure", "read", "start", "startx"]) expect(marks(html, role), `${type}/${variant} ${role}`).toBe(0);
    }
  });

  it("従来方式(スタイルなし)の HTML には、印は 1 つも出ない", () => {
    for (const [type, variant] of [["flow", "vertical"], ["price", "list"], ["news", "list"], ["faq", "list"], ["concept", "center"], ["hero", "center"]] as const) {
      expect(render(type, variant, {}), `${type}/${variant}`).not.toMatch(/data-lp-k=|data-lp-edge|data-lp-accent-band/);
    }
  });
});

describe("薄い色のページのルートの印(新方式)", () => {
  const root = (hex: string) => render("cta", "card", { style: "natural", color: { kind: "brand", hex }, font: "style" });
  it("白: 線の印・帯の反転の印が付き、線の太さの変数が出る", () => {
    const html = root("#ffffff");
    expect(html).toMatch(/data-lp-edge=""/);
    expect(html).toMatch(/data-lp-accent-band="inv"/);
    expect(html).toMatch(/--lp-btn-edge-w:1\.5px/);
  });
  it("濃い色: 印は付かず、線の太さは 0px", () => {
    const html = root("#1f3a68");
    expect(html).not.toMatch(/data-lp-edge|data-lp-accent-band/);
    expect(html).toMatch(/--lp-btn-edge-w:0px/);
  });
});
