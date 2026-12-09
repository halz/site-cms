// 「数字で見る」の数字の大きさ(段階 2C 後半 = P6b。design/style-review-p5.md 5.6)。
// 「列に収まる大きさ」を、項目の数と幅だけでなく、いちばん長い数字の文字数・単位の字数から決める。短い数字(2・92)は、スタイルの大きさ(--lp-fs-num)のまま、長い数字(1,200・◯,◯◯◯)だけ小さくなる。
// 数字と単位は 1 行に収める(単位が 2 行目に落ちない)。単位の大きさは max(12px, 数字の 0.4 倍)なので、数字が小さくなっても単位は 12px より小さくならない(1 つだけのときは max(20px, 0.36 倍)。下の「単位の下限」)。
//
//   使える幅 A = (枠の幅 − 左右の余白) / 列数 − 列の内側の余白 32px(両側 16px)− 縦の細線 1px − 数字と単位の間隔 4px
//   数字の幅 = 数字の大きさ S × base                  base = 英数字 × k + 全角(em)
//   単位の幅 = 単位の字数 u × max(下限 12px, 0.4 × S)  (単位は 1 字 1em として数える。全角・「%」でも超えない)
//   収まる条件: S × base + u × 12px ≤ A(単位が下限のとき)かつ S × (base + 0.4 × u) ≤ A(単位が 0.4 倍のとき)
//   fit = min( (A − 12px × u) / base , A / (base + 0.4 × u) )        → 数字の大きさ = min(max(--lp-fs-num, 下限), fit)(収まることを、下限より優先する)
//
// ここ(純関数)が決めるのは、base の字数の部分(英数字・全角)と単位の字数、k(書体ごとの実測)。A と min/max は CSS(lp-style.css の lp-stat)が、コンテナの幅(cqw)から計算する。
// 1 つの「数字で見る」の中の数字は、すべて同じ大きさ。その大きさは、全項目それぞれの fit の最小値(いちばん厳しい項目)で決める。
// 項目ごとに「数字の幅」と「単位の字数」が違うと、どの項目がいちばん厳しいかは、幅と書体の k で入れ替わる(単位が 12px で効く狭い幅では、単位の長い項目のほうが厳しい)。
// そこで、他の項目より必ず厳しいことが言える項目(全部の値が他方以上)だけを残し(statCandidates)、CSS が、残した項目それぞれの fit の最小値をとる(最大 4 つ。5 つ以上残るときは、残りを「各値の最大」の 1 項目にまとめる = 安全側)。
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

/**
 * 全角の字の幅(em)。漢字・全角数字・かなは、どの書体でも 1em ちょうど(WIDE_EM)。
 * 記号(◯・○・● など。U+2190〜2BFF)は、書体で違う: macOS の Hiragino は ◯ 0.975em だが、CI の Linux の書体は 1.11em ほどあり、1em で計算すると全角 6 字が列からはみ出した。
 * そこで記号は約 8% の余裕を持たせた SYMBOL_EM(◯ は、既定の文章の数字を伏せる字なので、よく出る)。
 * 実際の幅がこれらの値以下であることは、tests/browser/stat-unit.spec.ts が、その環境の書体で測って確かめる。
 */
export const WIDE_EM = 1;
export const SYMBOL_EM = 1.2;
const isSymbol = (ch: string): boolean => {
  const c = ch.codePointAt(0) ?? 0;
  return c >= 0x2190 && c <= 0x2bff;
};
/** 列の内側の余白(px。両側 16px)・数字と単位の間隔(px。gap-x-1)・単位の大きさの下限(px。1 つだけのときは 20px)・単位の大きさの倍率(数字の大きさに対して) */
export const STAT_PAD = 32;
export const STAT_GAP = 4;
/** 縦の細線(border-l。段の先頭以外の列の左に付く)の太さ(px)。どの列でも付くものとして、使える幅から引く */
export const STAT_BORDER = 1;
export const STAT_UNIT_MIN = 12;
export const STAT_UNIT_MIN_SINGLE = 20;
export const STAT_UNIT_RATIO = 0.4;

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
  /** 単位の字数(1 字 = 1em として数える) */
  unit: number;
};

/** 1 つの数字(と単位)の幅の内訳 */
export function statWidthOf(value: string, unit: string): StatWidth {
  let latin = 0;
  let wide = 0;
  for (const ch of value.trim()) {
    if (ch.charCodeAt(0) < 0x80 || ch === "¥" || ch === "€") latin += latinWeight(ch);
    else wide += isSymbol(ch) ? SYMBOL_EM : WIDE_EM;
  }
  // (小数の足し算の誤差を残さない)
  return { latin, wide: Math.round(wide * 100) / 100, unit: [...unit.trim()].length };
}

/** 数字の幅(em)= 英数字 × k + 全角(単位は含まない) */
export const statBase = (w: StatWidth, k: number): number => w.latin * k + w.wide;

/** 順位の目安(k = 0.55 のときの base)。残した項目を並べる順を決めるだけ(厳しさの判定には使わない) */
const rank = (w: StatWidth): number => statBase(w, 0.55) + w.unit * 0.5;
/** a が b 以上に厳しい(どの幅・どの k でも、a の fit は b の fit 以下): 英数字・全角・単位の字数が、どれも b 以上 */
const atLeast = (a: StatWidth, b: StatWidth): boolean => a.latin >= b.latin && a.wide >= b.wide && a.unit >= b.unit;

