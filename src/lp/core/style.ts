// スタイル(見た目の一括切り替え)。デザイン仕様 1 章(design/design-spec.md)・値の正本は design/tokens.json。DB・画面には触らない純関数。
// ページの設定(LpTheme)に省略可能な style / color / density を足し、そこから CSS 変数(トークン)と data-* 属性を決める。
//   style が無い保存済みページ = 従来方式: 配色は palette、書体は font、余白・文字の大きさは今のコードの値のまま(補正も通さない = 見た目を変えない)
//   style がある = 新方式: トークンはスタイルから決まる。色は color(style = そのスタイルの既定色 / preset = 8 種から / brand = お店の色 1 色)
// 書体: スタイルが決める役割(明朝・ゴシック・丸ゴシック・英字)に合う端末標準の並びが基本。書体が「スタイルの書体」のときは、
// その並びの先頭に Web フォントの名前を足す(読み込むフォントと、読み込まない役割は fonts.ts)

import type { LpFontId } from "./doc";
import { NUM_K, STAT_FLOOR } from "./stat-fit";
import { accentBandIsInverted, accentCard, accentIsNeutral, type LpBaseColors, type LpColors, finalizePalette, HL, linkTextColor, mix, needsButtonEdge, paletteFromBrand } from "./color";
import { LP_FONTS, LP_PALETTES, type LpPaletteId } from "./palette";
import { lpWebFontCssHref, lpWebPlan } from "./fonts";

// ---- 型 ----

export const LP_STYLE_IDS = ["minimal", "natural", "pop", "classic", "bold"] as const;
export type LpStyleId = (typeof LP_STYLE_IDS)[number];
export const LP_DENSITY_IDS = ["tight", "normal", "airy"] as const;
export type LpDensity = (typeof LP_DENSITY_IDS)[number];

/** 配色のプリセット 8 種: 従来の 5 種 + スタイルの標準色の 3 種 */
export const LP_PRESET_IDS = ["linen", "mono", "sage", "rose", "navy", "cream", "washi", "steel"] as const;
export type LpPresetId = (typeof LP_PRESET_IDS)[number];

/** 色の決め方。style = そのスタイルの既定の色 / preset = プリセット 8 種 / brand = お店の色(#rrggbb)1 色から決める */
export type LpColor = { kind: "style" } | { kind: "preset"; id: LpPresetId } | { kind: "brand"; hex: string };

/** ページの設定のうち、スタイルが読む部分 */
export type LpThemeInput = { palette: LpPaletteId; font: LpFontId; style?: LpStyleId; color?: LpColor; density?: LpDensity };

// ---- 配色(プリセット 8 種。補正の前の値) ----

export type LpPresetPalette = LpBaseColors & { label: string };

export const LP_PRESETS: Record<LpPresetId, LpPresetPalette> = {
  // 従来の 5 種(doc.ts の LP_PALETTES と同じ値。従来方式では補正しない)
  ...LP_PALETTES,
  // 新しい 3 種(スタイルの標準色)
  cream: { label: "クリーム（黄みの生成り × 朱）", bg: "#fffaf0", surface: "#ffefc9", fg: "#2a2118", muted: "#6a5a46", line: "#f1dca6", accent: "#c2410c", accentFg: "#ffffff" },
  washi: { label: "和紙（生成り × 臙脂）", bg: "#f5efe3", surface: "#ebe2d0", fg: "#2a2420", muted: "#6a5e50", line: "#d8cbb2", accent: "#8a2a25", accentFg: "#ffffff" },
  steel: { label: "スチール（白 × 灰 × 赤）", bg: "#ffffff", surface: "#eef0f3", fg: "#111418", muted: "#4a5360", line: "#cfd5dd", accent: "#b3261e", accentFg: "#ffffff" },
};

/** プリセットの色(ラベルを除く 7 つ。補正の前) */
export function presetBase(id: LpPresetId): LpBaseColors {
  const { label: _label, ...base } = LP_PRESETS[id];
  void _label;
  return base;
}

