// スタイル(P5a)の表示を固定するテスト。
//  ・従来方式(スタイル無し)は、役割の印・スタイルの飾りを 1 つも足さない(HTML の全体の固定は render.test.ts。ここは「足さない」を直接確かめる)
//  ・スタイルあり: 5 スタイル × 3 密度 × 全セクションの全デザイン案を、公開と編集中で描き、HTML の要約を固定する(差が出たら render.test.ts と同じ手順で書き出して diff)
//  ・ルートの印(data-lp-*)・CSS 変数・外のフォントを読み込まないこと
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_CASES, allTypesDoc, EMPTY_DATA, FULL_DATA, INDUSTRY_TYPES, NEW_TYPES_C, NEW_TYPES_D, NEW_TYPES_E, richSection } from "@/lp/core/__tests__/fixtures";
import { contrast } from "@/lp/core/color";
import { DEFAULT_LP_THEME, type LpDoc, type LpSection, LP_PALETTE_IDS } from "@/lp/core/doc";
import { LP_DENSITY_IDS, LP_STYLE_IDS, LP_STYLES, type LpStyleId, resolveTheme } from "@/lp/core/style";
import { LpSectionView } from "@/lp/sections/views";
import { LpView } from "../lp-view";
import { plainText } from "../section-kit";

const digest = (html: string) => `${html.length} ${createHash("sha256").update(html).digest("hex").slice(0, 16)}`;
const render = (doc: LpDoc, data = FULL_DATA) => renderToStaticMarkup(createElement(LpView, { doc, data }));
const view = (s: LpSection, styled: boolean, editing = false, data = FULL_DATA) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data, text: plainText, editing, styled, webfont: styled }));

/** 全部の種類の全部のデザイン案を 1 ページに並べた内容 */
/** 要約の保存済みの値(スナップショット)は、業種向けの 4 種類(P7a)を足す前の 21 種類の分。業種向けは、下の別の要約で固定する(既存の種類の出力が変わっていないことを、そのまま確かめられる) */
const CASES_BEFORE_INDUSTRY = ALL_CASES.filter((c) => !INDUSTRY_TYPES.includes(c.type) && !NEW_TYPES_E.includes(c.type));
const CASES_INDUSTRY = ALL_CASES.filter((c) => NEW_TYPES_C.includes(c.type));
/** 業種向けの後半 2 種類(P7b: 施工事例・年表)。別の要約で固定する(P7a の 4 種類の要約は、そのまま) */
const CASES_INDUSTRY_B = ALL_CASES.filter((c) => NEW_TYPES_D.includes(c.type));
/** SNS・動画(P10)。別の要約で固定する(これまでの種類の要約は、そのまま) */
const CASES_SNS = ALL_CASES.filter((c) => NEW_TYPES_E.includes(c.type));
function everyCaseDoc(theme: Partial<LpDoc["theme"]>, cases = CASES_BEFORE_INDUSTRY): LpDoc {
  const base = allTypesDoc();
  return { ...base, theme: { ...base.theme, ...theme }, sections: cases.map(({ type, variant }, i) => richSection(type, variant, `c${i}`)), header: { ...base.header, links: [] } };
}
const styledTheme = (style: LpStyleId, density?: (typeof LP_DENSITY_IDS)[number]) => ({ style, color: { kind: "style" as const }, font: "style" as const, ...(density ? { density } : {}) });

