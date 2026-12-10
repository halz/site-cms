// 色の計算(純関数)。スタイルの配色の補正(finalizePalette)と、お店の色 1 色から配色を決める(paletteFromBrand)、条件の判定(checkPalette)。
// デザイン仕様 1.6・1.7 の参考実装(design/reference/color.mjs)と同じ入力で同じ出力になる(テストで固定: __tests__/style-reference.test.ts)。
// 依存なし。比は WCAG 2.x の相対輝度(AA の通常の文字 = 4.5)

export const INK = "#161616"; // 濃い側の文字色(ボタン上)
export const WHITE = "#ffffff";
export const AA = 4.5;
/** 蛍光マーカー(--lp-hl)の色。ポップの番号の丸・見出しのマーカーの地に使う。上の文字は本文の色(fg)で、4.5:1 以上を保つ(checkPalette) */
export const HL = "#ffd43b";

type Rgb = [number, number, number];
type Triple = [number, number, number];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const hexToRgb = (h: string): Rgb => {
  const s = h.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as Rgb;
};
export const rgbToHex = (rgb: readonly number[]) => "#" + rgb.map((c) => Math.round(clamp01(c) * 255).toString(16).padStart(2, "0")).join("");
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** WCAG 2.x の相対輝度 */
export const luminance = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** コントラスト比(1〜21) */
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function hexToOklab(hex: string): Triple {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function oklabToRgbLin([L, a, b]: Triple): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const inGamut = (rgb: Rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);
const oklchToHex = (L: number, C: number, h: number) => {
  // 色域の外なら、彩度を下げて収める(明度と色相は保つ)
  let c = C;
  for (let i = 0; i < 60; i++) {
    const rgb = oklabToRgbLin([L, c * Math.cos(h), c * Math.sin(h)]);
    if (inGamut(rgb)) return rgbToHex(rgb.map(toGam));
    c *= 0.95;
  }
  return rgbToHex(oklabToRgbLin([L, 0, 0]).map(toGam));
};
export const hexToOklch = (hex: string): Triple => {
  const [L, a, b] = hexToOklab(hex);
  return [L, Math.hypot(a, b), Math.atan2(b, a)];
};
/** OKLab での色の距離(ユークリッド距離。目に見える違いの目安。0.02 未満はほぼ同じ色) */
export const oklabDistance = (a: string, b: string): number => {
  const x = hexToOklab(a);
  const y = hexToOklab(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
/** OKLab での混色。t = b の割合(0〜1) */
export const mix = (a: string, b: string, t: number) => {
  const x = hexToOklab(a);
  const y = hexToOklab(b);
  return rgbToHex(oklabToRgbLin(x.map((v, i) => v + (y[i] - v) * t) as Triple).map(toGam).map((c) => clamp01(c)));
};

/** 配色の 9 つの色(従来の 7 つ + 文字に使う強調色・札の地) */
export type LpColors = {
  bg: string;
  surface: string;
  fg: string;
  muted: string;
  line: string;
  accent: string;
  accentFg: string;
  accentText: string;
  accentSoft: string;
};
/** 補正の前(従来の 7 つ)の配色 */
export type LpBaseColors = Omit<LpColors, "accentText" | "accentSoft">;

/**
 * 「ほぼ無彩色」と見なす色の彩度(OKLCH の C)のしきい値。ふつうは 0.03。
 * 暗い色(L < 0.35)は、同じ彩度でも色味がはっきり見える(濃い紺 #0b1020 は C ≈ 0.02)ので、0.012 にして色味を残す
 */
export const neutralChroma = (L: number): number => (L < 0.35 ? 0.012 : 0.03);

/**
 * お店の色(brand)1 色 + スタイルの基準色(bg・surface・fg・muted。補正済みのもの)から、全体の配色を決める。
 * 文字色(fg・muted)と地(bg)は基準色のまま(お店の色は本文には使わない)なので、どんな色を選んでも本文の読みやすさは変わらない。
 * お店の色が効くのは accent 系と、surface のごく薄い色味だけ
 */
export function paletteFromBrand(brand: string, base: LpColors, tint = 0.08): LpColors {
  const [L, C0, h] = hexToOklch(brand);
  const neutral = C0 < neutralChroma(L); // ほぼ無彩色(黒・灰色)なら色味を付けない
  const C = neutral ? 0 : Math.min(C0, 0.17); // 蛍光色を避ける
  const okFill = (hex: string) => Math.max(contrast(hex, WHITE), contrast(hex, INK)) >= AA;
  // 1. accent(塗りの色): 白か濃い文字のどちらかで 4.5 以上になる、元の明るさに一番近い明るさ
  let accent = oklchToHex(L, C, h);
  if (!okFill(accent)) {
    // 暗くする側(白い文字)と明るくする側(濃い文字)の、必要な変化量を比べる。白い文字のほうを好む(0.08 まで多めに許す)
    const find = (dir: number) => {
      for (let d = 0.005; d < 0.7; d += 0.005) {
        const x = L + dir * d;
        if (x <= 0.05 || x >= 0.98) return null;
        const h2 = oklchToHex(x, C, h);
        if (okFill(h2)) return { d, hex: h2 };
      }
      return null;
    };
    const dk = find(-1);
    const lt = find(+1);
    accent = dk && (!lt || lt.d + 0.08 >= dk.d) ? dk.hex : lt ? lt.hex : (dk?.hex ?? accent);
  }
  const accentFg = contrast(accent, WHITE) >= contrast(accent, INK) ? WHITE : INK;
  // 2. surface: 基準の surface に、お店の色を tint(割合)だけ混ぜる
  const tinted = neutral ? base.surface : mix(base.surface, oklchToHex(0.9, C, h), tint);
  // surface の上でも fg は 7 以上・muted は 4.5 以上を保つ。足りなければ muted を fg に寄せる
  let muted = base.muted;
  for (let t = 0; t < 1 && contrast(muted, tinted) < AA; t += 0.05) muted = mix(base.muted, base.fg, t);
  const surface = contrast(base.fg, tinted) >= 7 ? tinted : base.surface;
  const line = mix(surface, base.fg, 0.14);
  // 3. accentText(accent を文字に使うとき): surface と bg の両方で 4.5 以上になるまで暗くする
  const [aL, aC, aH] = hexToOklch(accent);
  let accentText = accent;
  for (let x = aL; x > 0.2 && Math.min(contrast(accentText, base.bg), contrast(accentText, surface)) < AA; x -= 0.005) accentText = oklchToHex(x, aC, aH);
  // 4. accentSoft: 小さな札・マーカーの地(accent を bg に薄く混ぜる)。その上の文字は accentText
  let accentSoft = mix(base.bg, accent, 0.14);
  for (let t = 0.12; t > 0 && contrast(accentText, accentSoft) < AA; t -= 0.02) accentSoft = mix(base.bg, accent, t);
  return { bg: base.bg, surface, fg: base.fg, muted, line, accent, accentFg, accentText, accentSoft };
}

/** 配色が満たすべき条件(WCAG AA 相当)。割った条件の一覧を返す(空 = 合格) */
export function checkPalette(p: Omit<LpColors, "accentText" | "accentSoft"> & Partial<Pick<LpColors, "accentText" | "accentSoft">>): string[] {
  const fails: string[] = [];
  const need = (name: string, a: string, b: string, min: number) => {
    const c = contrast(a, b);
    if (c < min) fails.push(`${name} ${c.toFixed(2)} < ${min}`);
  };
  need("fg/bg", p.fg, p.bg, 7);
  need("fg/surface", p.fg, p.surface, 7);
  need("fg/hl(マーカーの上の文字)", p.fg, HL, AA);
  need("muted/bg", p.muted, p.bg, AA);
  need("muted/surface", p.muted, p.surface, AA);
  need("accentFg/accent", p.accentFg, p.accent, AA);
  need("accentText/bg", p.accentText ?? p.accent, p.bg, AA);
  need("accentText/surface", p.accentText ?? p.accent, p.surface, AA);
  if (p.accentSoft) need("accentText/accentSoft", p.accentText ?? p.accent, p.accentSoft, AA);
  // 色帯(accent の地)の上の文字は accentFg の不透明 100%(補助文字も薄くしない)。上の accentFg/accent の条件で足りる
  return fails;
}

/**
 * 配色の仕上げ(新方式のすべての配色に通す)。muted を surface の上でも 4.5 以上に補正し、accentText・accentSoft を足す。
 * 従来方式(スタイル未指定の保存済みページ)の配色には通さない = 見た目をそのまま保つ(リンクの文字色だけは、linkTextColor で別に決める)
 */
export function finalizePalette(p: LpBaseColors): LpColors {
  let muted = p.muted;
  for (let t = 0; t < 1 && Math.min(contrast(muted, p.bg), contrast(muted, p.surface)) < AA; t += 0.05) muted = mix(p.muted, p.fg, t);
  const accentText = linkTextColor(p);
  let accentSoft = mix(p.bg, p.accent, 0.14);
  for (let t = 0.12; t > 0 && contrast(accentText, accentSoft) < AA; t -= 0.02) accentSoft = mix(p.bg, p.accent, t);
  return { ...p, muted, accentText, accentSoft };
}

/** 色帯(accent の地)の上に置くカードの地: accent に accentFg を 14% から混ぜ、文字(accentFg)が 4.5 を割るなら混ぜる量を減らす */
export function accentCard(p: Pick<LpColors, "accent" | "accentFg">): string {
  for (let t = 0.14; t > 0; t -= 0.02) {
    const c = mix(p.accent, p.accentFg, t);
    if (contrast(p.accentFg, c) >= 4.5) return c;
  }
  return p.accent;
}

/**
 * 強調色を文字(リンク)に使うときの色。従来方式の配色(補正しない)のリンクにも使う。
 * 地(bg)と面(surface)の両方で 4.5 以上。もともと足りている配色は accent をそのまま返す(= 色が変わらない)
 */
export function linkTextColor(p: Pick<LpColors, "bg" | "surface" | "accent">): string {
  if (Math.min(contrast(p.accent, p.bg), contrast(p.accent, p.surface)) >= AA) return p.accent;
  const [L, C, h] = hexToOklch(p.accent);
  let t = p.accent;
  for (let x = L; x > 0.2 && Math.min(contrast(t, p.bg), contrast(t, p.surface)) < AA; x -= 0.005) t = oklchToHex(x, C, h);
  return t;
}

// ---- 薄い強調色(白・クリーム・薄いピンクなど)の扱い(P5c。design/style-review-p5.md 5.1) ----

/**
 * ボタンに線を足す、ボタン色と地・面の明るさの比(コントラスト)の上限: これ未満のときだけ線を付ける。
 * 3(WCAG 1.4.11 のボタンの外枠)だと色の約半分に線が付き、オレンジなどはっきり見える色にも付くので、1.5 にした(P5c 差し戻し。
 * WCAG 1.4.11 はボタンの外枠そのものまでは求めていない)。色帯を反転にする条件(ACCENT_BAND_MIN = 1.3)は別
 */
export const BTN_SHAPE_MIN = 1.5;
/** 強調色の帯が地と見分けられる最小のコントラスト。これを割ると、色帯は作らず反転の帯(--lp-inv-*)にする */
export const ACCENT_BAND_MIN = 1.3;

/**
 * ボタンの地(accent)が、ページの地(bg)・面(surface)のどちらかに近くて、形が見分けにくいか。
 * 近いときは、ボタンに内側の細い線(--lp-btn-edge-w)を足す。色の選択は止めない・明るさの上限も置かない
 */
export const needsButtonEdge = (p: Pick<LpColors, "accent" | "bg" | "surface">): boolean =>
  contrast(p.accent, p.bg) < BTN_SHAPE_MIN || contrast(p.accent, p.surface) < BTN_SHAPE_MIN;

/** 強調色の帯が地とほぼ同じ色で、帯として見分けられないか(true のとき、帯は反転の色にする) */
export const accentBandIsInverted = (p: Pick<LpColors, "accent" | "bg">): boolean => contrast(p.accent, p.bg) < ACCENT_BAND_MIN;

/**
 * 強調色が白・灰・黒など、色味がほとんど無いか(oklch の彩度 0.02 未満)。true のとき、works の絞り込みで選んだ札の縁は、強調色の文字色(薄い灰)ではなく
 * 文字色(--lp-fg)にする(P8 の前の修正 F8)。色味のある強調色(赤・橙・黄・青など)は、縁も強調色の文字色のまま
 */
export const accentIsNeutral = (p: Pick<LpColors, "accent">): boolean => hexToOklch(p.accent)[1] < 0.02;
