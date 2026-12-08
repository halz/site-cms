// スタイルの見た目の小さな修正(P5c。design/style-review-p5.md 5.1・5.2・T10)の純関数のテスト。
// 薄い強調色のボタンの線・色帯の反転・お店の色を直した理由の知らせ・暗い色の無彩色のしきい値
import { describe, expect, it } from "vitest";
import { AA, accentBandIsInverted, contrast, hexToOklch, needsButtonEdge, neutralChroma, oklabDistance, paletteFromBrand } from "../color";
import { colorNotice, colorReasons, LP_COLOR_REASON_MAX, LP_COLOR_REASON_TEXT, type LpColorReason, reasonsOf } from "../correction";
import { BTN_EDGE_W, colorAttrs, LP_STYLE_IDS, LP_STYLES, presetBase, resolveTheme, styledColors } from "../style";
import { finalizePalette } from "../color";
import { ALL_COLORS } from "./colors";

const LIGHT = ["#ffffff", "#fff8e7", "#ffe4e1", "#e0f2fe"];
const DARK = "#1f3a68";
const brand = (hex: string) => ({ kind: "brand" as const, hex });
const vars = (style: (typeof LP_STYLE_IDS)[number], hex: string) => resolveTheme({ palette: "linen", font: "style", style, color: brand(hex) });

describe("薄い強調色のボタンの線(5.1)", () => {
  it.each(LIGHT)("%s: 5 スタイルとも --lp-btn-edge-w > 0。ポップ・力強いは 2px、ほかは 1.5px。色は accentText(4.5:1 以上のまま)", (hex) => {
    for (const style of LP_STYLE_IDS) {
      const look = vars(style, hex);
      const w = parseFloat(look.vars["--lp-btn-edge-w"]);
      expect(w, `${style} ${hex}`).toBeGreaterThan(0);
      expect(w).toBe(style === "pop" || style === "bold" ? 2 : 1.5);
      expect(look.vars["--lp-btn-edge"]).toBe(look.colors.accentText);
      expect(contrast(look.colors.accentText, look.colors.bg), `${style} ${hex} bg`).toBeGreaterThanOrEqual(AA);
      expect(contrast(look.colors.accentText, look.colors.surface), `${style} ${hex} surface`).toBeGreaterThanOrEqual(AA);
      expect(look.attrs["data-lp-edge"], `${style} ${hex} 印`).toBe("");
    }
  });

  it("濃い色(#1f3a68)は 0px。ルートに線の印(data-lp-edge)も付かない", () => {
    for (const style of LP_STYLE_IDS) {
      const look = vars(style, DARK);
      expect(look.vars["--lp-btn-edge-w"], style).toBe("0px");
      expect(look.attrs["data-lp-edge"], style).toBeUndefined();
    }
  });

  it("条件: contrast(accent, bg) < 3 または contrast(accent, surface) < 3(どちらか一方でも)", () => {
    const c = { accent: "#000000", bg: "#ffffff", surface: "#ffffff" };
    expect(needsButtonEdge(c)).toBe(false);
    expect(needsButtonEdge({ ...c, accent: "#ffffff" })).toBe(true);
    // 地とは離れているが、面に近い
    expect(contrast("#767676", "#ffffff")).toBeGreaterThan(3);
    expect(needsButtonEdge({ accent: "#767676", bg: "#ffffff", surface: "#808080" })).toBe(true);
    expect(needsButtonEdge({ accent: "#767676", bg: "#ffffff", surface: "#f4f4f4" })).toBe(false);
  });

  it("40 通りの色 × 5 スタイル: 線の太さと印は、条件の判定(needsButtonEdge)と必ず一致する。スタイルの標準色・濃い色は 0px", () => {
    let withEdge = 0;
    for (const style of LP_STYLE_IDS) {
      for (const color of ALL_COLORS) {
        const look = resolveTheme({ palette: "linen", font: "style", style, color });
        const need = needsButtonEdge(look.colors);
        expect(look.vars["--lp-btn-edge-w"], `${style} ${JSON.stringify(color)}`).toBe(need ? `${BTN_EDGE_W[style]}px` : "0px");
        expect("data-lp-edge" in look.attrs).toBe(need);
        // 線の色(accentText)は、線を付けるかどうかに関わらず 4.5:1 以上
        expect(contrast(look.colors.accentText, look.colors.bg)).toBeGreaterThanOrEqual(AA);
        expect(contrast(look.colors.accentText, look.colors.surface)).toBeGreaterThanOrEqual(AA);
        if (need) withEdge++;
      }
      // スタイルの標準色には付けない(今の見た目を変えない)
      expect(resolveTheme({ palette: "linen", font: "style", style }).vars["--lp-btn-edge-w"], `${style} 標準色`).toBe("0px");
    }
    expect(withEdge).toBeGreaterThan(0);
  });

  it("線の太さはポップ・力強いだけ 2px(定義と一致)", () => {
    expect(BTN_EDGE_W).toEqual({ minimal: 1.5, natural: 1.5, pop: 2, classic: 1.5, bold: 2 });
    expect(Object.keys(BTN_EDGE_W).sort()).toEqual([...LP_STYLE_IDS].sort());
  });

  it("従来方式(スタイルなし)は、線の変数も印も出ない", () => {
    const look = resolveTheme({ palette: "linen", font: "sans" });
    expect(Object.keys(look.vars).some((k) => k.includes("btn-edge"))).toBe(false);
    expect(look.attrs).toEqual({});
  });
});