// ---- 余白の密度(3 段階)。[SP, PC] = 枠の幅 767px 以下 / 768px 以上(コンテナクエリの @3xl)。単位は px ----

export type LpDensityValues = { label: string; secY: [number, number]; headGap: [number, number]; gap: [number, number]; cardPad: [number, number]; rowPad: [number, number]; stack: [number, number] };
export const LP_DENSITIES: Record<LpDensity, LpDensityValues> = {
  tight: { label: "詰め", secY: [40, 56], headGap: [20, 28], gap: [12, 16], cardPad: [16, 20], rowPad: [10, 12], stack: [12, 16] },
  normal: { label: "標準", secY: [52, 72], headGap: [24, 36], gap: [16, 24], cardPad: [20, 28], rowPad: [14, 18], stack: [16, 20] },
  airy: { label: "ゆったり", secY: [64, 96], headGap: [28, 44], gap: [20, 28], cardPad: [24, 32], rowPad: [16, 22], stack: [20, 28] },
};

// ---- 書体 ----

/**
 * 書体の役割。スタイルが決めるのは役割(明朝・ゴシック・丸ゴシック・英字の 3 種)で、いまは役割に合う端末標準の並びを使う。
 * web = そのスタイルが使う Web フォントの名前。fonts.ts の LP_WEB_PLAN にある役割だけを読み込み、読み込む役割だけ、この名前を並びの先頭に足す
 */
export type LpFontRole = "gothic" | "mincho" | "maru" | "latinSans" | "latinSerif" | "latinCondensed";

const GOTHIC = LP_FONTS.sans.stack;
const MINCHO = LP_FONTS.serif.stack;
export const LP_FONT_ROLE_STACKS: Record<LpFontRole, string> = {
  gothic: GOTHIC,
  mincho: MINCHO,
  maru: `"Hiragino Maru Gothic ProN", ${GOTHIC}`,
  latinSans: `"Avenir Next", Avenir, "Helvetica Neue", "Segoe UI", Arial, ${GOTHIC}`,
  latinSerif: `Garamond, "Hoefler Text", "Times New Roman", ${MINCHO}`,
  latinCondensed: `"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", Arial, ${GOTHIC}`,
};

/** 並び = [Web フォントの名前(あれば。P5b)] + 役割の端末標準の並び */
export function fontStack(role: LpFontRole, web?: string | null): string {
  return web ? `"${web}", ${LP_FONT_ROLE_STACKS[role]}` : LP_FONT_ROLE_STACKS[role];
}

// ---- 5 系統の値 ----

export type LpStyleDef = {
  label: string;
  /** 一言(スタイルを選ぶ画面に出す) */
  hint: string;
  /** 既定の配色(color が style のとき)・お店の色の基準色 */
  palette: LpPresetId;
  /** お店の色の薄い面(surface)への混ぜ具合 */
  tint: number;
  density: LpDensity;
  fonts: { head: LpFontRole; body: LpFontRole; latin: LpFontRole };
  /** Web フォントの名前(読み込むのは fonts.ts の LP_WEB_PLAN にある役割だけ) */
  web: { head: string; body: string; latin: string };
  weight: { head: number; body: number; strong: number; latin: number };
  size: { h1: string; h2: string; h3: string; body: [string, string]; small: string; label: string; num: string };
  track: { h1: string; h2: string; body: string; label: string };
  lh: { head: number; body: number };
  radius: { card: number; btn: number; img: number; chip: number };
  border: number;
  shadow: string;
  deco: { eyebrow: string; number: string; rule: string; headAlign: "center" | "left"; labelCase: "upper" | "none"; cardStyle: string; btnStyle: string };
};