describe("従来方式(スタイル無し)は、何も足さない", () => {
  it.each(ALL_CASES)("$type / $variant: 役割の印・スタイルのクラスが無い(公開・編集中)", ({ type, variant }) => {
    const s = richSection(type, variant, "x1");
    for (const editing of [false, true]) {
      const html = view(s, false, editing);
      expect(html).not.toContain("data-lp-k");
      expect(html).not.toMatch(/lp-(eyebrow|lead|body|num|latin|h3|strong|stat|nonum|aligned)\b/);
      expect(html).not.toContain("--lp-stat-latin");
    }
  });

  it("ページ全体: data-lp-style などの印・スタイルの変数が無い。変数は、これまでの 7 つの色 + 書体だけ", () => {
    const html = render({ ...allTypesDoc(), theme: { ...DEFAULT_LP_THEME } });
    expect(html).not.toMatch(/data-lp-(style|density|eyebrow|num|rule|align|card|btnform|label|k)\b/);
    expect(html).not.toContain("--lp-fs-");
    expect(html).not.toContain("--lp-fw-");
    const style = /<div class="@container[^>]*style="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(style.replaceAll("&quot;", "").split(";").map((d) => d.split(":")[0])).toEqual(["--lp-bg", "--lp-surface", "--lp-fg", "--lp-muted", "--lp-line", "--lp-accent", "--lp-accent-fg", "font-family", "color-scheme"]);
  });

  it("従来方式の配色は、リンクの文字色を足すのは「リンクがあるページの、読めない強調色(ローズ)」だけ", () => {
    const withLink = (palette: (typeof LP_PALETTE_IDS)[number], link: boolean): LpDoc => {
      const doc = allTypesDoc();
      const sections = doc.sections.map((s) => (s.type === "concept" ? ({ ...s, props: { ...s.props, body: link ? "[予約](https://example.com/)はこちら" : "本文" } } as LpSection) : s));
      return { ...doc, theme: { ...doc.theme, palette }, sections };
    };
    for (const palette of LP_PALETTE_IDS) {
      expect(render(withLink(palette, false)), `${palette}: リンク無し`).not.toContain("--lp-accent-text");
      const html = render(withLink(palette, true));
      if (palette === "rose") {
        const t = /--lp-accent-text:(#[0-9a-f]{6})/.exec(html)?.[1];
        expect(t).toBeTruthy();
        const th = resolveTheme({ palette: "rose", font: "sans" }).colors;
        expect(contrast(t!, th.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t!, th.surface)).toBeGreaterThanOrEqual(4.5);
      } else {
        expect(html, `${palette}: 強調色のままで読める`).not.toContain("--lp-accent-text");
      }
    }
  });
});

describe("スタイルあり", () => {
  it("ルートに、スタイル・密度・飾りの印と、トークンの変数が付く。外のフォントは読み込まない", () => {
    for (const style of LP_STYLE_IDS) {
      const html = render(everyCaseDoc(styledTheme(style)));
      const d = LP_STYLES[style].deco;
      expect(html).toContain(`data-lp-style="${style}"`);
      expect(html).toContain(`data-lp-density="${LP_STYLES[style].density}"`);
      expect(html).toContain(`data-lp-eyebrow="${d.eyebrow}"`);
      expect(html).toContain(`data-lp-card="${d.cardStyle}"`);
      expect(html).toContain(`data-lp-btnform="${d.btnStyle}"`);
      expect(html).toContain("--lp-accent-text:");
      expect(html).toContain("--lp-fw-strong:");
      expect(html).toContain("data-lp-k=");
      // 外のフォントは読み込まない。<link> は、そのスタイルの Web フォントの CSS(自分のサイト)1 本だけ
      expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com|@import/);
      const links = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map((m) => /href="([^"]*)"/.exec(m[0])?.[1]);
      expect(links).toEqual([`/site-assets/fonts/v1-${style}.css`]);
      expect(html).toContain("data-lp-webfont");
    }
  });

  it("密度を選ぶと、印と変数だけが変わる(内容は変わらない)", () => {
    const a = render(everyCaseDoc(styledTheme("natural", "tight")));
    const b = render(everyCaseDoc(styledTheme("natural", "airy")));
    expect(a).toContain('data-lp-density="tight"');
    expect(b).toContain('data-lp-density="airy"');
    expect(a.replace(/data-lp-density="tight"/, "").replace(/--lp-[a-z-]+:[^;"]+;?/g, "")).toBe(b.replace(/data-lp-density="airy"/, "").replace(/--lp-[a-z-]+:[^;"]+;?/g, ""));
  });

  it("同じ内容を、スタイルありにしても、文章はそのまま出る(props は変わらない)", () => {
    const s = richSection("concept", "center", "x1");
    const plain = view(s, false);
    const styled = view(s, true);
    const text = (h: string) => h.replace(/<[^>]*>/g, "");
    // 新方式は、英字ラベルを持たない種類に、種類から補った英字ラベル(CONCEPT。P6b)が付く。文章そのものは変わらない
    expect(text(styled)).toBe(`CONCEPT${text(plain)}`);
  });

  // 5 スタイル × 3 密度 × (公開・編集中・空のお店)の要約
  describe.each(LP_STYLE_IDS)("%s", (style) => {
    it.each(LP_DENSITY_IDS)("密度 %s", (density) => {
      const doc = everyCaseDoc(styledTheme(style, density));
      expect({
        public: digest(render(doc)),
        empty: digest(render(doc, EMPTY_DATA)),
        editing: digest(CASES_BEFORE_INDUSTRY.map(({ type, variant }) => view(richSection(type, variant, "x1"), true, true)).join("")),
      }).toMatchSnapshot();
    });
    it.each(LP_DENSITY_IDS)("業種向け 4 種類: 密度 %s", (density) => {
      const doc = everyCaseDoc(styledTheme(style, density), CASES_INDUSTRY);
      expect({
        public: digest(render(doc)),
        empty: digest(render(doc, EMPTY_DATA)),
        editing: digest(CASES_INDUSTRY.map(({ type, variant }) => view(richSection(type, variant, "x1"), true, true)).join("")),
      }).toMatchSnapshot();
    });
    it.each(LP_DENSITY_IDS)("業種向け 2 種類(P7b): 密度 %s", (density) => {
      const doc = everyCaseDoc(styledTheme(style, density), CASES_INDUSTRY_B);
      expect({
        public: digest(render(doc)),
        empty: digest(render(doc, EMPTY_DATA)),
        editing: digest(CASES_INDUSTRY_B.map(({ type, variant }) => view(richSection(type, variant, "x1"), true, true)).join("")),
      }).toMatchSnapshot();
    });
    it.each(LP_DENSITY_IDS)("SNS・動画(P10): 密度 %s", (density) => {
      const doc = everyCaseDoc(styledTheme(style, density), CASES_SNS);
      expect({
        public: digest(render(doc)),
        empty: digest(render(doc, EMPTY_DATA)),
        editing: digest(CASES_SNS.map(({ type, variant }) => view(richSection(type, variant, "x1"), true, true)).join("")),
      }).toMatchSnapshot();
    });
  });
});

