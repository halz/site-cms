// Web フォント(P5b)。どのスタイルが、どのフォント・太さを読み込むか(純関数。DB・画面・ファイルには触らない)。
// 仕様: design/design-spec.md 1.9・5 章。
//   - 読み込むのは、スタイルがあり、書体が「スタイルの書体」(font: "style")のページだけ。従来方式・書体がゴシック/明朝のページは何も読み込まない(HTML も変えない)
//   - 1 ページで読むフォントは 3 種まで(見出し・本文・英字)、1 種あたり 2〜3 本まで。ほかのスタイルのフォントは読み込まない(スタイルごとに CSS ファイルを分ける)
//   - 日本語のフォントは 1 本の CSS が約 30KB(gzip)になる(字を 120 本ほどに分けて配る unicode-range の宣言が並ぶため)。
//     見出しと本文を両方読むと表示をふさぐ CSS が 50KB を超えるので、本文は端末標準を基本にする(5 系統のうち 3 系統は「見出し(日本語)+ 英字だけ Web フォント」)。
//     本文まで読むのは 2 系統だけで、そのスタイルに限り上限を 60KB(gzip)にゆるめる:
//       ・力強い・カタログ: 見出し(900)と本文(400/700)が同じ Noto Sans JP の 1 つの可変フォント
//       ・親しみ・ポップ: 見出し 700 と本文 500 が同じ Zen Maru Gothic(Windows・Android には日本語の丸ゴシックが無く、本文だけ普通のゴシックになるため)。
//         字は絞らず、配られているスライスを全部読む(人名などのまれな漢字だけ別の書体になるのを避ける)。本文中の太字は、読み込み済みの 700 で出す
//   - CSS・フォントのファイルは public/site-assets/fonts/ に置いた、配られている形のままのファイル(scripts/fonts/build.mts が取り込む。加工しない)。
//     自分のサイトから配る(訪問者のブラウザーから Google などへは通信しない)

import type { LpStyleId } from "./style";

/** 公開パス。LP の写真と同じ /site-assets/ の下に置く(ログイン不要・独自ドメインでも出る。proxy・ルーティングを変えずに済む) */
export const LP_WEB_FONT_BASE = "/site-assets/fonts";
/** ファイルの版。ファイルを取り込み直したら上げる(ファイルは 1 年キャッシュさせるので、名前に版を入れる) */
export const LP_WEB_FONT_VERSION = "v1";
/** 各フォントの著作権表示とライセンス(SIL OFL 1.1)の全文 */
export const LP_FONT_LICENSE_PATH = `${LP_WEB_FONT_BASE}/LICENSE.txt`;

/** 表示をふさぐ CSS(スタイルごとに 1 本)の上限(gzip)。本文まで Web フォントで読むスタイルに限り、ゆるめる */
export const LP_WEB_CSS_MAX_KB = 50;
export const LP_WEB_CSS_MAX_KB_WITH_BODY = 60;

export type LpWebRole = "head" | "body" | "latin";
/** 読み込む 1 本: フォントの名前・太さ(CSS の font-weight。可変フォントは範囲 "400..900")・斜体も読むか */
export type LpWebFace = { family: string; weight: string; italic: boolean };
export type LpWebPlan = Partial<Record<LpWebRole, LpWebFace>>;

const face = (family: string, weight: string, italic = false): LpWebFace => ({ family, weight, italic });

/**
 * スタイルごとの読み込み。値は仕様 1.5 の書体の欄(見出し・本文・英字の名前と太さ)。
 * 無い役割(body)は、端末標準の並びのまま。Web フォントで描く役割(見出し・ボタン・ラベル・番号・価格など)の太字(--lp-fw-strong)は、読み込んだ太さで出す
 * (font-synthesis-weight: none。lp-style.css)。端末の書体で描く本文の太字には付けない(ブラウザーが太字を作れるように)
 */
export const LP_WEB_PLAN: Record<LpStyleId, LpWebPlan> = {
  minimal: { head: face("Zen Kaku Gothic New", "500"), latin: face("Jost", "500") },
  natural: { head: face("Shippori Mincho", "500"), latin: face("Cormorant Garamond", "500", true) },
  pop: { head: face("Zen Maru Gothic", "700"), body: face("Zen Maru Gothic", "500"), latin: face("Jost", "600") },
  classic: { head: face("Zen Old Mincho", "700"), latin: face("Cormorant Garamond", "500", true) },
  bold: { head: face("Noto Sans JP", "400..900"), body: face("Noto Sans JP", "400..900"), latin: face("Oswald", "600") },
};

/** 日本語を含むフォント(字を分割して配る)。それ以外は英字(latin・latin-ext だけ取り込む) */
export const LP_WEB_JA_FAMILIES = ["Shippori Mincho", "Zen Old Mincho", "Noto Sans JP", "Zen Kaku Gothic New", "Zen Maru Gothic"] as const;

/** このページで読み込む役割。書体が「スタイルの書体」でなければ null(何も読み込まない) */
export function lpWebPlan(style: LpStyleId | undefined, font: string): LpWebPlan | null {
  if (!style || font !== "style") return null;
  return LP_WEB_PLAN[style];
}

/** Web フォントを読み込むページか(lpWebPlan が null でない)。表示(view.tsx)の一部は、Web フォントを読むときだけ、印を足す(端末の書体のページの HTML を変えないため) */
export const lpUsesWebFont = (theme: { style?: LpStyleId; font: string }): boolean => lpWebPlan(theme.style, theme.font) !== null;

/** 同じ名前・太さ・斜体は 1 本にまとめた、読み込むフォントの一覧(見出しと本文が同じフォントなら 1 本) */
export function lpWebFaces(plan: LpWebPlan): LpWebFace[] {
  const seen = new Map<string, LpWebFace>();
  for (const f of [plan.head, plan.body, plan.latin]) if (f) seen.set(faceId(f), f);
  return [...seen.values()];
}

/** フォントの 1 本の ID(ファイルを置くフォルダーの名前) */
export function faceId(f: LpWebFace): string {
  return `${f.family.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${f.weight.replace("..", "-")}${f.italic ? "-ital" : ""}`;
}

/** そのスタイルの @font-face の CSS(公開パス)。スタイルごとに 1 本 */
export function lpWebFontCssHref(style: LpStyleId): string {
  return `${LP_WEB_FONT_BASE}/${LP_WEB_FONT_VERSION}-${style}.css`;
}

/** 1 本のフォントのファイルを置くフォルダー(公開パス) */
export function lpWebFaceDir(f: LpWebFace): string {
  return `${LP_WEB_FONT_BASE}/${LP_WEB_FONT_VERSION}/${faceId(f)}`;
}