export const LP_STYLES: Record<LpStyleId, LpStyleDef> = {
  minimal: {
    label: "ミニマル",
    hint: "白と黒に近い面、細い字、角がない。写真と余白で見せる",
    palette: "mono",
    tint: 0.03,
    density: "airy",
    fonts: { head: "gothic", body: "gothic", latin: "latinSans" },
    web: { head: "Zen Kaku Gothic New", body: "Noto Sans JP", latin: "Jost" },
    weight: { head: 500, body: 400, strong: 700, latin: 500 },
    size: { h1: "clamp(28px,6cqw,48px)", h2: "clamp(20px,3.6cqw,28px)", h3: "16px", body: ["15px", "16px"], small: "13px", label: "12px", num: "clamp(36px,8cqw,64px)" },
    track: { h1: "0.08em", h2: "0.12em", body: "0.04em", label: "0.28em" },
    lh: { head: 1.45, body: 1.9 },
    radius: { card: 2, btn: 0, img: 0, chip: 0 },
    border: 1,
    shadow: "none",
    deco: { eyebrow: "line", number: "none", rule: "none", headAlign: "center", labelCase: "upper", cardStyle: "outline", btnStyle: "solid-square" },
  },
  natural: {
    label: "ナチュラル",
    hint: "生成りの地、明朝の見出し、角が丸い塗りのカード",
    palette: "linen",
    tint: 0.08,
    density: "normal",
    fonts: { head: "mincho", body: "gothic", latin: "latinSerif" },
    web: { head: "Shippori Mincho", body: "Noto Sans JP", latin: "Cormorant Garamond" },
    weight: { head: 500, body: 400, strong: 700, latin: 500 },
    size: { h1: "clamp(28px,6.4cqw,52px)", h2: "clamp(22px,4cqw,32px)", h3: "17px", body: ["15px", "16px"], small: "13px", label: "13px", num: "clamp(36px,8cqw,64px)" },
    track: { h1: "0.06em", h2: "0.08em", body: "0.03em", label: "0.16em" },
    lh: { head: 1.45, body: 1.9 },
    radius: { card: 14, btn: 999, img: 14, chip: 999 },
    border: 0,
    shadow: "none",
    deco: { eyebrow: "italic", number: "plain", rule: "none", headAlign: "center", labelCase: "none", cardStyle: "fill", btnStyle: "solid-pill" },
  },
  pop: {
    label: "親しみ・ポップ",
    hint: "丸ゴシック、太い枠とずらした影、マーカー。見出しが大きい",
    palette: "cream",
    tint: 0.14,
    density: "normal",
    fonts: { head: "maru", body: "maru", latin: "latinSans" },
    web: { head: "Zen Maru Gothic", body: "Zen Maru Gothic", latin: "Jost" },
    weight: { head: 700, body: 500, strong: 700, latin: 600 },
    size: { h1: "clamp(32px,8cqw,64px)", h2: "clamp(26px,5.2cqw,40px)", h3: "18px", body: ["15px", "16px"], small: "13px", label: "12px", num: "clamp(36px,8cqw,64px)" },
    track: { h1: "0.02em", h2: "0.02em", body: "0.02em", label: "0.1em" },
    lh: { head: 1.35, body: 1.85 },
    radius: { card: 24, btn: 999, img: 24, chip: 999 },
    border: 2,
    shadow: "4px 4px 0 var(--lp-line)",
    deco: { eyebrow: "pill", number: "badge", rule: "marker", headAlign: "center", labelCase: "none", cardStyle: "pop", btnStyle: "solid-pill-shadow" },
  },
  classic: {
    label: "和・クラシック",
    hint: "明朝、二重線、漢数字の番号。行間が広く、角がない",
    palette: "washi",
    tint: 0.08,
    density: "airy",
    fonts: { head: "mincho", body: "mincho", latin: "latinSerif" },
    web: { head: "Zen Old Mincho", body: "Shippori Mincho", latin: "Cormorant Garamond" },
    weight: { head: 700, body: 400, strong: 600, latin: 500 },
    size: { h1: "clamp(26px,5cqw,40px)", h2: "clamp(22px,4cqw,30px)", h3: "17px", body: ["15px", "16px"], small: "13px", label: "13px", num: "clamp(36px,8cqw,64px)" },
    track: { h1: "0.1em", h2: "0.14em", body: "0.05em", label: "0.2em" },
    lh: { head: 1.5, body: 2.0 },
    radius: { card: 0, btn: 2, img: 0, chip: 0 },
    border: 1,
    shadow: "none",
    deco: { eyebrow: "kanji", number: "kanji", rule: "double", headAlign: "center", labelCase: "none", cardStyle: "frame", btnStyle: "solid-square" },
  },
  bold: {
    label: "力強い・カタログ",
    hint: "太いゴシック、左寄せ、上に太線のカード。余白は詰めて情報を多く",
    palette: "steel",
    tint: 0.05,
    density: "tight",
    fonts: { head: "gothic", body: "gothic", latin: "latinCondensed" },
    web: { head: "Noto Sans JP", body: "Noto Sans JP", latin: "Oswald" },
    weight: { head: 900, body: 400, strong: 700, latin: 600 },
    size: { h1: "clamp(30px,7cqw,56px)", h2: "clamp(24px,5cqw,40px)", h3: "17px", body: ["14px", "15px"], small: "12px", label: "12px", num: "clamp(34px,6.4cqw,56px)" },
    track: { h1: "0em", h2: "0.01em", body: "0.02em", label: "0.12em" },
    lh: { head: 1.3, body: 1.8 },
    radius: { card: 4, btn: 4, img: 4, chip: 2 },
    border: 1,
    shadow: "none",
    deco: { eyebrow: "bar", number: "big", rule: "bar", headAlign: "left", labelCase: "upper", cardStyle: "ruled", btnStyle: "solid-square-bold" },
  },
};

