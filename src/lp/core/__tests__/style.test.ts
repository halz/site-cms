// スタイル(段階 2A): 配色の条件・お店の色・保存値の正規化・トークン・操作
import { describe, expect, it } from "vitest";
import { AA, checkPalette, contrast, finalizePalette, HL, linkTextColor, paletteFromBrand } from "../color";
import { docHasRichLink, DEFAULT_LP_THEME, LP_PALETTES, NEW_PAGE_LP_THEME, normalizeLpDoc, starterDoc } from "../doc";
import { applyProposal } from "../ai";
import { setColor, setDensity, setStyle, setTheme } from "../edit";
import { brandAdjusted, isBrandHex, legacyLinkVars, LP_DENSITY_IDS, LP_PRESET_IDS, LP_STYLES, LP_STYLE_IDS, normalizeColor, normalizeStyleFields, presetBase, resolveTheme, styledColors } from "../style";

const SPEC_10 = ["#e53935", "#ffd400", "#f8bbd0", "#000000", "#9e9e9e", "#3b82f6", "#2e7d32", "#fb8c00", "#81d4fa", "#7e57c2"];
const EXTREMES = ["#ffffff", "#fefefe", "#fafafa", "#f5f5dc", "#fffff0", "#ffff00", "#00ffff", "#000000", "#010101", "#0a0a0a", "#111111", "#808080", "#c0c0c0", "#eeeeee", "#444444", "#ff00ff", "#00ff00", "#0000ff", "#ff0000", "#8b4513", "#1a1a2e"];

describe("配色の条件(checkPalette): 条件の表どおりに割るものを見つける", () => {
  const ok = { bg: "#ffffff", surface: "#f4f4f3", fg: "#161616", muted: "#6b6b6b", line: "#e4e4e2", accent: "#161616", accentFg: "#ffffff", accentText: "#161616", accentSoft: "#dadada" };
  it("条件を満たす配色は、失敗が無い", () => {
    expect(checkPalette(ok)).toEqual([]);
  });
  it.each([
    ["fg/bg(本文 7)", { fg: "#777777" }, "fg/bg"],
    ["fg/surface(本文 7)", { fg: "#555555", bg: "#ffffff", surface: "#999999" }, "fg/surface"],
    ["fg/hl(マーカー・番号の丸の上の文字 4.5)", { fg: "#c9a800", bg: "#000000", surface: "#000000" }, "fg/hl"],
    ["muted/bg(補助文字 4.5)", { muted: "#999999" }, "muted/bg"],
    ["muted/surface(補助文字 4.5)", { muted: "#757575", surface: "#cccccc" }, "muted/surface"],
    ["accentFg/accent(ボタン 4.5)", { accent: "#999999", accentFg: "#ffffff", accentText: "#161616" }, "accentFg/accent"],
    ["accentText/bg(文字に使う強調色 4.5)", { accentText: "#aaaaaa" }, "accentText/bg"],
    ["accentText/surface", { accentText: "#8a8a8a", bg: "#ffffff", surface: "#e0e0e0" }, "accentText/surface"],
    ["accentText/accentSoft(札 4.5)", { accentText: "#767676", accentSoft: "#cccccc" }, "accentText/accentSoft"],
  ])("%s", (_name, patch, key) => {
    const fails = checkPalette({ ...ok, ...patch });
    expect(fails.some((f) => f.startsWith(key)), `${key} ${fails.join(" / ")}`).toBe(true);
  });
  it("条件の境目: 4.5 ちょうどは合格、すこし下は不合格", () => {
    // 白地の #767676 は 4.54(合格)、#777777 は 4.48(不合格)
    expect(contrast("#767676", "#ffffff")).toBeGreaterThanOrEqual(AA);
    expect(contrast("#777777", "#ffffff")).toBeLessThan(AA);
    const white = { ...ok, surface: "#ffffff" };
    expect(checkPalette({ ...white, muted: "#767676" }).some((f) => f.startsWith("muted"))).toBe(false);
    expect(checkPalette({ ...white, muted: "#777777" }).some((f) => f.startsWith("muted/bg"))).toBe(true);
  });
});

