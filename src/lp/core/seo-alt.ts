// 写真の説明(検索や読み上げに使う alt)。表示(view)とチェック(seo-check)が同じ関数を通すので、数え方と出力がずれない。
// 純粋な処理だけ(画面・DB・通信なし)

/** 写真の説明の上限(文字数。コードポイントで数える) */
export const ALT_MAX = 80;

/**
 * 中身の写真 1 枚。path = 写真の場所 / altPath = 説明の欄の場所 / alt = 出す説明(空 = 説明がない) / label = 画面に出す呼び名 /
 * near = 説明が空のときに使う「近くの文字」(キャプション・名前・見出し。resolveAlt の 2 つ目。無ければ省く)。「AI で下書き」が、そばの文として AI へ渡す
 */
export type PhotoSpot = { path: string; altPath: string; alt: string; label: string; near?: string; nearIsPerson?: true };

/** 空白をまとめて、前後を切る */
export function cleanAlt(s: unknown): string {
  return typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
}

/**
 * 出す説明を決める。順番: ① 自分の「写真の説明」 → ② 近くの文字(キャプション・名前・見出しなど) → ③ セクションの見出し(写真が 1 枚だけのとき) → 空。
 * 長いものは ALT_MAX で切る
 */
export function resolveAlt(own: unknown, near?: unknown, heading?: unknown): string {
  const v = cleanAlt(own) || cleanAlt(near) || cleanAlt(heading);
  const chars = Array.from(v);
  return chars.length > ALT_MAX ? chars.slice(0, ALT_MAX).join("") : v;
}

/** 写真の場所から、出す説明を引く(表示側が使う) */
export function altFor(spots: readonly PhotoSpot[], path: string): string {
  return spots.find((s) => s.path === path)?.alt ?? "";
}

/** 編集画面の入力欄の id(検索のチェックの「直す」が、欄にフォーカスを当てるために使う)。path = 内容(props)の中の場所。例: "images.0.alt" */
export const fieldDomId = (sectionId: string, path: string): string => `lp-field-${sectionId}-${path}`;