// ---- 保存値の正規化 ----

const isStyleId = (v: unknown): v is LpStyleId => typeof v === "string" && (LP_STYLE_IDS as readonly string[]).includes(v);
const isDensity = (v: unknown): v is LpDensity => typeof v === "string" && (LP_DENSITY_IDS as readonly string[]).includes(v);
const isPresetId = (v: unknown): v is LpPresetId => typeof v === "string" && (LP_PRESET_IDS as readonly string[]).includes(v);
/** お店の色: #rrggbb の 7 文字だけ(3 桁・8 桁・色名・空白つきは受けない) */
export const isBrandHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

export function normalizeColor(v: unknown): LpColor | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const o = v as Record<string, unknown>;
  if (o.kind === "style") return { kind: "style" };
  if (o.kind === "preset" && isPresetId(o.id)) return { kind: "preset", id: o.id };
  if (o.kind === "brand" && isBrandHex(o.hex)) return { kind: "brand", hex: o.hex.toLowerCase() };
  return undefined;
}

/**
 * 保存値のうち、スタイルの 3 項目を読む。知らない値・壊れた値は捨てて「省略」に戻す。
 * style が無いときは color・density も捨てる(従来方式には意味が無い)。省略した項目は、キーごと無い(従来のページの保存値を 1 バイトも変えない)
 */
export function normalizeStyleFields(theme: Record<string, unknown>): { style?: LpStyleId; color?: LpColor; density?: LpDensity } {
  if (!isStyleId(theme.style)) return {};
  const color = normalizeColor(theme.color);
  return { style: theme.style, ...(color ? { color } : {}), ...(isDensity(theme.density) ? { density: theme.density } : {}) };
}

/** 書体: sans・serif は従来どおり、style はスタイルがあるときだけ(従来方式で style だったら sans に戻す) */
export function normalizeFont(font: unknown, styled: boolean): LpFontId {
  if (font === "serif") return "serif";
  if (font === "style" && styled) return "style";
  return "sans";
}

// ---- 配色を決める ----

