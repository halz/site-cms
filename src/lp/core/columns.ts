// 項目の数で変わる列数(段階 2C 後半 = P6b)。仕様: design/design-spec.md 2.0(列数の決め方)・各セクションの表・3.6。
// 数える数は「公開ページに出る項目の数」(core/rhythm.ts の counts。空の項目を除く)。編集画面で打っている間は、打ち始めの数で固定する(canvas.tsx)。
// ここは「PC(枠の幅 768px 以上)の列数」だけを決める純関数。スマホ(〜767)は、カード・一覧は 1 列、数字は 2 列(最後の 1 つが余れば全幅)で、種類の表示側が決める。
// 表示(view.tsx)は新方式のとき、この関数の値で列の幅を選び、並べる箱に data-lp-cols を付ける(テスト rhythm-display-match が、描いた HTML と比べる)。
// 従来方式の表示は、これまでの数え方のまま(HTML も見た目も変えない)。

/** 1 件は横長 1 枚(最大 560〜720 の中央)・2 件は 2 列・3 件は 3 列・4 件は 2×2・5 件以上は 3 列(余りは最後の段の中央)。理由・声・口コミ・スタッフ・お知らせ・連絡手段・流れ(横)・人(カード)などのカード */
export const cardCols = (n: number): number => (n <= 1 ? 1 : n === 2 || n === 4 ? 2 : 3);

/** 人・スタッフのカード: 7 人以上(仕様 2.5 の 8 の規則)は 4 列 */
export const peopleCols = (n: number): number => (n >= 7 ? 4 : cardCols(n));

/** 数字で見る(仕様 2.3): 1〜5 個はその列数・6 個は 3×2・7〜8 個は 4 列で折り返す(最後の段は中央) */
export const statsCols = (n: number): number => [1, 1, 2, 3, 4, 5, 3, 4, 4][Math.min(Math.max(n, 0), 8)];

/**
 * 流れ(横・写真つき。仕様 2.4): 1 個は横長 1 枚・2 個は 2 列・3 個は 3 列・4 個は 4 列(写真つきは 2×2)・5〜6 個は 3 列(5 = 3+2・6 = 3+3。
 * 4 列だと 5 個が 4+1 で最後の 1 枚が左に残り、カードが細くなる。順序のある並びなので、余りは左寄せのまま。P6b のデザイナーの F1)・7 個以上は 4 列で折り返す。
 * wide = 枠の幅 896px 以上。それより狭い(768〜895)ときは、3 個までと 5〜6 個の 3 列は同じで、4 個と 7 個以上は 2 列
 */
export function flowCols(n: number, photo: boolean, wide: boolean): number {
  if (n <= 3) return cardCols(n);
  if (n === 5 || n === 6) return 3;
  if (photo && n === 4) return 2;
  return wide ? 4 : 2;
}

/** 料金・メニュー表の一覧 / 2 段組(行の総数。仕様 2.1 の A・B): 2 段組は、4 行以上で、カテゴリが 2 つ以上、または 6 行以上のとき 2 列。一覧は常に 1 列 */
export function priceListCols(variant: string, total: number, categories: number): number {
  return variant === "columns" && total >= 4 && (categories >= 2 || total >= 6) ? 2 : 1;
}

/**
 * 料金・メニュー表の写真つき(カテゴリごとの行の数。仕様 2.1 の C。デザイナーの T8): 2 列まで(3 列だと品名が 1 字ずつ折り返す)。
 * 1 行は横長 1 枚。2 行以上は 2 列。行の数が奇数(3・5…)のとき、最後の 1 つは、2 列分の場所の中央に、ほかと同じ幅で置く(余りの穴を作らない。全幅にはしない)
 */
export const pricePhotoCols = (n: number): number => (n <= 1 ? 1 : 2);

/** 写真の並び(ギャラリーの格子。仕様 2.0 を当てた): 1 枚は大きく 1 枚・2 枚は 2 列・3 枚は 3 列・4 枚は 2×2・5〜6 枚は 3 列・7 枚以上は 4 列 */
export const galleryCols = (n: number): number => (n >= 7 ? 4 : cardCols(n));