describe("配色 8 種(補正後)は条件を割らない", () => {
  it.each([...LP_PRESET_IDS])("%s", (id) => {
    const p = finalizePalette(presetBase(id));
    expect(checkPalette(p)).toEqual([]);
    // 補正は本文・地・面・強調色(ボタン)を動かさない。動くのは muted・accentText だけ
    const base = presetBase(id);
    for (const k of ["bg", "surface", "fg", "line", "accent", "accentFg"] as const) expect(p[k], k).toBe(base[k]);
  });
  it("従来の 5 種のうち、補正が値を動かすのは linen・sage・rose の muted と rose の accentText だけ(仕様 1.6 の表)", () => {
    const moved = LP_PRESET_IDS.filter((id) => ["linen", "mono", "sage", "rose", "navy"].includes(id)).flatMap((id) => {
      const b = presetBase(id);
      const p = finalizePalette(b);
      return [...(p.muted !== b.muted ? [`${id}.muted`] : []), ...(p.accentText !== b.accent ? [`${id}.accentText`] : [])];
    });
    expect(moved).toEqual(["linen.muted", "sage.muted", "rose.muted", "rose.accentText"]);
    expect(finalizePalette(presetBase("linen")).muted).toBe("#71675e");
    expect(finalizePalette(presetBase("sage")).muted).toBe("#5f6c61");
    expect(finalizePalette(presetBase("rose")).muted).toBe("#786362");
    expect(finalizePalette(presetBase("rose")).accentText).toBe("#9b5654");
  });
});

describe("マーカー(--lp-hl)の上の文字(fg)は、どの配色・どのスタイルでも 4.5:1 以上", () => {
  it("5 スタイル × (スタイルの色・プリセット 8 種・お店の色: 仕様の 10 色と極端な色)", () => {
    let n = 0;
    for (const style of LP_STYLE_IDS) {
      const colors = [{ kind: "style" as const }, ...LP_PRESET_IDS.map((id) => ({ kind: "preset" as const, id })), ...[...SPEC_10, ...EXTREMES].map((hex) => ({ kind: "brand" as const, hex }))];
      for (const color of colors) {
        const p = styledColors(style, color);
        expect(contrast(p.fg, HL), `${style} ${JSON.stringify(color)}`).toBeGreaterThanOrEqual(AA);
        n++;
      }
    }
    expect(n).toBe(5 * (1 + 8 + SPEC_10.length + EXTREMES.length));
    expect(resolveTheme({ palette: "linen", font: "style", style: "pop" }).vars["--lp-hl"]).toBe(HL);
  });
});

describe("お店の色: 5 スタイル × 仕様の 10 色 + 黒・白・灰・極端に明るい/暗い色で、条件を割らない", () => {
  it.each([...LP_STYLE_IDS])("%s", (style) => {
    for (const hex of [...SPEC_10, ...EXTREMES]) {
      const p = styledColors(style, { kind: "brand", hex });
      expect(checkPalette(p), `${style} ${hex}`).toEqual([]);
      // 本文の色(fg)・地(bg)はスタイルの基準色のまま(お店の色は本文に使わない)
      const base = styledColors(style, { kind: "style" });
      expect(p.fg).toBe(base.fg);
      expect(p.bg).toBe(base.bg);
    }
  });
  it("色相と明るさを細かく動かした 1000 色以上でも、割らない", () => {
    let n = 0;
    for (const style of LP_STYLE_IDS) {
      const base = styledColors(style, { kind: "style" });
      void base;
      for (let r = 0; r <= 255; r += 51) for (let g = 0; g <= 255; g += 51) for (let b = 0; b <= 255; b += 51) {
        const hex = "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
        const fails = checkPalette(paletteFromBrand(hex, finalizePalette(presetBase(LP_STYLES[style].palette)), LP_STYLES[style].tint));
        expect(fails, `${style} ${hex}`).toEqual([]);
        n++;
      }
    }
    expect(n).toBe(5 * 216);
  });
  it("黄は、ボタンは黄のまま濃い文字、文字用の色(accentText)は暗いオリーブになる。黒・灰は色味を足さない", () => {
    const y = styledColors("natural", { kind: "brand", hex: "#ffd400" });
    expect(y.accentFg).toBe("#161616");
    expect(contrast(y.accentText, y.bg)).toBeGreaterThanOrEqual(AA);
    expect(y.accentText).not.toBe(y.accent);
    const base = styledColors("natural", { kind: "style" });
    expect(styledColors("natural", { kind: "brand", hex: "#000000" }).surface).toBe(base.surface);
    expect(styledColors("natural", { kind: "brand", hex: "#9e9e9e" }).surface).toBe(base.surface);
  });
  it("入力色と実際に使う色: 変わったときだけ changed(UI の「文字が読める濃さに自動で調整しました」)", () => {
    expect(brandAdjusted("#e53935", "natural").changed).toBe(true); // 赤は白い文字で 4.5 に届くよう暗くなる
    expect(brandAdjusted("#161616", "natural")).toEqual({ input: "#161616", used: "#161616", changed: false });
    expect(brandAdjusted("#E53935", "natural").input).toBe("#e53935");
  });
});