/** 新方式の配色(補正済み)。color が無い・style のときは、そのスタイルの既定色 */
export function styledColors(style: LpStyleId, color: LpColor | undefined): LpColors {
  const def = LP_STYLES[style];
  if (color?.kind === "preset") return finalizePalette(presetBase(color.id));
  const base = finalizePalette(presetBase(def.palette));
  if (color?.kind === "brand") return paletteFromBrand(color.hex, base, def.tint);
  return base;
}

/** 配色を決めた結果(色の決め方 → 実際に使う色)。UI が「入力色」と「実際に使う色」を並べるのに使う */
export function brandAdjusted(hex: string, style: LpStyleId): { input: string; used: string; changed: boolean } {
  const used = paletteFromBrand(hex, finalizePalette(presetBase(LP_STYLES[style].palette)), LP_STYLES[style].tint).accent;
  return { input: hex.toLowerCase(), used, changed: used !== hex.toLowerCase() };
}

// ---- トークン ----

export type LpThemeLook = {
  /** null = 従来方式 */
  style: LpStyleId | null;
  /** 画面が使う配色。従来方式は補正前の 7 つ(accentText = accent、accentSoft = surface。使われない) */
  colors: LpColors;
  /** CSS 変数(--lp-*)。従来方式は従来の 7 つだけ */
  vars: Record<string, string>;
  /** ルートの data-lp-* 属性。従来方式は空 */
  attrs: Record<string, string>;
  /** ルートの font-family */
  fontFamily: string;
  /** 読み込む Web フォントの CSS(公開パス)。Web フォントを使わないページ(従来方式・書体がゴシック/明朝)は null */
  webCss: string | null;
};

const px = (n: number) => `${n}px`;

/** 薄い強調色のとき、ボタンに足す内側の線の太さ(px。design/style-review-p5.md 5.1)。ポップ・力強いは 2px、ほかは 1.5px */
export const BTN_EDGE_W: Record<LpStyleId, number> = { minimal: 1.5, natural: 1.5, pop: 2, classic: 1.5, bold: 2 };

