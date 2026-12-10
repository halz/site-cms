// スタイルの見た目の小さな修正(P5c。design/style-review-p5.md 5.1・5.2・T10)の純関数のテスト。
// 薄い強調色のボタンの線・色帯の反転・お店の色を直した理由の知らせ・暗い色の無彩色のしきい値
import { describe, expect, it } from "vitest";
import { AA, accentBandIsInverted, BTN_SHAPE_MIN, contrast, hexToOklch, needsButtonEdge, neutralChroma, oklabDistance, paletteFromBrand } from "../color";
import { colorNotice, colorNoticeItems, colorReasons, LP_COLOR_REASON_MAX, LP_COLOR_REASON_MIN_DELTA, LP_COLOR_REASON_TEXT, LP_COLOR_TEXT_SHORT, type LpColorReason, reasonsOf, WHITE_L } from "../correction";
import { BTN_EDGE_W, colorAttrs, LP_PRESET_IDS, LP_STYLE_IDS, LP_STYLES, type LpStyleId, presetBase, resolveTheme, styledColors } from "../style";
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

  it("条件: contrast(accent, bg) < 1.5 または contrast(accent, surface) < 1.5(どちらか一方でも)。しきい値は 1.5(3 だと色の約半分に付いた)", () => {
    expect(BTN_SHAPE_MIN).toBe(1.5);
    const c = { accent: "#000000", bg: "#ffffff", surface: "#ffffff" };
    expect(needsButtonEdge(c)).toBe(false);
    expect(needsButtonEdge({ ...c, accent: "#ffffff" })).toBe(true);
    // 地とは離れているが、面に近い(面との比が 1.5 未満)
    expect(contrast("#767676", "#ffffff")).toBeGreaterThan(1.5);
    expect(needsButtonEdge({ accent: "#767676", bg: "#ffffff", surface: "#808080" })).toBe(true);
    expect(needsButtonEdge({ accent: "#767676", bg: "#ffffff", surface: "#f4f4f4" })).toBe(false);
    // 3 未満・1.5 以上(はっきり見える色)は、線を付けない: 地・面との比が 2〜3 の灰色
    expect(contrast("#999999", "#ffffff")).toBeGreaterThan(2.5);
    expect(needsButtonEdge({ accent: "#999999", bg: "#ffffff", surface: "#ffffff" })).toBe(false);
  });

  it("境界: 比が 1.5 未満の最も濃い灰色は線あり、1.5 以上の最も薄い灰色は線なし(白の地・面)", () => {
    const g = (v: number) => `#${v.toString(16).padStart(2, "0").repeat(3)}`;
    let first: number | null = null; // 線なしになる最初の灰色(白から濃くしていく)
    for (let v = 255; v >= 0; v--) {
      if (!needsButtonEdge({ accent: g(v), bg: "#ffffff", surface: "#ffffff" })) {
        first = v;
        break;
      }
    }
    expect(first).not.toBeNull();
    expect(contrast(g(first as number), "#ffffff")).toBeGreaterThanOrEqual(1.5);
    expect(contrast(g((first as number) + 1), "#ffffff")).toBeLessThan(1.5);
    expect(needsButtonEdge({ accent: g((first as number) + 1), bg: "#ffffff", surface: "#ffffff" })).toBe(true);
  });

  it("オレンジ #fb8c00 は線なし(5 スタイルとも)。黄 #ffd400 は線あり(5 スタイルとも。比 1.24〜1.42)", () => {
    for (const style of LP_STYLE_IDS) {
      expect(vars(style, "#fb8c00").vars["--lp-btn-edge-w"], `${style} オレンジ`).toBe("0px");
      expect("data-lp-edge" in vars(style, "#fb8c00").attrs, `${style} オレンジ`).toBe(false);
      const c = styledColors(style, brand("#ffd400"));
      expect(Math.min(contrast(c.accent, c.bg), contrast(c.accent, c.surface)), `${style} 黄`).toBeLessThan(1.5);
      expect(vars(style, "#ffd400").vars["--lp-btn-edge-w"], `${style} 黄`).toBe(`${BTN_EDGE_W[style]}px`);
      expect("data-lp-edge" in vars(style, "#ffd400").attrs, `${style} 黄`).toBe(true);
    }
  });

  it("プリセット 8 色 × 5 スタイル: 線は付かない(見た目が変わらない)", () => {
    for (const style of LP_STYLE_IDS) {
      for (const id of LP_PRESET_IDS) {
        const look = resolveTheme({ palette: "linen", font: "style", style, color: { kind: "preset", id } });
        expect(look.vars["--lp-btn-edge-w"], `${style} ${id}`).toBe("0px");
      }
    }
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
    expect(colorAttrs(styledColors("natural", brand("#ffffff")))).toEqual({ "data-lp-edge": "", "data-lp-accent-band": "inv", "data-lp-neutral": "" });
  });

  it("P8 の前の修正 F8: 白・灰・黒の強調色は data-lp-neutral。赤・橙・黄・紺は付かない(works の選んだ札の縁を文字色にする印)", () => {
    for (const hex of ["#ffffff", "#808080", "#000000"]) expect(colorAttrs(styledColors("bold", brand(hex))), hex).toHaveProperty("data-lp-neutral", "");
    for (const hex of ["#d32f2f", "#fb8c00", "#ffd400", "#1f3a68"]) expect(colorAttrs(styledColors("bold", brand(hex))), hex).not.toHaveProperty("data-lp-neutral");
  });
});