/** 厳しさを比べる項目の最大数(CSS の枠の数)。これを超えるときは、残りを「各値の最大」の 1 項目にまとめる */
export const STAT_SLOTS = 4;

/**
 * 並ぶ数字(数字が空の項目は数えない。公開ページに出ない)のうち、共通の大きさを決めるために見る項目。
 * 他の項目に「どの値も以下」で負ける項目は捨てる(fit は 3 つの値のどれについても単調に小さくなるので、捨てた項目は必ず、残した項目より緩い)。
 * 残りは最大 STAT_SLOTS 件(多いときは、後ろをまとめた「各値の最大」の 1 件 = 元のどれより厳しい)。どれも空なら空の配列
 */
export function statCandidates(items: readonly { value: string; unit: string }[]): StatWidth[] {
  const all: StatWidth[] = [];
  for (const it of items) {
    if (it.value.trim()) all.push(statWidthOf(it.value, it.unit));
  }
  const kept = all.filter((w, i) => !all.some((o, j) => j !== i && atLeast(o, w) && (!atLeast(w, o) || j < i)));
  kept.sort((a, b) => rank(b) - rank(a) || b.wide - a.wide || b.latin - a.latin || b.unit - a.unit); // 同点は値で決める(入力の順番によらない)
  if (kept.length <= STAT_SLOTS) return kept;
  const rest = kept.slice(STAT_SLOTS - 1);
  const envelope = { latin: Math.max(...rest.map((w) => w.latin)), wide: Math.max(...rest.map((w) => w.wide)), unit: Math.max(...rest.map((w) => w.unit)) };
  return [...kept.slice(0, STAT_SLOTS - 1), envelope];
}

/**
 * CSS に渡す値: 1 つ目の項目は --lp-stat-latin(英数字の幅 = k の倍数)・--lp-stat-wide(全角の幅 em)・--lp-stat-unit(単位の字数)、
 * 2〜4 つ目は同じ名前に -2・-3・-4 を付ける(無い枠は 1 つ目と同じ扱い)。base(em)= latin × k + wide。k は --lp-num-k(スタイル・書体ごと)
 */
export function statVars(items: readonly { value: string; unit: string }[]): Record<string, number> {
  const cands = statCandidates(items);
  const out: Record<string, number> = {};
  const list = cands.length ? cands : [{ latin: 1, wide: 0, unit: 0 }];
  list.forEach((w, i) => {
    const suffix = i === 0 ? "" : `-${i + 1}`;
    out[`--lp-stat-latin${suffix}`] = round(w.latin);
    out[`--lp-stat-wide${suffix}`] = round(w.wide);
    out[`--lp-stat-unit${suffix}`] = w.unit;
  });
  return out;
}
const round = (n: number) => Math.round(n * 100) / 100;

/** 1 つの項目の fit(px)= min((A − 単位の下限 × 単位の字数) ÷ base, A ÷ (base + 0.4 × 単位の字数))。A = 使える幅(px) */
export function statFitOf(w: StatWidth, avail: number, k: number, unitMin: number = STAT_UNIT_MIN): number {
  const base = statBase(w, k);
  return Math.min((avail - unitMin * w.unit) / base, avail / (base + STAT_UNIT_RATIO * w.unit));
}

/**
 * 数字の大きさ(px)を、幅(コンテナ幅 container・列の数 cols・k)から決める(CSS の計算と同じ式。テスト・報告の表に使う)。
 * w = 項目の幅の内訳(1 つ、または並ぶ項目全部。全部のときは、いちばん厳しい項目で決まる)
 * mode = "pc"(枠 768px 以上。枠は最大 1024px・左右の余白 計 96px)/ "sp"(2 列・左右の余白 計 48px。1 つだけのときは全幅)
 * single = 1 つだけのとき(単位の大きさの下限が 20px)。下限(floor)より、収まること(fit)を優先する
 */
export function statSizePx(opts: { container: number; cols: number; mode: "pc" | "sp"; w: StatWidth | readonly StatWidth[]; k: number; num: number; floor: number; single?: boolean }): number {
  const { container, cols, mode, w, k, num, floor, single = false } = opts;
  const frame = mode === "pc" ? Math.min(container, 1024) - 96 : container - 48;
  const avail = frame / cols - STAT_PAD - STAT_BORDER - STAT_GAP;
  const unitMin = single ? STAT_UNIT_MIN_SINGLE : STAT_UNIT_MIN;
  const ws = Array.isArray(w) ? (w as readonly StatWidth[]) : [w as StatWidth];
  const fit = Math.min(...ws.map((x) => statFitOf(x, avail, k, unitMin)));
  return Math.min(Math.max(num, floor), fit);
}

/** 下限(px): PC の 4 列は 36・スマホの 2 列は 30。英字が Cormorant(ナチュラル・クラシック)は x 高さが小さいので +4。収まることのほうを優先する(CSS: min(max(num, 下限), fit)) */
export const STAT_FLOOR = { pc: 36, sp: 30, cormorantExtra: 4 } as const;
