// 「数字で見る」の数字の大きさ(段階 2C 後半 = P6b。design/style-review-p5.md 5.6)。
// 「列に収まる大きさ」を、項目の数と幅だけでなく、いちばん長い数字の文字数から決める。短い数字(2・92)は、スタイルの大きさ(--lp-fs-num)のまま、長い数字(1,200・◯,◯◯◯)だけ小さくなる。
//
//   列の幅 W = (枠の幅 − 左右の余白 − 列ごとの内側の余白 24px × 列数) / 列数
//   数字の幅(em) = 数字の字数 × k + 全角の字数 + 単位の字数 × 0.5          (k = 英字の書体の数字 1 つの幅(em))
//   fit = W / 数字の幅(em)          → 数字の大きさ = min(max(--lp-fs-num, 下限), fit)(収まることを、下限より優先する)
//
// ここ(純関数)が決めるのは「数字の幅(em)」の字数の部分と、k(書体ごとの実測)。W と min/max は CSS(lp-style.css の lp-stat)が、コンテナの幅(cqw)から計算する。
// 従来方式(スタイルなし)の表示は、これまでの大きさのまま(この計算を使わない)。

/**
 * 数字 1 つの幅 k(em。tabular-nums)。実測(tests/browser の測定。Chromium・macOS・web フォントを読み込んだ状態)に、約 4% の余裕を足した値。
 *   Jost 500: 0.575 → 0.60 / Jost 600(ポップ): 0.589 → 0.62 / Cormorant Garamond 500: 0.466 → 0.49 / Oswald 600(力強い): 最大 0.518 → 0.54(数字ごとに幅が違う。いちばん広い数字)
 * 端末の書体(Web フォントを読まないとき): 英字ゴシック(Avenir Next 0.60・Helvetica Neue 0.56・Arial 0.56・Segoe UI 0.55)→ 0.62 /
 *   英字明朝(Hoefler Text 最大 0.60・Times 0.50)→ 0.62 / 英字の縦長(Avenir Next Condensed 0.48・Arial Narrow 0.46)→ 0.50 /
 *   ページ全体の書体が「ゴシック」「明朝」(日本語の端末書体。Hiragino Sans 0.665)→ 0.69
 */
export const NUM_K = {
  web: { minimal: 0.6, natural: 0.49, pop: 0.62, classic: 0.49, bold: 0.54 },
  device: { latinSans: 0.62, latinSerif: 0.62, latinCondensed: 0.5, page: 0.69 },
} as const;

/** 全角の字(◯・全角数字・漢字など)の幅(em)。◯ の実測は 0.975em */
const WIDE_EM = 1;
/** 単位 1 字の幅(em。数字の大きさに対して。単位は数字の 0.4 倍の大きさで、全角でも 0.4em なので、0.5 は余裕を見た値) */
const UNIT_EM = 0.5;

/** 英数字・記号 1 字の幅(「数字 1 つの幅 k」の何倍か)。書体を問わず、いちばん広い値(実測。Oswald の「%」は数字の 1.85 倍) */
function latinWeight(ch: string): number {
  if (ch >= "0" && ch <= "9") return 1;
  if (ch === "," || ch === ".") return 0.5;
  if (ch === "+" || ch === "-" || ch === "~") return 1.1;
  if (ch === "%") return 1.9;
  if (ch === "¥" || ch === "$" || ch === "€") return 1.3;
  if (ch === " ") return 0.4;
  return 1.5; // 英字(M・W など広い字もある)・そのほかの記号
}

export type StatWidth = {
  /** 英数字・記号の幅(k の倍数) */
  latin: number;
  /** 全角の字の幅(em) */
  wide: number;
  /** 単位の幅(em) */
  unit: number;
};

/** 1 つの数字(と単位)の幅の内訳 */
export function statWidthOf(value: string, unit: string): StatWidth {
  let latin = 0;
  let wide = 0;
  for (const ch of value.trim()) {
    if (ch.charCodeAt(0) < 0x80 || ch === "¥" || ch === "€") latin += latinWeight(ch);
    else wide += WIDE_EM;
  }
  return { latin, wide, unit: [...unit.trim()].length * UNIT_EM };
}

/** 幅(em)= 英数字 × k + 全角 + 単位 */
export const statEm = (w: StatWidth, k: number): number => w.latin * k + w.wide + w.unit;

/**
 * 並ぶ数字のうち、いちばん幅が広いもの(基準の k = 0.55 で比べる。書体で k が変わっても、全角の混じる数字でない限り順位は同じ)。
 * 数字が空の項目は数えない(公開ページに出ない)。どれも空なら null
 */
export function widestStat(items: readonly { value: string; unit: string }[]): StatWidth | null {
  let best: StatWidth | null = null;
  for (const it of items) {
    if (!it.value.trim()) continue;
    const w = statWidthOf(it.value, it.unit);
    if (!best || statEm(w, 0.55) > statEm(best, 0.55)) best = w;
  }
  return best;
}

/** CSS に渡す値: --lp-stat-latin(英数字の幅 = k の倍数)・--lp-stat-extra(全角 + 単位の幅 em)。幅(em)= latin × k + extra。k は --lp-num-k(スタイル・書体ごと) */
export function statVars(items: readonly { value: string; unit: string }[]): { "--lp-stat-latin": number; "--lp-stat-extra": number } {
  const w = widestStat(items) ?? { latin: 1, wide: 0, unit: 0 };
  return { "--lp-stat-latin": round(w.latin), "--lp-stat-extra": round(w.wide + w.unit) };
}
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * 数字の大きさ(px)を、幅(コンテナ幅 container・列の数 cols・k)から決める(CSS の計算と同じ式。テスト・報告の表に使う)。
 * mode = "pc"(枠 768px 以上。枠は最大 1024px・左右の余白 計 96px)/ "sp"(2 列・左右の余白 計 48px。1 つだけのときは全幅)
 * 下限(floor)より、収まること(fit)を優先する
 */
export function statSizePx(opts: { container: number; cols: number; mode: "pc" | "sp"; w: StatWidth; k: number; num: number; floor: number }): number {
  const { container, cols, mode, w, k, num, floor } = opts;
  const frame = mode === "pc" ? Math.min(container, 1024) - 96 : container - 48;
  const fit = (frame / cols - 24) / statEm(w, k);
  return Math.min(Math.max(num, floor), fit);
}

/** 下限(px): PC の 4 列は 36・スマホの 2 列は 30。英字が Cormorant(ナチュラル・クラシック)は x 高さが小さいので +4。収まることのほうを優先する(CSS: min(max(num, 下限), fit)) */
export const STAT_FLOOR = { pc: 36, sp: 30, cormorantExtra: 4 } as const;
