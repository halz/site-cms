import type { BookingAnswers } from "@/db/schema";

// Web 予約フォームの事前アンケート(カウンセリングシート)。
// 質問は設定(設定 → Web 予約 → 事前アンケート)で編集でき、ここには既定の質問と、回答の検証・表示だけを置く

export type QuestionType = "single" | "multi" | "text";
export type Question = {
  id: string; // 回答の保存キー(作成時に採番。編集しても変わらない)
  label: string;
  type: QuestionType;
  options: string[]; // single / multi の選択肢
  required: boolean;
  firstVisitOnly: boolean; // 初めてのお客様にだけ聞く
  hint: string;
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = { single: "1 つ選ぶ", multi: "複数選べる", text: "自由記述" };
export const MAX_QUESTIONS = 20;
export const MAX_OPTIONS = 20;
export const MAX_TEXT_ANSWER = 500;

/** 既定の質問(ホットペッパービューティー等の美容室予約フォームに倣った項目)。id は以前の保存形式と同じ */
export const DEFAULT_QUESTIONS: Question[] = [
  { id: "hairLength", label: "現在の髪の長さ", type: "single", options: ["ショート", "ボブ", "ミディアム", "セミロング", "ロング"], required: false, firstVisitOnly: false, hint: "" },
  { id: "recentTreatments", label: "3か月以内にした施術（あれば）", type: "multi", options: ["カラー", "ブリーチ", "パーマ", "縮毛矯正", "黒染め"], required: false, firstVisitOnly: false, hint: "" },
  {
    id: "concerns",
    label: "髪・頭皮で気になること（あれば）",
    type: "multi",
    options: ["頭皮が敏感", "カラーでかぶれたことがある", "くせ毛", "ダメージ", "白髪", "ボリューム", "まとまらない"],
    required: false,
    firstVisitOnly: false,
    hint: "",
  },
  {
    id: "source",
    label: "ご来店のきっかけ",
    type: "single",
    options: ["Instagram", "ホットペッパービューティー", "Google 検索・マップ", "ご紹介", "通りがかり", "その他"],
    required: false,
    firstVisitOnly: true,
    hint: "",
  },
];

export const newQuestionId = () => `q_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 保存されている質問を安全な形に正規化する(壊れた値は捨てる) */
export function normalizeQuestions(raw: unknown): Question[] {
  if (!Array.isArray(raw)) return DEFAULT_QUESTIONS;
  const out: Question[] = [];
  const seen = new Set<string>();
  for (const q of raw) {
    if (!q || typeof q !== "object") continue;
    const r = q as Record<string, unknown>;
    const id = typeof r.id === "string" && /^[\w-]{1,40}$/.test(r.id) ? r.id : "";
    const label = typeof r.label === "string" ? r.label.trim().slice(0, 60) : "";
    const type: QuestionType = r.type === "single" || r.type === "multi" || r.type === "text" ? r.type : "single";
    const options = Array.isArray(r.options)
      ? [...new Set(r.options.filter((o): o is string => typeof o === "string").map((o) => o.trim().slice(0, 30)).filter(Boolean))].slice(0, MAX_OPTIONS)
      : [];
    if (!id || !label || seen.has(id)) continue;
    if (type !== "text" && options.length === 0) continue;
    seen.add(id);
    out.push({ id, label, type, options, required: r.required === true, firstVisitOnly: r.firstVisitOnly === true, hint: typeof r.hint === "string" ? r.hint.trim().slice(0, 100) : "" });
    if (out.length >= MAX_QUESTIONS) break;
  }
  return out;
}

/** そのお客様に出す質問(初回限定の質問を絞る) */
export const questionsFor = (questions: Question[], firstVisit: boolean) => questions.filter((q) => !q.firstVisitOnly || firstVisit);

/** フォームの値を検証して回答にする。必須が未回答なら error を返す */
export function parseAnswers(
  fd: { get(k: string): unknown; getAll(k: string): unknown[] },
  firstVisit: boolean,
  questions: Question[],
): { answers: BookingAnswers; error?: string } {
  const items: NonNullable<BookingAnswers["items"]> = [];
  for (const q of questionsFor(questions, firstVisit)) {
    const key = `q_${q.id}`;
    let value: string | string[];
    if (q.type === "text") value = String(fd.get(key) ?? "").trim().slice(0, MAX_TEXT_ANSWER);
    else if (q.type === "single") {
      const v = fd.get(key);
      value = typeof v === "string" && q.options.includes(v) ? v : "";
    } else value = fd.getAll(key).filter((v): v is string => typeof v === "string" && q.options.includes(v));
    const empty = Array.isArray(value) ? value.length === 0 : value === "";
    if (q.required && empty) return { answers: { firstVisit }, error: `「${q.label}」にお答えください` };
    if (!empty) items.push({ id: q.id, label: q.label, value });
  }
  return { answers: { firstVisit, items } };
}

/** 管理画面に出す「質問: 回答」の一覧。以前の保存形式(固定の項目)も読める */
export function describeAnswers(a: BookingAnswers | null | undefined): { label: string; value: string }[] {
  if (!a) return [];
  const rows: { label: string; value: string }[] = [];
  if (a.firstVisit != null) rows.push({ label: "ご来店", value: a.firstVisit ? "初めて" : "2回目以降" });
  if (a.items) {
    for (const it of a.items) rows.push({ label: it.label, value: Array.isArray(it.value) ? it.value.join("・") : it.value });
    return rows;
  }
  if (a.hairLength) rows.push({ label: "髪の長さ", value: a.hairLength });
  if (a.recentTreatments) rows.push({ label: "3か月以内の施術", value: a.recentTreatments.join("・") || "なし" });
  if (a.concerns?.length) rows.push({ label: "髪・頭皮の気になること", value: a.concerns.join("・") });
  if (a.source) rows.push({ label: "来店のきっかけ", value: a.source });
  return rows;
}
