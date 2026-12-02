// パララックスの背景の写真が、画面にどう切り取られて見えるか(lp-parallax.css の .lp-backdrop-img と同じ計算)。
// 編集画面の「背景の写真」で、PC・スマホに見える範囲を写真の上に枠で出すのに使う。
import type { LpParallax } from "./doc";

export type Size = { w: number; h: number };
/** 写真の幅・高さに対する割合(0〜1)。x・y は左上 */
export type Rect = { x: number; y: number; w: number; h: number };

/**
 * 背景の層は、上へずらす動きの分だけ画面より下に長い(lp-parallax.css の .lp-backdrop-layer の bottom: -120px)。
 * 写真はこの層の大きさに合わせて切り取られる
 */
export const BACKDROP_OVERHANG = 120;

/** 見える範囲を確かめる画面(PC = よくあるノートの画面、スマホ = よくある iPhone の画面) */
export const BACKDROP_SCREENS = {
  pc: { label: "PC", w: 1440, h: 900 },
  sp: { label: "スマホ", w: 390, h: 844 },
} as const;
export type BackdropScreen = keyof typeof BACKDROP_SCREENS;

/**
 * 写真(image)を、枠(frame)に「大きさ zoom の分だけ大きくした上で、枠いっぱいに敷き(object-fit: cover)、focus の点で位置を合わせた」とき、
 * 枠に見える範囲を返す。
 * 写真の幅に対する見える幅 w は「枠いっぱいに敷いたときの見える幅 ÷ 大きさ」、位置は (1 - w) × focus。
 * どの枠の形でも、focus の点は見える範囲の中の同じ割合の場所に来る(だから「必ず見せる点」になる)
 */
export function backdropView(image: Size, frame: Size, p: Pick<LpParallax, "focusX" | "focusY" | "zoom">): Rect {
  if (image.w <= 0 || image.h <= 0 || frame.w <= 0 || frame.h <= 0) return { x: 0, y: 0, w: 1, h: 1 };
  const zoom = Math.max(1, p.zoom / 100);
  // 枠いっぱいに敷いたときの、写真の拡大率(はみ出す側を切り取る)
  const scale = Math.max(frame.w / image.w, frame.h / image.h) * zoom;
  const w = Math.min(1, frame.w / (image.w * scale));
  const h = Math.min(1, frame.h / (image.h * scale));
  return { x: (1 - w) * (p.focusX / 100), y: (1 - h) * (p.focusY / 100), w, h };
}

/**
 * 画面(screen)を開いたときに背景として見える範囲。
 * 背景の層は画面より BACKDROP_OVERHANG だけ長いので、層に見える範囲を出してから、上から画面の高さの分だけを返す(スクロールする前の見え方)
 */
export function backdropScreenView(image: Size, screen: BackdropScreen, p: Pick<LpParallax, "focusX" | "focusY" | "zoom">): Rect {
  const s = BACKDROP_SCREENS[screen];
  const layer = backdropView(image, { w: s.w, h: s.h + BACKDROP_OVERHANG }, p);
  return { ...layer, h: layer.h * (s.h / (s.h + BACKDROP_OVERHANG)) };
}

/** LpRoot に付ける CSS 変数(lp-parallax.css が読む) */
export function parallaxVars(p: LpParallax): Record<string, string> {
  return {
    "--lpp-fx": String(p.focusX / 100),
    "--lpp-fy": String(p.focusY / 100),
    "--lpp-zoom": String(p.zoom / 100),
    "--lpp-card-alpha": `${100 - p.cardClear}%`,
  };
}
