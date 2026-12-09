// お店の色を自動で直したときの「理由」(P5c。design/style-review-p5.md 5.2)。純関数(画面の部品に依存しない)。
// 入力した色(brand)と、実際に使う配色(paletteFromBrand の結果)を比べて、直した理由の記号(最大 2 つ)と、その文言を返す。
// 画面(editor/style-panel.tsx)は、この文言を role=status の領域に出す
import { hexToOklch, type LpColors, needsButtonEdge, neutralChroma, oklabDistance } from "./color";
import { type LpStyleId, styledColors } from "./style";

/** 理由の記号 */
export type LpColorReason = "edge" | "dark" | "light" | "chroma" | "gray" | "white" | "text";

/** 理由の文言(やさしい日本語。デザイン 5.2 の表のとおり) */
export const LP_COLOR_REASON_TEXT: Record<LpColorReason, string> = {
  dark: "ボタンの白い文字が読めるように、色を少し濃くしました。",
  light: "ボタンの黒い文字が読めるように、色を少し明るくしました。",
  chroma: "色があざやかすぎて目が疲れるので、少しやわらげました。",
  gray: "黒・灰色に近い色なので、色味のない白黒のデザインにしました。",
  // 入力した色が明るい(L ≥ WHITE_L)ときの言い分け。クリームや薄い水色に「黒・灰色」は合わない
  white: "白に近い色なので、色味のない白黒のデザインにしました。",
  // 地と近い色なら、明るい色にも暗い色(暗い地に暗い色)にも当たるので、色の明るさには触れない
  edge: "背景と近い色なので、ボタンに細い線を付けました。",
  text: "見出しや英字の文字は、読みやすいように少し濃い色で表示します。ボタンはお選びの色のままです。",
};

/**
 * text の短い文。ボタンの色が、見て分かるほど変わった(使う色と入力した色の OKLab の距離が LP_COLOR_REASON_MIN_DELTA = 0.02 以上。ほかの理由を出す基準と同じ)ときは、
 * 「ボタンはお選びの色のままです」と言えないので、後半を外す。「やわらげた」「白黒にした」「濃くした」と並ぶとき、またはそれらが出ない微調整でも 0.02 以上動いたときが当たる。
 * 単独・「線を付けた」とだけ並ぶとき、および目に見えない微調整(0.02 未満。例: 黄 #ffd400 → #fdd530 は 0.011)は、ボタンはお選びの色のままなので、長い文(LP_COLOR_REASON_TEXT.text)のまま
 */
export const LP_COLOR_TEXT_SHORT = "見出しや英字の文字は、読みやすいように少し濃い色で表示します。";

/** 出す優先の順(先のものから) */
const ORDER: readonly LpColorReason[] = ["edge", "dark", "light", "chroma", "gray", "white", "text"];
/** 一度に出す理由の数(3 つ以上は先頭の 2 つ) */
export const LP_COLOR_REASON_MAX = 2;
/** 色の変化(OKLab の距離)がこれ未満なら、色を直した理由(dark・light・chroma・gray)は出さない = 目に見えない変化で不安にさせない */
export const LP_COLOR_REASON_MIN_DELTA = 0.02;
/** 色味を消す(無彩色にする)入力色の明るさ(OKLCH の L)がこれ以上なら、gray ではなく white の文で知らせる */
export const WHITE_L = 0.85;
/** 明るさ(OKLCH の L)の変化がこれ以上なら dark・light */
const L_STEP = 0.03;
/** 彩度の上限(paletteFromBrand と同じ値) */
const CHROMA_CAP = 0.17;
/** 文字用の色(accentText)が accent より L でこれ以上濃いとき text */
const TEXT_STEP = 0.06;

/**
 * 入力色(hex)と、実際に使う配色(p)を比べて、直した理由の記号を返す(優先の順。最大 2 つ)。直していない・変化が小さいときは空。
 * 配色を決める関数(styledColors)と切り離してあるのは、決め方が変わっても理由の判定を単独で確かめられるようにするため
 */
export function reasonsOf(hex: string, p: Pick<LpColors, "accent" | "accentText" | "bg" | "surface">): LpColorReason[] {
  const input = hex.toLowerCase();
  const [L0, C0] = hexToOklch(input);
  const [L1] = hexToOklch(p.accent);
  const [LT] = hexToOklch(p.accentText);
  const moved = oklabDistance(input, p.accent) >= LP_COLOR_REASON_MIN_DELTA;
  const found = new Set<LpColorReason>();
  // edge: ボタンの形が地・面に近い(色は変わっていなくても出す。線を足した、という別の変更)
  if (needsButtonEdge(p)) found.add("edge");
  if (moved) {
    if (L1 <= L0 - L_STEP) found.add("dark");
    if (L1 >= L0 + L_STEP) found.add("light");
    const neutral = C0 < neutralChroma(L0);
    if (!neutral && C0 > CHROMA_CAP) found.add("chroma");
    // 色味を消した。入力色が明るいときは「白に近い色」、それ以外は「黒・灰色に近い色」(どちらか 1 つ)
    if (neutral) found.add(L0 >= WHITE_L ? "white" : "gray");
  }
  // text: ボタンは選んだ色のまま、文字だけ濃い。色を濃くした(dark)ときは、その説明に含まれるので出さない
  if (!found.has("dark") && L1 - LT >= TEXT_STEP) found.add("text");
  return ORDER.filter((r) => found.has(r)).slice(0, LP_COLOR_REASON_MAX);
}

/** お店の色(hex)をスタイル(style)で使うときの、直した理由の記号 */
export const colorReasons = (hex: string, style: LpStyleId): LpColorReason[] => reasonsOf(hex, styledColors(style, { kind: "brand", hex: hex.toLowerCase() }));

/** 画面に出す文(理由ごと 1 つ。理由が無ければ空) */
export const colorNotice = (hex: string, style: LpStyleId): string[] => colorNoticeItems(hex, style).map((n) => n.text);

/**
 * 画面に出す知らせ(記号と文)。text だけは、ボタンの色が見て分かるほど変わっているか(使う色と入力した色の OKLab の距離 ≥ 0.02)で、長い文と短い文を使い分ける。
 * 画面(editor/style-panel.tsx)も、この関数の文を使う(計算と画面の文が食い違わない)
 */
export function colorNoticeItems(hex: string, style: LpStyleId): { reason: LpColorReason; text: string }[] {
  const input = hex.toLowerCase();
  const p = styledColors(style, { kind: "brand", hex: input });
  const changed = oklabDistance(input, p.accent) >= LP_COLOR_REASON_MIN_DELTA;
  return reasonsOf(input, p).map((reason) => ({ reason, text: reason === "text" && changed ? LP_COLOR_TEXT_SHORT : LP_COLOR_REASON_TEXT[reason] }));
}
