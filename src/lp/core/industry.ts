// 業種向けセクション(P7a: サービス一覧・注意事項・対応エリア・取引先。P7b の実績・沿革も同じ部品を使う)の、純粋な共通部品。
// 定義(def.ts)・表示(view.tsx)・余白と帯の数え方(rhythm.ts)が、同じ関数で「公開ページに出る項目」を決める(数がずれないように)。
// 仕様: design/design-spec-next-2-sections-templates.md 1(共通)・3〜6(各セクション)

/** 見出しのまとまりの上限(仕様 1.2): 英字ラベル 24・見出し 24(推奨 16)・要約 60(推奨 40) */
export const INDUSTRY_HEAD = { eyebrow: 24, heading: 24, lead: 60 } as const;
/** 注(footnote)の上限 */
export const INDUSTRY_FOOTNOTE_MAX = 80;

/** 先頭の 1 文字(サロゲートペアは 1 文字として数える。名前が空なら ""): 「初めの 1 文字の面」(マーク)に使う */
export const initialOf = (name: string): string => Array.from(name.trim())[0] ?? "";

// ---- 対応エリア: 地名の欄(1 つの文章。読点・カンマ・改行で区切る) ----

/** 1 グループの地名の数の上限(仕様 5.1)。1 か所の文字数は切らない(欄全体の 400 字の中なら、全文を出して折り返す) */
export const AREA_PLACES_MAX = 40;
/** 地名の欄(1 グループ)全体の文字数の上限 */
export const AREA_PLACES_TEXT_MAX = 400;

/** 区切り: 読点(、)・カンマ(,)・全角カンマ(，)・改行。保存するとき、「、」に統一する */
const SEPARATORS = /[、,，\r\n]+/;

/** 地名の欄を保存する形にする: 区切りを「、」に統一し、前後・間の空白と空の地名を除く(文字数の上限は 400。数の上限は、表示のとき splitPlaces が決める) */
export function unifyPlaces(v: string): string {
  return v
    .slice(0, AREA_PLACES_TEXT_MAX * 4)
    .split(SEPARATORS)
    .map((x) => x.trim())
    .filter(Boolean)
    .join("、")
    .slice(0, AREA_PLACES_TEXT_MAX);
}

/**
 * 地名の欄を、画面に出す地名の並びにする(表示・列数・余白の数え方が同じ関数を通る)。区切りで分け、空を除き、同じ名前は 1 つにまとめ(グループの中で)、
 * 1 グループは 40 か所までに切る(1 か所の文字は切らない。同じ名前かどうかも全文で決める)
 */
export function splitPlaces(v: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of v.split(SEPARATORS)) {
    const p = raw.trim();
    if (!p || seen.has(p)) continue;
    seen.add(p);
    out.push(p);
    if (out.length >= AREA_PLACES_MAX) break;
  }
  return out;
}

// ---- 取引先: 種別でまとめる ----

/** 取引先の項目を、種別でまとめる(最初に出てきた順。種別が空の項目は、見出しの無いグループとして最後)。kind = "" が見出しの無いグループ */
export function groupByKind<T extends { kind: string }>(
  items: readonly { item: T; i: number }[],
  /** P8 の前の修正 F14(新方式): 名前が「その他」(前後の空白を除いて一致)の組があるとき、種別なしの項目をその組の末尾に入れる(見出し「その他」が 2 つ出ない)。組の順は変えない */
  mergeNoneInto?: string,
): { kind: string; items: { item: T; i: number }[] }[] {
  const order: string[] = [];
  const map = new Map<string, { item: T; i: number }[]>();
  for (const x of items) {
    const k = x.item.kind.trim();
    if (!map.has(k)) {
      map.set(k, []);
      if (k) order.push(k);
    }
    map.get(k)!.push(x);
  }
  const out = order.map((kind) => ({ kind, items: map.get(kind)! }));
  const none = map.get("");
  const into = mergeNoneInto === undefined ? undefined : out.find((g) => g.kind === mergeNoneInto);
  if (none && into) into.items = [...into.items, ...none];
  else if (none) out.push({ kind: "", items: none });
  return out;
}
