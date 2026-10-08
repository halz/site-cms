import type { BookingAnswers } from "@/db/schema";

// Web 予約フォームの質問(ホットペッパービューティー等の美容室予約フォームに倣った項目)

export const HAIR_LENGTHS = ["ショート", "ボブ", "ミディアム", "セミロング", "ロング"] as const;
export const RECENT_TREATMENTS = ["カラー", "ブリーチ", "パーマ", "縮毛矯正", "黒染め"] as const;
export const CONCERNS = ["頭皮が敏感", "カラーでかぶれたことがある", "くせ毛", "ダメージ", "白髪", "ボリューム", "まとまらない"] as const;
export const SOURCES = ["Instagram", "ホットペッパービューティー", "Google 検索・マップ", "ご紹介", "通りがかり", "その他"] as const;

const pick = <T extends readonly string[]>(list: T, v: unknown): T[number] | undefined =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? v : undefined;
const pickMany = <T extends readonly string[]>(list: T, vs: unknown[]): T[number][] =>
  vs.filter((v): v is T[number] => typeof v === "string" && (list as readonly string[]).includes(v));

/** フォームの値を検証して回答にする(選択肢に無い値は捨てる) */
export function parseAnswers(fd: { get(k: string): unknown; getAll(k: string): unknown[] }, firstVisit: boolean): BookingAnswers {
  return {
    firstVisit,
    hairLength: pick(HAIR_LENGTHS, fd.get("hairLength")),
    recentTreatments: pickMany(RECENT_TREATMENTS, fd.getAll("recentTreatments")),
    concerns: pickMany(CONCERNS, fd.getAll("concerns")),
    source: firstVisit ? pick(SOURCES, fd.get("source")) : undefined,
  };
}

/** 管理画面に出す「質問: 回答」の一覧 */
export function describeAnswers(a: BookingAnswers | null | undefined): { label: string; value: string }[] {
  if (!a) return [];
  const rows: { label: string; value: string }[] = [];
  if (a.firstVisit != null) rows.push({ label: "ご来店", value: a.firstVisit ? "初めて" : "2回目以降" });
  if (a.hairLength) rows.push({ label: "髪の長さ", value: a.hairLength });
  if (a.recentTreatments) rows.push({ label: "3か月以内の施術", value: a.recentTreatments.join("・") || "なし" });
  if (a.concerns?.length) rows.push({ label: "髪・頭皮の気になること", value: a.concerns.join("・") });
  if (a.source) rows.push({ label: "来店のきっかけ", value: a.source });
  return rows;
}