// ---- 業種向け(P7a。仕様 3.3・4.3・5.3・6.3) ----

/** サービス一覧(カード・写真つき): 1 件は横長 1 枚・2 件は 2 列・3 件は 3 列・4 件は 2×2・5〜6 件は 3 列・7〜12 件は 4 列。スマホは 1 列 */
export const serviceCols = (n: number): number => (n <= 3 ? Math.max(n, 1) : n === 4 ? 2 : n <= 6 ? 3 : 4);

/** サービス一覧(一覧): 6 件以上は PC で 2 列(左右に分ける)。それ以外は 1 列 */
export const serviceListCols = (n: number): number => (n >= 6 ? 2 : 1);

/** 注意事項(枠): 6 件以上は 2 列(1 つの枠の中を 2 列に分ける)。それ以外は 1 列 */
export const notesBoxCols = (n: number): number => (n >= 6 ? 2 : 1);

/** 注意事項(カード): 1 件は横長 1 枚・2 件は 2 列・3 件は 3 列・4 件以上は 2 列 */
export const notesCardCols = (n: number): number => (n <= 1 ? 1 : n === 3 ? 3 : 2);

/** 対応エリア(階層のカード): 1 グループは横長 1 枚・2 は 2 列・3 は 3 列・4 は 2×2 */
export const areaTierCols = (n: number): number => (n <= 1 ? 1 : n === 4 ? 2 : Math.min(n, 3));

/**
 * 対応エリア(一覧): 1 グループの中の地名の列数(仕様 5.2: PC は 3〜4 列)。4 か所まではその数・7 か所から 4 列(8 か所 = 4 列 × 2 行・40 か所 = 4 列 × 10 行)。
 * 5〜6 か所だけは 3 列(4 列だと「4 + 1」「4 + 2」の余りが出て、最後の段が寂しいため)
 */
export const areaListCols = (places: number): number => (places <= 4 ? Math.max(places, 1) : places <= 6 ? 3 : 4);

/** 取引先(名前・ロゴ): 1 件は 1 列(幅 320 まで)・2〜4 件はその列数・6 件は 3 列・5 件と 7 件以上は 4 列。スマホは 2 列(1 件は 1 列) */
export const clientsCols = (n: number): number => (n <= 4 ? Math.max(n, 1) : n === 6 ? 3 : 4);

// ---- 業種向け(P7b。仕様 2.4・7.3) ----

/** 施工事例(グリッド): 1 件は横長 1 枚(最大 560 の中央。縦のまま)・2 件は 2 列・3 件は 3 列・4 件は 2×2・5 件以上は 3 列(4 列は使わない)。数えるのは絞り込み前の、出る事例の数。スマホは 1 列 */
export const worksGridCols = (n: number): number => cardCols(n);

/** 施工事例(ビフォーアフター): 1 件は 1 列(最大 720 の中央)・2 件以上は 2 列(3 件は 2 + 1)。スマホは 1 列。一覧表は常に 1 列(関数なし) */
export const worksCompareCols = (n: number): number => (n <= 1 ? 1 : 2);

/** 年表(縦): 9 件以上は 2 列(前半・後半)。それ以外は 1 列 */
export const TIMELINE_VERTICAL_SPLIT = 9;
export const timelineVerticalCols = (n: number): number => (n >= TIMELINE_VERTICAL_SPLIT ? 2 : 1);

/** 年表(文章): 6 件以上で、合計 320 字以上なら 2 段組。chars = 題名 + 本文の字数 */
export const TIMELINE_STORY_MIN_ITEMS = 6;
export const TIMELINE_STORY_MIN_CHARS = 320;
export const timelineStoryCols = (n: number, chars: number): number => (n >= TIMELINE_STORY_MIN_ITEMS && chars >= TIMELINE_STORY_MIN_CHARS ? 2 : 1);

/** 年表(写真つき): 5 件未満は 1 件ずつ左右に割る(1 列)・5 件以上は 3 列のカード */
export const timelinePhotoCols = (n: number): number => (n >= 5 ? 3 : 1);