/** 5 系統 × 色 × 密度 × 書体 → CSS 変数(design/reference/css.mjs の tokenVars と同じキー・同じ順) */
export function styleVars(style: LpStyleId, colors: LpColors, density: LpDensity, font: LpFontId): Record<string, string> {
  const s = LP_STYLES[style];
  const d = LP_DENSITIES[density];
  const stacks =
    font === "sans" || font === "serif"
      ? { head: LP_FONTS[font].stack, body: LP_FONTS[font].stack, latin: LP_FONTS[font].stack }
      : (() => {
          const plan = lpWebPlan(style, font) ?? {};
          return {
            head: fontStack(s.fonts.head, plan.head && s.web.head),
            body: fontStack(s.fonts.body, plan.body && s.web.body),
            latin: fontStack(s.fonts.latin, plan.latin && s.web.latin),
          };
        })();
  // 「数字で見る」の数字の大きさ(core/stat-fit.ts): 英字の書体の数字 1 つの幅 k と、下限(英字が Cormorant のスタイルは +4px)
  const webLatin = font !== "sans" && font !== "serif" && Boolean((lpWebPlan(style, font) ?? {}).latin);
  const numK = font === "sans" || font === "serif" ? NUM_K.device.page : webLatin ? NUM_K.web[style] : NUM_K.device[s.fonts.latin as "latinSans" | "latinSerif" | "latinCondensed"];
  const cormorant = s.web.latin === "Cormorant Garamond" ? STAT_FLOOR.cormorantExtra : 0;
  return {
    "--lp-bg": colors.bg,
    "--lp-surface": colors.surface,
    "--lp-fg": colors.fg,
    "--lp-muted": colors.muted,
    "--lp-line": colors.line,
    "--lp-accent": colors.accent,
    "--lp-accent-fg": colors.accentFg,
    "--lp-accent-text": colors.accentText,
    "--lp-accent-soft": colors.accentSoft,
    "--lp-hl": HL,
    "--lp-inv-bg": colors.fg,
    "--lp-inv-fg": colors.bg,
    "--lp-accent-card": accentCard(colors),
    // 薄い強調色のとき、ボタンに足す内側の線(P5c。5.1)。足りるとき(濃い色)は 0px = 何も描かない
    "--lp-btn-edge-w": needsButtonEdge(colors) ? `${BTN_EDGE_W[style]}px` : "0px",
    "--lp-btn-edge": colors.accentText,
    "--lp-inv-card": mix(colors.fg, colors.bg, 0.1),
    "--lp-font-head": stacks.head,
    "--lp-font-body": stacks.body,
    "--lp-font-latin": stacks.latin,
    "--lp-fw-head": String(s.weight.head),
    "--lp-fw-body": String(s.weight.body),
    "--lp-fw-strong": String(s.weight.strong),
    "--lp-fw-latin": String(s.weight.latin),
    "--lp-fs-h1": s.size.h1,
    "--lp-fs-h2": s.size.h2,
    "--lp-fs-h3": s.size.h3,
    "--lp-fs-body-sp": s.size.body[0],
    "--lp-fs-body-pc": s.size.body[1],
    "--lp-fs-small": s.size.small,
    "--lp-fs-label": s.size.label,
    "--lp-fs-num": s.size.num,
    "--lp-num-k": String(numK),
    // 「数字で見る」の大きな数字の字形: 英字が Cormorant(Web フォントを読むナチュラル・クラシック)は、高さのそろう数字(lining)。ほかは、これまでどおり桁をそろえる数字だけ
    "--lp-num-fig": webLatin && cormorant ? "lining-nums tabular-nums" : "tabular-nums",
    "--lp-stat-floor-pc": px(STAT_FLOOR.pc + cormorant),
    "--lp-stat-floor-sp": px(STAT_FLOOR.sp + cormorant),
    "--lp-ls-h1": s.track.h1,
    "--lp-ls-h2": s.track.h2,
    "--lp-ls-body": s.track.body,
    "--lp-ls-label": s.track.label,
    "--lp-lh-head": String(s.lh.head),
    "--lp-lh-body": String(s.lh.body),
    "--lp-measure": "40em",
    "--lp-sec-y-sp": px(d.secY[0]),
    "--lp-sec-y-pc": px(d.secY[1]),
    "--lp-head-gap-sp": px(d.headGap[0]),
    "--lp-head-gap-pc": px(d.headGap[1]),
    "--lp-gap-sp": px(d.gap[0]),
    "--lp-gap-pc": px(d.gap[1]),
    "--lp-card-pad-sp": px(d.cardPad[0]),
    "--lp-card-pad-pc": px(d.cardPad[1]),
    "--lp-row-pad-sp": px(d.rowPad[0]),
    "--lp-row-pad-pc": px(d.rowPad[1]),
    "--lp-stack-sp": px(d.stack[0]),
    "--lp-stack-pc": px(d.stack[1]),
    "--lp-r-card": px(s.radius.card),
    "--lp-r-btn": px(s.radius.btn),
    "--lp-r-img": px(s.radius.img),
    "--lp-r-chip": px(s.radius.chip),
    "--lp-bw": px(s.border),
    "--lp-shadow": s.shadow,
    "--lp-wrap-px-sp": "24px",
    "--lp-wrap-px-pc": "40px",
    "--lp-btn-h": "48px",
  };
}

/** ルートに付ける data-lp-* 属性(見出し・番号・カード・ボタンの形)。名前は既存(data-lp-motion など)にそろえて data-lp- を付ける */
export function styleAttrs(style: LpStyleId, density: LpDensity, webFont = false): Record<string, string> {
  const { deco } = LP_STYLES[style];
  return {
    "data-lp-style": style,
    // Web フォントを読み込むページだけ。見出しの太字(ボタンなど)を、読み込んだ 1 本の太さで出す(lp-style.css の font-synthesis-weight)
    ...(webFont ? { "data-lp-webfont": "" } : null),
    "data-lp-density": density,
    "data-lp-eyebrow": deco.eyebrow,
    "data-lp-num": deco.number,
    "data-lp-rule": deco.rule,
    "data-lp-align": deco.headAlign,
    "data-lp-card": deco.cardStyle,
    "data-lp-btnform": deco.btnStyle,
    "data-lp-label": deco.labelCase,
  };
}

