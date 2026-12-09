// スタイルの値と色の計算が、デザインの参考実装(design/reference の color.mjs・styles.mjs・css.mjs)と同じ入力で同じ出力になることを確かめる。
// 期待値は fixtures/style-reference.json(参考実装で作ったもの。作り方は fixtures/gen-style-reference.mjs)。値を写すときの取り違えを防ぐ
import { describe, expect, it } from "vitest";
import { checkPalette, finalizePalette, paletteFromBrand } from "../color";
import { LP_WEB_PLAN } from "../fonts";
import { LP_FONTS } from "../palette";
import { LP_PRESETS, LP_STYLES, LP_STYLE_IDS, presetBase, resolveTheme, styledColors } from "../style";
import ref from "./fixtures/style-reference.json";

type Ref = {
  palettes: Record<string, { raw: Record<string, string>; final: Record<string, string>; rawFails: string[] }>;
  brand: Record<string, Record<string, Record<string, string>>>;
  tokens: Record<string, Record<string, Record<string, string>>>;
};
const R = ref as unknown as Ref;
const DENSITIES = ["tight", "normal", "airy"] as const;
/** P5c(薄い強調色のボタンの線。design/style-review-p5.md 5.1)で足したトークン。参考実装(design/reference/css.mjs)には無い(参考実装は書き換えない) */
const P5C_ADDED = ["--lp-btn-edge-w", "--lp-btn-edge"];
/** P6b(「数字で見る」の数字の大きさ。core/stat-fit.ts)で足したトークン。参考実装には無い */
const P6B_ADDED = ["--lp-num-k", "--lp-num-fig", "--lp-stat-floor-pc", "--lp-stat-floor-sp"];

describe("配色 8 種: 参考実装と同じ値", () => {
  it.each(Object.keys(R.palettes))("%s: 元の値と、補正後(finalizePalette)の値", (id) => {
    const { raw, final } = R.palettes[id];
    expect(LP_PRESETS[id as keyof typeof LP_PRESETS]).toMatchObject(raw);
    expect(finalizePalette(presetBase(id as keyof typeof LP_PRESETS))).toEqual(Object.fromEntries(Object.entries(final).filter(([k]) => k !== "label")));
  });

  it("補正の前に条件を割っていたのは、従来の linen・sage・rose だけ。補正のあとは 8 種とも合格", () => {
    const failed = Object.entries(R.palettes).filter(([, v]) => v.rawFails.length > 0).map(([k]) => k);
    expect(failed.sort()).toEqual(["linen", "rose", "sage"]);
    for (const id of Object.keys(R.palettes)) expect(checkPalette(finalizePalette(presetBase(id as keyof typeof LP_PRESETS))), id).toEqual([]);
  });
});

describe("お店の色: 参考実装と同じ出力(5 スタイル × 40 色)", () => {
  it.each([...LP_STYLE_IDS])("%s", (style) => {
    const base = finalizePalette(presetBase(LP_STYLES[style].palette));
    for (const [hex, want] of Object.entries(R.brand[style])) {
      const got = paletteFromBrand(hex, base, LP_STYLES[style].tint);
      expect(got, `${style} ${hex}`).toEqual(want);
      // アプリが使う入口(styledColors)も同じ
      expect(styledColors(style, { kind: "brand", hex }), `${style} ${hex} styledColors`).toEqual(want);
    }
  });
});

describe("トークン(CSS 変数): 参考実装の tokenVars と同じ(書体の並びを除く)", () => {
  const isFont = (k: string) => k.startsWith("--lp-font-");
  it.each([...LP_STYLE_IDS])("%s × 密度 3 × 色(スタイルの色・赤・黄)", (style) => {
    let n = 0;
    for (const d of DENSITIES) {
      for (const brand of [null, "#e53935", "#ffd400"]) {
        const want = R.tokens[style][`${d}|${brand ?? "-"}`];
        const got = resolveTheme({ palette: "linen", font: "style", style, color: brand ? { kind: "brand", hex: brand } : { kind: "style" }, density: d }).vars;
        const keys = Object.keys(want).filter((k) => !isFont(k));
        for (const k of keys) expect(got[k], `${style} ${d} ${brand} ${k}`).toBe(want[k]);
        // キーの集まりも同じ(足りない・余計なトークンが無い)。例外は P5c で足した 2 つ(参考実装には無い。下の it で値を確かめる)
        expect(Object.keys(got).filter((k) => !P5C_ADDED.includes(k) && !P6B_ADDED.includes(k)).sort()).toEqual(Object.keys(want).sort());
        n += keys.length;
      }
    }
    expect(n).toBeGreaterThan(400);
  });

  it("書体の並び: [Web フォント名(読み込む役割だけ)] + 役割に合う端末標準の並び", () => {
    for (const style of LP_STYLE_IDS) {
      const v = resolveTheme({ palette: "linen", font: "style", style }).vars;
      const plan = LP_WEB_PLAN[style];
      for (const [role, k] of [["head", "--lp-font-head"], ["body", "--lp-font-body"], ["latin", "--lp-font-latin"]] as const) {
        expect(v[k]).toBeTruthy();
        // 先頭は Web フォント名(読み込む役割)。読み込まない役割は端末標準だけ(参考実装は全部の役割に Web フォント名を付けるが、本文は重いので読み込まない = fonts.ts)
        if (plan[role]) expect(v[k].startsWith(`"${LP_STYLES[style].web[role]}", `), `${style} ${role}`).toBe(true);
        else expect(v[k].startsWith(`"${LP_STYLES[style].web[role]}"`), `${style} ${role}`).toBe(false); // 端末標準の並びの中に同じ名前(Noto Sans JP など)があるのは、端末のフォントとして
      }
    }
    // 端末標準の部分: 明朝の見出し(ナチュラル・和)は明朝の並び、丸ゴシック(ポップ)は丸ゴシックを先頭に
    expect(resolveTheme({ palette: "linen", font: "style", style: "natural" }).vars["--lp-font-head"]).toContain("Hiragino Mincho");
    expect(resolveTheme({ palette: "linen", font: "style", style: "classic" }).vars["--lp-font-body"]).toContain("Hiragino Mincho");
    expect(resolveTheme({ palette: "linen", font: "style", style: "pop" }).vars["--lp-font-head"]).toMatch(/^"Zen Maru Gothic", "Hiragino Maru Gothic ProN"/);
    expect(resolveTheme({ palette: "linen", font: "style", style: "minimal" }).vars["--lp-font-body"]).toContain("Hiragino Sans");
    // 書体が「スタイルの書体」でなければ、Web フォント名は入らない(端末標準だけ)
    for (const font of ["sans", "serif"] as const) {
      const v = resolveTheme({ palette: "linen", font, style: "bold" }).vars;
      for (const k of ["--lp-font-head", "--lp-font-body", "--lp-font-latin"]) expect(v[k]).toBe(LP_FONTS[font].stack);
    }
  });
});