describe("新しいページの既定", () => {
  it("5 スタイルとも、色の既定で読める色(本文・強調)になる", () => {
    for (const style of LP_STYLE_IDS) {
      const c = resolveTheme({ palette: "linen", font: "style", style, color: { kind: "style" } }).colors;
      expect(contrast(c.fg, c.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.fg, c.surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("lp-style.css: 蛍光マーカー(--lp-hl)を地に使う所は、上の文字を本文の色(fg)にする", () => {
  // --lp-hl を使う規則を全部洗い出す(新しく足したら、このテストが止まって、上の文字の色を決めさせる)
  const raw = readFileSync(join(__dirname, "../lp-style.css"), "utf8");
  const css = raw.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*var\(--lp-hl\)[^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, " "), body: m[2] }));

  it("使っているのは、番号の丸(背景)と、見出しのマーカー(太い下線)の 2 か所だけ", () => {
    expect(rules.map((r) => r.selector.replace(/^:where\((.*)\)$/, "$1").replace(/\s+/g, " "))).toEqual([
      '[data-lp-style][data-lp-rule="marker"] [data-lp-k~="head"] h2',
      '[data-lp-style][data-lp-num="badge"] .lp-num',
    ]);
  });
  it("番号の丸は、地(--lp-hl)と文字(--lp-fg)を同じ規則で決める。マーカーは地の背景を使わない(最後の行にしか付かない)", () => {
    const badge = rules.find((r) => r.selector.includes("badge"))!;
    expect(badge.body).toMatch(/background:\s*var\(--lp-hl\)/);
    expect(badge.body).toMatch(/color:\s*var\(--lp-fg\)/);
    const marker = rules.find((r) => r.selector.includes("marker"))!;
    expect(marker.body).toMatch(/text-decoration:\s*underline var\(--lp-hl\)/);
    expect(marker.body).not.toMatch(/background/);
  });
  it("強調色の文字色を読み替える規則(text-(--lp-accent))は、詳しさ 0(:where で全体を包む)。番号の丸の文字色(fg)を上書きしない", () => {
    expect(css).toContain(':where([data-lp-style] [class~="text-(--lp-accent)"]:not(');
    expect(css).not.toContain(':where([data-lp-style]) [class~="text-(--lp-accent)"]');
  });
});

describe("役割の印(項目の見出し・数字・太字): 新方式の全デザイン案に出る", () => {
  it("lp-h3 / lp-strong / lp-stat が、新方式にだけ付く(従来方式には 1 つも付かない)", () => {
    const styled = ALL_CASES.map(({ type, variant }) => view(richSection(type, variant, "x1"), true)).join("");
    for (const role of ["lp-h3", "lp-strong", "lp-stat", "lp-nonum", "lp-aligned", "lp-faq-q"]) expect(styled, role).toContain(role);
    expect(styled).toContain("--lp-stat-latin");
    expect(styled).toContain("--lp-stat-unit");
    const legacy = ALL_CASES.map(({ type, variant }) => view(richSection(type, variant, "x1"), false)).join("");
    expect(legacy).not.toMatch(/lp-(h3|strong|stat|nonum|aligned|faq-q)\b|--lp-stat-(latin|unit|wide)/);
    // 数字の列の内側の余白: 新方式は px-4(32px)、従来方式は px-3(24px)のまま
    const stats = (look: boolean) => view(richSection("stats", "row", "x1"), look);
    expect(stats(true)).toMatch(/<li class="[^"]*\bpx-4\b/);
    expect(stats(false)).toMatch(/<li class="[^"]*\bpx-3\b/);
    expect(stats(false)).not.toMatch(/<li class="[^"]*\bpx-4\b/);
  });
});
