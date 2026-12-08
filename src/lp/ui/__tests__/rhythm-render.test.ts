// 余白・帯(P6a)の印と、項目の間(--lp-gap)の幅の式が、HTML に出ていること。従来方式(スタイルなし)のページには、何も増えないこと
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_THEME, type LpDoc, type LpSection } from "@/lp/core/doc";
import { ALL_CASES, EMPTY_DATA, FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";

const doc = (sections: LpSection[], theme: Partial<LpDoc["theme"]> = {}): LpDoc => ({
  v: 1,
  meta: { title: "", description: "" },
  theme: { ...DEFAULT_LP_THEME, ...theme },
  fixedCta: { mode: "none", items: [] },
  header: { ...DEFAULT_LP_HEADER_OFF },
  sections,
});
const DEFAULT_LP_HEADER_OFF = { enabled: false } as unknown as LpDoc["header"];
const render = (d: LpDoc, data = FULL_DATA) => renderToStaticMarkup(createElement(LpView, { doc: d, data }));
const STYLED = { style: "natural", color: { kind: "style" }, font: "style" } as const;
const sec = (type: LpSection["type"], variant: string, id: string) => richSection(type, variant, id);

describe("余白・帯の印(data-lp-size・band・merge・compact)", () => {
  const sections = [sec("hero", "center", "h"), sec("stats", "row", "n"), sec("concept", "center", "c"), sec("faq", "list", "f"), sec("reasons", "cards", "r"), sec("price", "list", "p")];

  it("スタイルがあるページ: セクションごとに印が付く(普通のセクションが 4 つ以上なので、帯 a・b が交互)", () => {
    const html = render(doc(sections, STYLED));
    expect(html.match(/data-lp-size="[sml]"/g)?.length).toBeGreaterThanOrEqual(5);
    const bands = [...html.matchAll(/data-lp-band="([ab])"/g)].map((m) => m[1]);
    expect(bands.length).toBeGreaterThanOrEqual(5);
    expect(bands[0]).toBe("a");
    expect(bands.some((b) => b === "b")).toBe(true);
  });

  it("従来方式(スタイルなし)のページ: 余白・帯の印は 1 つも付かない。メインビジュアルの高さ・間の印も付かない", () => {
    const html = render(doc(sections));
    expect(html).not.toMatch(/data-lp-(size|band|merge|compact)/);
    expect(html).not.toMatch(/data-lp-k=/);
  });

  it("パララックス: 帯の印は付かない(余白の区分は付く)", () => {
    const html = render(doc(sections, { ...STYLED, layout: "parallax" }));
    expect(html).not.toMatch(/data-lp-band/);
    expect(html).toMatch(/data-lp-size/);
  });

  it("数字がメインビジュアルの直後: compact。非表示のセクションは判定に入らない", () => {
    expect(render(doc(sections, STYLED))).toMatch(/data-lp-compact/);
    const hiddenFirst = [sections[0], { ...sec("concept", "center", "x"), hidden: true } as LpSection, ...sections.slice(1)];
    expect(render(doc(hiddenFirst, STYLED))).toMatch(/data-lp-compact/);
    expect(render(doc([sections[0], sec("concept", "center", "x"), ...sections.slice(1)], STYLED))).not.toMatch(/data-lp-compact/);
  });

  it("全種類 × 全デザイン案を並べたページ: スタイルがあっても落ちず、すべての sec に区分の印が付く", () => {
    const all = ALL_CASES.map(({ type, variant }, i) => richSection(type, variant, `c${i}`));
    const html = render(doc(all, STYLED));
    // sec の印(data-lp-k に sec を含む)のある要素は、区分(data-lp-size)も持つ
    const secTags = [...html.matchAll(/<[a-z]+ [^>]*data-lp-k="[^"]*\bsec\b[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(secTags.length).toBeGreaterThan(20);
    for (const t of secTags) expect(t, t).toMatch(/data-lp-size="[sml]"/);
    // 何も無いお店でも同じ
    expect(() => render(doc(all, STYLED), EMPTY_DATA)).not.toThrow();
  });
});

describe("メインビジュアルの高さの印(hero)・項目の間(gap)の幅", () => {
  it("新方式: 中央寄せ・写真を大きく・左右分割に hero の印が付く", () => {
    expect(render(doc([sec("hero", "center", "h")], STYLED))).toMatch(/data-lp-k="hero startx"/); // startx = 左寄せのスタイルだけ、中央の文字を左へ(P5c)
    expect(render(doc([sec("hero", "photo", "h")], STYLED))).toMatch(/data-lp-k="hero heroPhoto"/);
    const split = render(doc([sec("hero", "split", "h")], STYLED));
    expect(split).toMatch(/data-lp-k="heroMin"/);
    expect(split).toMatch(/data-lp-k="heroPad"/);
    expect(split).toMatch(/data-lp-k="img heroImg"/);
  });

  it("新方式: 理由・お客様の声・口コミ・ギャラリー・スタッフの並びは、幅を --lp-gap から決める(固定の 16px・8px などで計算しない)", () => {
    for (const [type, variant] of [["reasons", "cards"], ["voices", "cards"], ["reviews", "cards"], ["gallery", "grid"], ["staff", "circle"], ["staff", "cards"]] as const) {
      const html = render(doc([sec(type, variant, "x")], STYLED));
      expect(html, `${type}/${variant}`).toMatch(/var\(--lp-gap-(sp|pc)\)/);
      expect(html, `${type}/${variant}`).not.toMatch(/w-\[calc\((50|33\.333|25)%-\d+px\)\]/);
      expect(html, `${type}/${variant}`).toMatch(/data-lp-k="gapy?"/);
    }
    // 丸い写真の並びは、段の間を広く(gapy)
    expect(render(doc([sec("staff", "circle", "x")], STYLED))).toMatch(/data-lp-k="gapy"/);
  });

  it("従来方式: 同じ並びは、これまでの固定の幅のまま", () => {
    const html = render(doc([sec("reasons", "cards", "x"), sec("gallery", "grid", "y"), sec("staff", "circle", "z")]));
    expect(html).toMatch(/w-\[calc\(50%-8px\)\]/);
    expect(html).toMatch(/w-\[calc\(50%-4px\)\]/);
    expect(html).toMatch(/w-\[calc\(50%-12px\)\]/);
    expect(html).not.toMatch(/--lp-gap/);
  });
});