describe("お店の色を直したときの知らせ(5.2)", () => {
  it("文言は、決めたとおり(7 つ。gray は明るさで gray / white に言い分ける)", () => {
    expect(LP_COLOR_REASON_TEXT).toEqual({
      dark: "ボタンの白い文字が読めるように、色を少し濃くしました。",
      light: "ボタンの黒い文字が読めるように、色を少し明るくしました。",
      chroma: "色があざやかすぎて目が疲れるので、少しやわらげました。",
      gray: "黒・灰色に近い色なので、色味のない白黒のデザインにしました。",
      white: "白に近い色なので、色味のない白黒のデザインにしました。",
      edge: "背景と近い色なので、ボタンに細い線を付けました。",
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

  it("gray / white の言い分け: 入力色の明るさ(OKLCH の L)が 0.85 以上なら white(白に近い色)、それ以外は gray(黒・灰色に近い色)。5 スタイルとも同じ", () => {
    expect(WHITE_L).toBe(0.85);
    const pick = (hex: string, style: (typeof LP_STYLE_IDS)[number]) => colorReasons(hex, style).filter((r) => r === "gray" || r === "white");
    const WHITE_TEXT = "白に近い色なので、色味のない白黒のデザインにしました。";
    const GRAY_TEXT = "黒・灰色に近い色なので、色味のない白黒のデザインにしました。";
    // [色, 入力色の L の目安, 出る文(null = どちらも出ない)]
    const cases: [string, "white" | "gray" | null][] = [
      ["#fff8e7", "white"], // クリーム(L 0.98・C 0.024)
      ["#e0f2fe", "white"], // 薄い水色(L 0.95・C 0.025)
      ["#ffffff", null], // 白: 無彩色のまま(色が変わらない)ので、色味を消したとは言わない(線の知らせだけ)
      ["#808080", null], // 中間の灰色: 同じ(変わらない)
      ["#7c7c68", "gray"], // 灰色がかった中間の色(L 0.58・C 0.030): 色味を消した → 黒・灰色
      ["#444433", "gray"], // 暗い灰色がかった黄緑(L 0.38)
      ["#0a0a0a", null], // 黒に近い色: 無彩色のまま
    ];
    for (const style of LP_STYLE_IDS) {
      for (const [hex, want] of cases) {
        expect(pick(hex, style), `${style} ${hex}`).toEqual(want ? [want] : []);
        const L = hexToOklch(hex)[0];
        if (want === "white") expect(L).toBeGreaterThanOrEqual(WHITE_L);
        if (want === "gray") expect(L).toBeLessThan(WHITE_L);
      }
    }
    expect(colorNotice("#fff8e7", "natural")).toContain(WHITE_TEXT);
    expect(colorNotice("#fff8e7", "natural")).not.toContain(GRAY_TEXT);
    expect(colorNotice("#e0f2fe", "natural")).toContain(WHITE_TEXT);
    expect(colorNotice("#7c7c68", "natural")).toEqual([GRAY_TEXT]);
    // 画面に出す文は、必ずどちらか 1 つ(両方は出ない)
    for (const hex of ["#fff8e7", "#e0f2fe", "#7c7c68", "#444433", "#b0b0a0"]) expect(pick(hex, "natural").length, hex).toBeLessThanOrEqual(1);
  });

  it("境界: L が 0.85 未満は gray、0.85 以上は white(色味のある薄い灰色を L の順に走査して、切り替わる所を確かめる)", () => {
    // 灰色がかった色(C 0.022〜0.029。色味を消すと 0.02 以上動く)を、L の小さい順に並べる
    const found: { hex: string; L: number; r: LpColorReason }[] = [];
    const hex2 = (v: number) => v.toString(16).padStart(2, "0");
    for (let r = 120; r <= 255; r += 5) {
      for (let g = 120; g <= 255; g += 5) {
        for (let b = 120; b <= 255; b += 5) {
          const hex = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
          const [L, C] = hexToOklch(hex);
          if (C < 0.021 || C >= 0.029 || L < 0.8) continue;
          const gw = colorReasons(hex, "natural").find((x) => x === "gray" || x === "white");
          if (gw) found.push({ hex, L, r: gw });
        }
      }
    }
    found.sort((a, b) => a.L - b.L);
    expect(found.some((f) => f.L < WHITE_L), "0.85 未満の色がある").toBe(true);
    expect(found.some((f) => f.L >= WHITE_L), "0.85 以上の色がある").toBe(true);
    expect(found.filter((f) => f.L >= 0.84 && f.L < 0.86).length, "境目(0.84〜0.86)の近くの色がある").toBeGreaterThan(0);
    for (const f of found) expect(f.r, `${f.hex} L=${f.L.toFixed(3)}`).toBe(f.L >= WHITE_L ? "white" : "gray");
  });

  it("edge: 5.1 の条件(地・面との比が 1.5 未満)のとき。色は変わっていなくても出る(白)。オレンジは出ない", () => {
    expect(colorReasons("#fb8c00", "natural")).not.toContain("edge");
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

  it("text の文: ボタンの色が見て分かるほど変わった(OKLab の距離 0.02 以上)ときだけ後半を外した短い文。見えない微調整・変わらないときは「ボタンはお選びの色のままです」", () => {
    const SHORT = "見出しや英字の文字は、読みやすいように少し濃い色で表示します。";
    const KEPT = "ボタンはお選びの色のままです";
    expect(LP_COLOR_TEXT_SHORT).toBe(SHORT);
    expect(LP_COLOR_REASON_TEXT.text).toBe(`${SHORT}${KEPT}。`);
    expect(LP_COLOR_REASON_MIN_DELTA, "ほかの理由(濃くした・やわらげた…)を出す基準と同じ").toBe(0.02);
    const textOf = (hex: string, style: LpStyleId) => colorNoticeItems(hex, style).find((n) => n.reason === "text")?.text;
    const dist = (hex: string, style: LpStyleId) => oklabDistance(hex, styledColors(style, brand(hex)).accent);
    // 単独・「線を付けた」とだけ並ぶ(ボタンの色は変わらない): 長い文
    expect(styledColors("natural", brand("#ffe4e1")).accent.toLowerCase()).toBe("#ffe4e1");
    expect(colorNotice("#ffe4e1", "natural")).toEqual([LP_COLOR_REASON_TEXT.edge, LP_COLOR_REASON_TEXT.text]);
    expect(colorNotice("#ffffff", "natural")).toEqual([LP_COLOR_REASON_TEXT.edge, LP_COLOR_REASON_TEXT.text]);
    // 目に見えない微調整(距離 0.02 未満。使う色は入力と少しだけ違う): ボタンはお選びの色のままなので、長い文(P6b T2)
    //   黄 #ffd400 → #fdd530(0.011)・オレンジ #fb8c00 → #f98e19(0.006)
    for (const hex of ["#ffd400", "#fb8c00"]) {
      const used = styledColors("natural", brand(hex)).accent.toLowerCase();
      expect(used, `${hex}: 使う色は入力と少し違う`).not.toBe(hex);
      expect(dist(hex, "natural"), `${hex}→${used}`).toBeLessThan(LP_COLOR_REASON_MIN_DELTA);
      expect(textOf(hex, "natural"), `${hex}→${used}`).toBe(LP_COLOR_REASON_TEXT.text);
    }
    // 境目の例(Code reviewer の指摘): #0087f0 は #2188e8 に微調整される(距離 0.0147 < 0.02)。色の違いは見えないので、長い文(「色が違う」だけでは短い文にしない)。5 スタイルとも同じ
    for (const style of LP_STYLE_IDS) {
      expect(styledColors(style, brand("#0087f0")).accent.toLowerCase(), style).toBe("#2188e8");
      expect(dist("#0087f0", style), style).toBeCloseTo(0.0147, 3);
      expect(textOf("#0087f0", style), style).toBe(LP_COLOR_REASON_TEXT.text);
    }
    // QA の例: #ff0000 → #dc5748(やわらげた)、#998888 → #8d8d8d(白黒にした)。0.02 以上動く = 短い文
    for (const hex of ["#ff0000", "#998888"]) {
      const used = styledColors("natural", brand(hex)).accent;
      expect(used, hex).not.toBe(hex);
      expect(dist(hex, "natural"), hex).toBeGreaterThanOrEqual(LP_COLOR_REASON_MIN_DELTA);
      expect(textOf(hex, "natural"), hex).toBe(SHORT);
    }
    // 「濃くした」と並ぶときは、text 自体を出さない(今の決まり)
    expect(colorReasons("#aa66aa", "natural")).not.toContain("text");
  });

  it("色を走査: 使う色が入力した色から 0.02 以上動いたとき「ボタンはお選びの色のままです」は 1 度も出ない(見て分かるほど変わったのに全文、が 0 件)。0.02 未満なら長い文", () => {
    const KEPT = "ボタンはお選びの色のままです";
    const hex2 = (v: number) => v.toString(16).padStart(2, "0");
    let shortSeen = 0;
    let fullSeen = 0;
    let tinySeen = 0; // 使う色は入力と違うが、見えない差(0.02 未満)で、長い文のもの
    for (const style of LP_STYLE_IDS) {
      for (let r = 0; r < 256; r += 15) {
        for (let g = 0; g < 256; g += 15) {
          for (let b = 0; b < 256; b += 15) {
            const hex = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
            const used = styledColors(style, brand(hex)).accent.toLowerCase();
            const d = oklabDistance(hex, used);
            const items = colorNoticeItems(hex, style);
            const text = items.find((n) => n.reason === "text")?.text;
            for (const n of items) {
              if (d >= LP_COLOR_REASON_MIN_DELTA) expect(n.text, `${style} ${hex}→${used}(距離 ${d.toFixed(3)})`).not.toContain(KEPT);
            }
            if (text !== undefined) {
              if (d < LP_COLOR_REASON_MIN_DELTA) {
                expect(text, `${style} ${hex}→${used}(距離 ${d.toFixed(3)})`).toBe(LP_COLOR_REASON_TEXT.text);
                fullSeen++;
                if (used !== hex) tinySeen++;
              } else {
                expect(text, `${style} ${hex}→${used}(距離 ${d.toFixed(3)})`).toBe(LP_COLOR_TEXT_SHORT);
                shortSeen++;
              }
            }
            // 計算の文(colorNotice)と、画面に出す文(colorNoticeItems)は同じ
            if (items.length) expect(colorNotice(hex, style)).toEqual(items.map((n) => n.text));
          }
        }
      }
    }
    expect(fullSeen, "長い文が出る色もある").toBeGreaterThan(0);
    expect(shortSeen, "短い文が出る色もある").toBeGreaterThan(0);
    expect(tinySeen, "見えない微調整で長い文になる色もある(黄・オレンジなど)").toBeGreaterThan(0);
  }, 60_000);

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