describe("色帯の反転(5.1): contrast(accent, bg) < 1.3 のときは強調色の帯を作らない", () => {
  it("白・クリーム・薄いピンク・薄い水色は反転(5 スタイルとも)。濃い色・ふつうの色は反転しない", () => {
    for (const style of LP_STYLE_IDS) {
      for (const hex of LIGHT) {
        const c = styledColors(style, brand(hex));
        expect(contrast(c.accent, c.bg), `${style} ${hex}`).toBeLessThan(1.3);
        expect(accentBandIsInverted(c), `${style} ${hex}`).toBe(true);
        expect(vars(style, hex).attrs["data-lp-accent-band"]).toBe("inv");
      }
      for (const hex of [DARK, "#e53935", "#2e7d32", "#000000"]) {
        expect(accentBandIsInverted(styledColors(style, brand(hex))), `${style} ${hex}`).toBe(false);
        expect(vars(style, hex).attrs["data-lp-accent-band"], `${style} ${hex}`).toBeUndefined();
      }
      // 標準色(スタイルの色)は変わらない
      expect(resolveTheme({ palette: "linen", font: "style", style }).attrs["data-lp-accent-band"]).toBeUndefined();
    }
  });

  it("境界: 1.3 ちょうどは反転しない(未満だけ)", () => {
    expect(accentBandIsInverted({ accent: "#ffffff", bg: "#ffffff" })).toBe(true);
    // contrast が 1.3 以上の組
    expect(contrast("#d9d9d9", "#ffffff")).toBeGreaterThanOrEqual(1.3);
    expect(accentBandIsInverted({ accent: "#d9d9d9", bg: "#ffffff" })).toBe(false);
    expect(contrast("#f0f0f0", "#ffffff")).toBeLessThan(1.3);
    expect(accentBandIsInverted({ accent: "#f0f0f0", bg: "#ffffff" })).toBe(true);
  });

  it("反転した帯の色(--lp-inv-*)は、文字が 4.5:1 以上で読める(帯の上の文字は inv-fg、地は inv-bg)", () => {
    for (const style of LP_STYLE_IDS) {
      for (const hex of LIGHT) {
        const v = vars(style, hex).vars;
        expect(contrast(v["--lp-inv-fg"], v["--lp-inv-bg"]), `${style} ${hex}`).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it("colorAttrs: 濃い色は何も足さない", () => {
    expect(colorAttrs(styledColors("natural", brand(DARK)))).toEqual({});
    expect(colorAttrs(styledColors("natural", brand("#ffffff")))).toEqual({ "data-lp-edge": "", "data-lp-accent-band": "inv" });
  });
});

describe("お店の色を直したときの知らせ(5.2)", () => {
  it("文言は、デザインの表のとおり(6 つ)", () => {
    expect(LP_COLOR_REASON_TEXT).toEqual({
      dark: "ボタンの白い文字が読めるように、色を少し濃くしました。",
      light: "ボタンの黒い文字が読めるように、色を少し明るくしました。",
      chroma: "色があざやかすぎて目が疲れるので、少しやわらげました。",
      gray: "黒・灰色に近い色なので、色味のない白黒のデザインにしました。",
      edge: "色がうすいので、ボタンに細い線を付けました。",
      text: "見出しや英字の文字は、読みやすいように少し濃い色で表示します。ボタンはお選びの色のままです。",
    });
  });

  it("dark: ボタンの色の明るさ(L)が 0.03 以上下がったとき", () => {
    const hex = "#aa66aa"; // 中くらいの紫: 白い文字で 4.5 に届くよう暗くなる
    const used = styledColors("natural", brand(hex));
    expect(hexToOklch(hex)[0] - hexToOklch(used.accent)[0]).toBeGreaterThanOrEqual(0.03);
    expect(colorReasons(hex, "natural")).toContain("dark");
    expect(colorReasons(hex, "natural")).not.toContain("text"); // dark が出ているときは text を出さない
  });

  it("light: L が 0.03 以上上がったとき(ボタンの文字が黒になる)", () => {
    // 実際の配色の決め方では、白い文字側を好むので、ほとんど起きない。判定そのものは、作った配色で確かめる
    const p = { accent: "#9a9a9a", accentText: "#9a9a9a", bg: "#fafafa", surface: "#f1f1f1" };
    expect(hexToOklch(p.accent)[0] - hexToOklch("#6a6a6a")[0]).toBeGreaterThanOrEqual(0.03);
    expect(reasonsOf("#6a6a6a", p)).toContain("light");
    expect(reasonsOf("#6a6a6a", p)).not.toContain("dark");
  });

  it("chroma: 彩度が上限 0.17 でおさえられたとき(鮮やかな赤・黄・蛍光)", () => {
    for (const hex of ["#e53935", "#00ff00", "#ff00ff", "#ffff00"]) {
      expect(hexToOklch(hex)[1], hex).toBeGreaterThan(0.17);
      expect(colorReasons(hex, "natural"), hex).toContain("chroma");
    }
    // 上限以下は出さない
    expect(hexToOklch("#2e7d32")[1]).toBeLessThan(0.17);
    expect(colorReasons("#2e7d32", "natural")).not.toContain("chroma");
  });

  it("gray: 彩度が小さく、色味のない配色にしたとき(変化が目に見えるときだけ)", () => {
    const hex = "#444433"; // 暗い灰色がかった黄緑(L 0.38・C 0.028): 色味を消すと目に見えて変わる
    expect(colorReasons(hex, "natural")).toContain("gray");
    // 純粋な灰色・黒は、色を直していない(色は同じ)ので出さない
    for (const g of ["#000000", "#808080", "#161616"]) expect(colorReasons(g, "natural"), g).not.toContain("gray");
  });

  it("edge: 5.1 の条件のとき。色は変わっていなくても出る(白)", () => {
    expect(colorReasons("#ffffff", "natural")[0]).toBe("edge");
    expect(colorReasons(DARK, "natural")).toEqual([]);
  });

  it("text: ボタンは選んだ色のまま、文字用の色(accentText)が L で 0.06 以上濃いとき", () => {
    const hex = "#ffd400"; // 黄: ボタンは黄のまま(濃い文字)、文字用の色は暗いオリーブ
    const used = styledColors("natural", brand(hex));
    expect(hexToOklch(used.accent)[0] - hexToOklch(used.accentText)[0]).toBeGreaterThanOrEqual(0.06);
    expect(colorReasons(hex, "natural")).toContain("text");
  });

  it("優先は edge → dark/light → chroma → gray → text。出すのは最大 2 つ(3 つ以上は先頭の 2 つ)", () => {
    expect(LP_COLOR_REASON_MAX).toBe(2);
    // 入力は蛍光の黄(彩度が高い)。使う色は、少し彩度を下げた薄い黄(地に近い = edge・chroma・text が当たる)
    const p = { accent: "#fafa6a", accentText: "#555500", bg: "#ffffff", surface: "#fafafa" };
    const [L0] = hexToOklch("#ffff00");
    expect(Math.abs(hexToOklch(p.accent)[0] - L0)).toBeLessThan(0.03); // 明るさはほぼ同じ = dark・light は当たらない
    expect(oklabDistance("#ffff00", p.accent)).toBeGreaterThanOrEqual(0.02);
    expect(hexToOklch(p.accent)[0] - hexToOklch(p.accentText)[0]).toBeGreaterThanOrEqual(0.06);
    // edge・chroma・text が全部当たる入力でも、優先の順の先頭の 2 つだけ
    expect(reasonsOf("#ffff00", p)).toEqual(["edge", "chroma"]);
    // edge が当たらない(濃いボタン)ときは、chroma・text の順
    expect(reasonsOf("#ffff00", { ...p, accent: "#7a7a00", bg: "#ffffff", surface: "#ffffff" }).length).toBeLessThanOrEqual(2);
    // 並びの順(任意の入力で、優先の順を守る)
    const order: LpColorReason[] = ["edge", "dark", "light", "chroma", "gray", "text"];
    for (const color of ALL_COLORS) {
      if (color.kind !== "brand") continue;
      for (const style of LP_STYLE_IDS) {
        const r = colorReasons(color.hex, style);
        expect(r.length, `${style} ${color.hex}`).toBeLessThanOrEqual(2);
        expect([...r].sort((a, b) => order.indexOf(a) - order.indexOf(b)), `${style} ${color.hex}`).toEqual(r);
        expect(new Set(r).size).toBe(r.length);
      }
    }
  });

  it("変化が小さい(OKLab の距離 < 0.02)ときは、色を直した理由(dark・light・chroma・gray)を出さない", () => {
    // 蛍光でない・読める色のまま: 何も出ない
    expect(colorReasons("#1f3a68", "natural")).toEqual([]);
    // 彩度が上限を 0.001 だけ超える色: 変化が小さいので chroma を出さない
    const slight = ((): string | null => {
      for (let g = 0x60; g < 0xd0; g++) {
        const hex = `#20${g.toString(16)}30`;
        const [, C] = hexToOklch(hex);
        const used = styledColors("natural", brand(hex)).accent;
        if (C > 0.17 && oklabDistance(hex, used) < 0.02) return hex;
      }
      return null;
    })();
    if (slight) expect(colorReasons(slight, "natural")).not.toContain("chroma");
    // 色が 0.02 以上動くときは出る
    expect(oklabDistance("#e53935", styledColors("natural", brand("#e53935")).accent)).toBeGreaterThanOrEqual(0.02);
  });

  it("colorNotice は、理由の文言をそのまま返す(最大 2 つ)", () => {
    const n = colorNotice("#ffffff", "natural");
    expect(n.length).toBeGreaterThan(0);
    expect(n.length).toBeLessThanOrEqual(2);
    expect(n[0]).toBe(LP_COLOR_REASON_TEXT.edge);
    expect(colorNotice(DARK, "natural")).toEqual([]);
  });

  it("入力色の大文字・小文字は同じ", () => {
    expect(colorReasons("#FFFFFF", "bold")).toEqual(colorReasons("#ffffff", "bold"));
  });
});

describe("暗い色の無彩色のしきい値(T10)", () => {
  it("L < 0.35 は 0.012、それ以外は 0.03", () => {
    expect(neutralChroma(0.1)).toBe(0.012);
    expect(neutralChroma(0.349)).toBe(0.012);
    expect(neutralChroma(0.35)).toBe(0.03);
    expect(neutralChroma(0.9)).toBe(0.03);
  });

  it("暗くて彩度の低い色(L < 0.35・C 0.012〜0.03)は色味を残す。明るい色・もっと低い彩度は、これまでどおり無彩色", () => {
    const base = finalizePalette(presetBase(LP_STYLES.natural.palette));
    // 暗い緑がかった色(L 約 0.30・C 約 0.02)
    const dark = "#1c2a24";
    const [L, C] = hexToOklch(dark);
    expect(L).toBeLessThan(0.35);
    expect(C).toBeGreaterThanOrEqual(0.012);
    expect(C).toBeLessThan(0.03);
    const p = paletteFromBrand(dark, base, LP_STYLES.natural.tint);
    expect(hexToOklch(p.accent)[1], "accent に色味が残る").toBeGreaterThan(0.005);
    expect(p.surface, "surface に色味が付く").not.toBe(base.surface);
    // 明るい側(L ≥ 0.35)で C < 0.03: 無彩色のまま(色味を付けない)
    const mid = "#6b6e6c";
    expect(hexToOklch(mid)[0]).toBeGreaterThanOrEqual(0.35);
    expect(hexToOklch(mid)[1]).toBeLessThan(0.03);
    expect(paletteFromBrand(mid, base, LP_STYLES.natural.tint).surface).toBe(base.surface);
    // 暗くても C < 0.012: 無彩色のまま
    const black = "#0a0a0a";
    expect(paletteFromBrand(black, base, LP_STYLES.natural.tint).surface).toBe(base.surface);
    expect(hexToOklch(paletteFromBrand(black, base, LP_STYLES.natural.tint).accent)[1]).toBeLessThan(0.002);
  });

  it("直した配色も、検査の条件(accentText 4.5:1 以上など)を満たす(暗い低彩度の色 × 5 スタイル)", () => {
    for (const style of LP_STYLE_IDS) {
      for (const hex of ["#1c2a24", "#0b0f19", "#1a1d1b", "#222a28"]) {
        const c = styledColors(style, brand(hex));
        expect(contrast(c.accentText, c.bg), `${style} ${hex}`).toBeGreaterThanOrEqual(AA);
        expect(contrast(c.accentText, c.surface), `${style} ${hex}`).toBeGreaterThanOrEqual(AA);
        expect(contrast(c.fg, c.surface), `${style} ${hex}`).toBeGreaterThanOrEqual(7);
      }
    }
  });
});