/**
 * 配色で決まる data-lp-* 属性(ルート)。薄い強調色のときだけ付く(濃い色・スタイルの標準色は何も足さない)。
 * data-lp-edge = ボタンに内側の線を描く(--lp-btn-edge-w が 0 より大きい)/ data-lp-accent-band="inv" = 色帯は強調色でなく反転の色(--lp-inv-*)で描く /
 * data-lp-neutral = 強調色が白・灰・黒など色味のない色(works の選んだ札の縁を文字色にする。P8 の前の修正 F8)
 */
export function colorAttrs(colors: LpColors): Record<string, string> {
  return {
    ...(needsButtonEdge(colors) ? { "data-lp-edge": "" } : null),
    ...(accentBandIsInverted(colors) ? { "data-lp-accent-band": "inv" } : null),
    ...(accentIsNeutral(colors) ? { "data-lp-neutral": "" } : null),
  };
}

const LEGACY_KEYS = ["bg", "surface", "fg", "muted", "line", "accent", "accentFg"] as const;
const cache = new Map<string, LpThemeLook>();

/**
 * ページの設定から、描くのに要るもの(配色・CSS 変数・data-* 属性・書体)を決める。同じ設定は同じ結果(キャッシュする)。
 * 従来方式(style が無い)は、これまでと同じ 7 つの変数と書体だけ
 */
export function resolveTheme(theme: LpThemeInput): LpThemeLook {
  const key = JSON.stringify([theme.palette, theme.font, theme.style ?? null, theme.color ?? null, theme.density ?? null]);
  const hit = cache.get(key);
  if (hit) return hit;
  let look: LpThemeLook;
  if (!theme.style) {
    const p = LP_PALETTES[theme.palette];
    const vars: Record<string, string> = {};
    for (const k of LEGACY_KEYS) vars[`--lp-${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}`] = p[k];
    look = { style: null, colors: { ...p, accentText: p.accent, accentSoft: p.surface }, vars, attrs: {}, webCss: null, fontFamily: LP_FONTS[theme.font === "serif" ? "serif" : "sans"].stack };
  } else {
    const density = theme.density ?? LP_STYLES[theme.style].density;
    const colors = styledColors(theme.style, theme.color);
    const vars = styleVars(theme.style, colors, density, theme.font);
    const webCss = lpWebPlan(theme.style, theme.font) ? lpWebFontCssHref(theme.style) : null;
    look = { style: theme.style, colors, vars, attrs: { ...styleAttrs(theme.style, density, webCss !== null), ...colorAttrs(colors) }, webCss, fontFamily: vars["--lp-font-body"] };
  }
  if (cache.size > 200) cache.clear();
  cache.set(key, look);
  return look;
}

/**
 * 従来方式のページで、リンクの文字色(強調色)を足す変数。配色のもともとの強調色が地・面の両方で 4.5:1 に足りないとき(ローズ)だけ値を返す。
 * 足りている配色(ほかの 4 つ)・新方式は null(出力に何も足さない)
 */
export function legacyLinkVars(theme: Pick<LpThemeInput, "palette" | "style">): Record<string, string> | null {
  if (theme.style) return null;
  const p = LP_PALETTES[theme.palette];
  const t = linkTextColor(p);
  return t === p.accent ? null : { "--lp-accent-text": t };
}

/** 画面の外(ページの背景など)で使う、ページの地の色 */
export const themeBackground = (theme: LpThemeInput): string => resolveTheme(theme).colors.bg;