describe("リンクの文字色(強調色を文字に使う)", () => {
  it("従来の 5 配色: もともと足りているものは accent のまま、足りないのは rose だけ(暗くして 4.5 以上)", () => {
    for (const id of ["linen", "mono", "sage", "rose", "navy"] as const) {
      const p = LP_PALETTES[id];
      const t = linkTextColor(p);
      expect(contrast(t, p.bg), `${id} bg`).toBeGreaterThanOrEqual(AA);
      expect(contrast(t, p.surface), `${id} surface`).toBeGreaterThanOrEqual(AA);
      expect(t === p.accent, id).toBe(id !== "rose");
    }
  });
  it("legacyLinkVars: 従来方式の rose だけ変数を足す。ほかの配色・新方式は null(何も足さない)", () => {
    expect(legacyLinkVars({ palette: "rose" })).toEqual({ "--lp-accent-text": "#9b5654" });
    for (const id of ["linen", "mono", "sage", "navy"] as const) expect(legacyLinkVars({ palette: id })).toBeNull();
    expect(legacyLinkVars({ palette: "rose", style: "natural" })).toBeNull();
  });
});

describe("保存値の正規化(知らない値・壊れた値は捨てて省略に戻す)", () => {
  const norm = (theme: Record<string, unknown>) => normalizeLpDoc({ v: 1, theme, sections: [] }).theme;
  it("従来のページ(style 無し)は、新しい項目を 1 つも足さない(保存値のキーも変わらない)", () => {
    const t = norm({ palette: "sage", font: "serif", motion: "none", layout: "standard" });
    expect(Object.keys(t).sort()).toEqual(["font", "layout", "motion", "palette", "parallax"]);
    expect(Object.keys(norm({})).sort()).toEqual(["font", "layout", "motion", "palette", "parallax"]);
    expect(norm({ palette: "sage" })).toEqual({ ...DEFAULT_LP_THEME, palette: "sage" });
  });
  it("style: 5 つだけ。知らない値・型違いは捨てる(color・density も捨てる)", () => {
    for (const s of LP_STYLE_IDS) expect(norm({ style: s }).style).toBe(s);
    for (const bad of ["Minimal", "unknown", "", 1, null, true, {}, [], "natural "]) {
      const t = norm({ style: bad, color: { kind: "style" }, density: "tight", font: "style" });
      expect(t.style, String(bad)).toBeUndefined();
      expect(t.color).toBeUndefined();
      expect(t.density).toBeUndefined();
      expect(t.font).toBe("sans"); // スタイルが無いとき font: "style" は使えない
    }
  });
  it("color: style / preset(8 種) / brand(#rrggbb の 7 文字)だけ。壊れた値は省略に戻す", () => {
    expect(norm({ style: "pop", color: { kind: "style" } }).color).toEqual({ kind: "style" });
    for (const id of LP_PRESET_IDS) expect(norm({ style: "pop", color: { kind: "preset", id } }).color).toEqual({ kind: "preset", id });
    expect(norm({ style: "pop", color: { kind: "brand", hex: "#A1b2C3" } }).color).toEqual({ kind: "brand", hex: "#a1b2c3" });
    const bad: unknown[] = [
      { kind: "unknown" },
      { kind: "preset", id: "nope" },
      { kind: "preset" },
      { kind: "brand", hex: "#fff" },
      { kind: "brand", hex: "#ffffffff" },
      { kind: "brand", hex: "ffffff" },
      { kind: "brand", hex: "#ggg000" },
      { kind: "brand", hex: " #ffffff" },
      { kind: "brand", hex: "red" },
      { kind: "brand", hex: 123456 },
      { kind: "brand" },
      "style",
      null,
      1,
      [],
    ];
    for (const c of bad) expect(norm({ style: "pop", color: c }).color, JSON.stringify(c)).toBeUndefined();
  });
  it("color の余計な項目は捨てる(kind の中身だけ残す)", () => {
    expect(norm({ style: "pop", color: { kind: "style", id: "rose", hex: "#ffffff" } }).color).toEqual({ kind: "style" });
    expect(norm({ style: "pop", color: { kind: "preset", id: "rose", hex: "#ffffff" } }).color).toEqual({ kind: "preset", id: "rose" });
  });
  it("density: 3 つだけ", () => {
    for (const d of LP_DENSITY_IDS) expect(norm({ style: "pop", density: d }).density).toBe(d);
    for (const bad of ["dense", "", 3, null, {}]) expect(norm({ style: "pop", density: bad }).density, String(bad)).toBeUndefined();
  });
  it("font: style はスタイルがあるときだけ。sans・serif はそのまま、そのほかは sans", () => {
    expect(norm({ style: "pop", font: "style" }).font).toBe("style");
    expect(norm({ font: "style" }).font).toBe("sans");
    expect(norm({ style: "pop", font: "serif" }).font).toBe("serif");
    expect(norm({ style: "pop", font: "wat" }).font).toBe("sans");
  });
  it("v は 1 のまま・省略した項目はキーごと無い", () => {
    const d = normalizeLpDoc({ v: 1, theme: { style: "bold" }, sections: [] });
    expect(d.v).toBe(1);
    expect("color" in d.theme).toBe(false);
    expect("density" in d.theme).toBe(false);
  });
  it("normalizeStyleFields・normalizeColor・isBrandHex を直接", () => {
    expect(normalizeStyleFields({})).toEqual({});
    expect(normalizeStyleFields({ style: "bold", color: { kind: "brand", hex: "#00ff00" }, density: "airy" })).toEqual({ style: "bold", color: { kind: "brand", hex: "#00ff00" }, density: "airy" });
    expect(normalizeColor(undefined)).toBeUndefined();
    expect(isBrandHex("#00ff00")).toBe(true);
    expect(isBrandHex("#00FF00")).toBe(true);
    expect(isBrandHex("#00ff0")).toBe(false);
  });
  it("保存して読み直しても同じ(正規化は冪等)", () => {
    const once = norm({ style: "classic", color: { kind: "brand", hex: "#ABCDEF" }, density: "tight", font: "style", palette: "navy" });
    expect(norm(once as unknown as Record<string, unknown>)).toEqual(once);
  });
});

describe("トークン(resolveTheme)", () => {
  it("従来方式: これまでと同じ 7 つの色の変数と書体だけ(値は LP_PALETTES のまま = 補正しない)", () => {
    for (const id of Object.keys(LP_PALETTES) as (keyof typeof LP_PALETTES)[]) {
      const look = resolveTheme({ palette: id, font: "sans" });
      expect(look.style).toBeNull();
      expect(look.attrs).toEqual({});
      const p = LP_PALETTES[id];
      expect(look.vars).toEqual({ "--lp-bg": p.bg, "--lp-surface": p.surface, "--lp-fg": p.fg, "--lp-muted": p.muted, "--lp-line": p.line, "--lp-accent": p.accent, "--lp-accent-fg": p.accentFg });
      expect(Object.keys(look.vars)).toEqual(["--lp-bg", "--lp-surface", "--lp-fg", "--lp-muted", "--lp-line", "--lp-accent", "--lp-accent-fg"]);
    }
    expect(resolveTheme({ palette: "linen", font: "serif" }).fontFamily).toContain("Hiragino Mincho");
    expect(resolveTheme({ palette: "linen", font: "sans" }).fontFamily).toContain("Hiragino Sans");
  });
  it("新方式: 仕様 1.3 のトークンがそろう(色 14・書体 7・文字の大きさ 8・字間行間 7・余白 12 ほか)", () => {
    const v = resolveTheme({ palette: "linen", font: "style", style: "natural" }).vars;
    const want = ["bg", "surface", "fg", "muted", "line", "accent", "accent-fg", "accent-text", "accent-soft", "hl", "inv-bg", "inv-fg", "accent-card", "inv-card"].map((k) => `--lp-${k}`);
    for (const k of want) expect(v[k], k).toMatch(/^#[0-9a-f]{6}$/);
    for (const k of ["font-head", "font-body", "font-latin", "fw-head", "fw-body", "fw-strong", "fw-latin", "fs-h1", "fs-h2", "fs-h3", "fs-body-sp", "fs-body-pc", "fs-small", "fs-label", "fs-num", "ls-h1", "ls-h2", "ls-body", "ls-label", "lh-head", "lh-body", "measure", "sec-y-sp", "sec-y-pc", "head-gap-sp", "head-gap-pc", "gap-sp", "gap-pc", "card-pad-sp", "card-pad-pc", "row-pad-sp", "row-pad-pc", "stack-sp", "stack-pc", "wrap-px-sp", "wrap-px-pc", "r-card", "r-btn", "r-img", "r-chip", "bw", "shadow", "btn-h"]) expect(v[`--lp-${k}`], k).toBeTruthy();
    expect(v["--lp-wrap-px-sp"]).toBe("24px");
    expect(v["--lp-wrap-px-pc"]).toBe("40px");
    expect(v["--lp-btn-h"]).toBe("48px");
    expect(v["--lp-measure"]).toBe("40em");
  });
  it("data-lp-* 属性: スタイルごとの見出しの飾り・カード・ボタンの形", () => {
    const a = (s: (typeof LP_STYLE_IDS)[number]) => resolveTheme({ palette: "linen", font: "style", style: s }).attrs;
    expect(a("minimal")).toMatchObject({ "data-lp-style": "minimal", "data-lp-eyebrow": "line", "data-lp-num": "none", "data-lp-rule": "none", "data-lp-align": "center", "data-lp-card": "outline", "data-lp-btnform": "solid-square", "data-lp-label": "upper" });
    expect(a("natural")).toMatchObject({ "data-lp-eyebrow": "italic", "data-lp-num": "plain", "data-lp-card": "fill", "data-lp-btnform": "solid-pill" });
    expect(a("pop")).toMatchObject({ "data-lp-eyebrow": "pill", "data-lp-num": "badge", "data-lp-rule": "marker", "data-lp-card": "pop", "data-lp-btnform": "solid-pill-shadow" });
    expect(a("classic")).toMatchObject({ "data-lp-eyebrow": "kanji", "data-lp-num": "kanji", "data-lp-rule": "double", "data-lp-card": "frame" });
    expect(a("bold")).toMatchObject({ "data-lp-eyebrow": "bar", "data-lp-num": "big", "data-lp-rule": "bar", "data-lp-align": "left", "data-lp-card": "ruled", "data-lp-btnform": "solid-square-bold" });
  });
  it("密度: 省略 = スタイルの既定(ミニマル・和 = ゆったり、ナチュラル・ポップ = 標準、力強い = 詰め)。指定すると余白だけ変わる", () => {
    const y = (style: (typeof LP_STYLE_IDS)[number], density?: (typeof LP_DENSITY_IDS)[number]) => resolveTheme({ palette: "linen", font: "style", style, density }).vars["--lp-sec-y-pc"];
    expect([y("minimal"), y("natural"), y("pop"), y("classic"), y("bold")]).toEqual(["96px", "72px", "72px", "96px", "56px"]);
    expect([y("natural", "tight"), y("natural", "normal"), y("natural", "airy")]).toEqual(["56px", "72px", "96px"]);
    // 余白以外(色・形・書体)は密度で変わらない
    const a = resolveTheme({ palette: "linen", font: "style", style: "pop", density: "tight" }).vars;
    const b = resolveTheme({ palette: "linen", font: "style", style: "pop", density: "airy" }).vars;
    const diff = Object.keys(a).filter((k) => a[k] !== b[k]);
    expect(diff.every((k) => /-(sec-y|head-gap|gap|card-pad|row-pad|stack)-(sp|pc)$/.test(k)), diff.join()).toBe(true);
  });
  it("色の決め方: style = スタイルの既定色 / preset = どのスタイルでも選べる / brand = お店の色", () => {
    const bg = (c?: Parameters<typeof styledColors>[1]) => styledColors("bold", c).bg;
    expect(styledColors("bold", undefined)).toEqual(styledColors("bold", { kind: "style" }));
    expect(styledColors("bold", { kind: "style" })).toEqual(finalizePalette(presetBase("steel")));
    expect(styledColors("bold", { kind: "preset", id: "rose" })).toEqual(finalizePalette(presetBase("rose")));
    expect(bg({ kind: "brand", hex: "#2e7d32" })).toBe(bg()); // お店の色でも地は変わらない
    expect(styledColors("bold", { kind: "brand", hex: "#2e7d32" }).accent).not.toBe(styledColors("bold", undefined).accent);
  });
  it("font: sans・serif のまま style を指定すると、3 役とも端末標準の書体(太さ・字間・大きさはスタイルの値)", () => {
    const v = resolveTheme({ palette: "linen", font: "serif", style: "bold" }).vars;
    expect(v["--lp-font-head"]).toBe(v["--lp-font-body"]);
    expect(v["--lp-font-latin"]).toBe(v["--lp-font-body"]);
    expect(v["--lp-font-body"]).toContain("Hiragino Mincho");
    expect(v["--lp-fw-head"]).toBe("900");
  });
  it("同じ設定は同じ結果(キャッシュしても別の設定を取り違えない)", () => {
    const a = resolveTheme({ palette: "linen", font: "style", style: "pop", color: { kind: "brand", hex: "#e53935" } });
    const b = resolveTheme({ palette: "linen", font: "style", style: "pop", color: { kind: "brand", hex: "#2e7d32" } });
    expect(a.vars["--lp-accent"]).not.toBe(b.vars["--lp-accent"]);
    expect(resolveTheme({ palette: "linen", font: "style", style: "pop", color: { kind: "brand", hex: "#e53935" } })).toBe(a);
  });
});

describe("新しいページの既定と、スタイルを選ぶ操作", () => {
  it("新しく作る空のページ: ナチュラル・スタイルの色・スタイルの書体。保存済みの読み込みの既定(DEFAULT)は従来方式のまま", () => {
    const d = starterDoc(() => "x");
    expect(d.theme).toMatchObject({ style: "natural", color: { kind: "style" }, font: "style", palette: "linen", motion: "subtle", layout: "standard" });
    expect(NEW_PAGE_LP_THEME.style).toBe("natural");
    expect(DEFAULT_LP_THEME.style).toBeUndefined();
    expect(normalizeLpDoc({ v: 1, sections: [] }).theme.style).toBeUndefined();
  });
  const legacy = () => normalizeLpDoc({ v: 1, theme: { palette: "rose", font: "sans" }, sections: [{ id: "a", type: "concept", variant: "center", hidden: false, props: {} }] });
  it("従来方式 → スタイル: 色はスタイルの色、書体はゴシックだったときだけスタイルの書体。内容(props)は変えない", () => {
    const d = legacy();
    const s = setStyle(d, "pop");
    expect(s.theme).toMatchObject({ style: "pop", color: { kind: "style" }, font: "style", palette: "rose" });
    expect(s.sections).toBe(d.sections);
    expect(setStyle(setTheme(d, { font: "serif" }), "pop").theme.font).toBe("serif");
  });
  it("スタイル → スタイル: 色・密度・書体の選びは残る", () => {
    const d = setDensity(setColor(setStyle(legacy(), "pop"), { kind: "brand", hex: "#e53935" }), "tight");
    const e = setStyle(d, "classic");
    expect(e.theme).toMatchObject({ style: "classic", color: { kind: "brand", hex: "#e53935" }, density: "tight", font: "style" });
  });
  it("スタイル → 従来方式(これまでの見た目)に戻せる: style・color・density を外し、書体はゴシック、配色 palette は元のまま", () => {
    const d = legacy();
    const back = setStyle(setDensity(setColor(setStyle(d, "bold"), { kind: "preset", id: "navy" }), "airy"), null);
    expect(back.theme).toEqual(d.theme);
    expect(Object.keys(back.theme)).not.toContain("style");
    expect(Object.keys(back.theme)).not.toContain("color");
    expect(Object.keys(back.theme)).not.toContain("density");
    // 保存して読み直しても同じ
    expect(normalizeLpDoc(JSON.parse(JSON.stringify(back))).theme).toEqual(d.theme);
  });
  it("色・密度はスタイルが無いときは何もしない(従来方式には意味が無い)", () => {
    const d = legacy();
    expect(setColor(d, { kind: "style" })).toBe(d);
    expect(setDensity(d, "tight")).toBe(d);
  });
  it("密度を省略に戻せる(undefined = スタイルの既定)", () => {
    const d = setDensity(setStyle(legacy(), "natural"), "airy");
    const e = setDensity(d, undefined);
    expect("density" in e.theme).toBe(false);
  });
  it("setTheme は undefined の項目を消す(従来の使い方はそのまま)", () => {
    const d = setStyle(legacy(), "pop");
    expect("style" in setTheme(d, { style: undefined }).theme).toBe(false);
    expect(setTheme(d, { palette: "sage" }).theme.palette).toBe("sage");
    expect(setTheme(d, { palette: "sage" }).theme.style).toBe("pop");
  });
});

describe("リンクを使っているか(従来方式のリンクの文字色を足す判断)", () => {
  const doc = (body: string) => normalizeLpDoc({ v: 1, sections: [{ id: "a", type: "concept", variant: "center", hidden: false, props: { heading: "H", body } }] });
  it("リンクがあるときだけ true。太字だけ・記号が無い文章・リンクの形でない文章は false", () => {
    expect(docHasRichLink(doc("[予約](https://example.com/)"))).toBe(true);
    expect(docHasRichLink(doc("**太字**だけ"))).toBe(false);
    expect(docHasRichLink(doc("ふつうの文章"))).toBe(false);
    expect(docHasRichLink(doc("[注](備考)"))).toBe(false);
    expect(docHasRichLink({ sections: [] })).toBe(false);
  });
});

describe("AI の編集は、スタイル・色・密度を壊さない", () => {
  it("AI の案(applyProposal)はセクション 1 つだけを返す。反映は、そのセクションだけを差し替える(editor.tsx と同じ形)ので theme は変わらない。知らない値も書かない", () => {
    const d = setDensity(setColor(setStyle(starterDoc(() => "s"), "classic"), { kind: "brand", hex: "#2e7d32" }), "airy");
    const hero = d.sections.find((s) => s.type === "hero")!;
    const next = applyProposal(hero, { title: "新しい見出し", style: "pop", color: "red", density: "x", theme: { style: "bold" } }, null);
    expect(Object.keys(next).sort()).toEqual(["hidden", "id", "props", "type", "variant"]);
    expect(JSON.stringify(next)).not.toMatch(/"(style|color|density|theme)"/);
    const after = { ...d, sections: d.sections.map((s) => (s.id === next.id ? next : s)) };
    expect(after.theme).toEqual(d.theme);
    expect(normalizeLpDoc(after).theme).toEqual(d.theme);
  });
});
