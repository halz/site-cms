import { describe, expect, it } from "vitest";
import { DEFAULT_QUESTIONS, describeAnswers, normalizeQuestions, parseAnswers, questionsFor, type Question } from "../booking-form";

const fd = (entries: Record<string, string | string[]>) => ({
  get: (k: string) => {
    const v = entries[k];
    return Array.isArray(v) ? v[0] : v;
  },
  getAll: (k: string) => {
    const v = entries[k];
    return v == null ? [] : Array.isArray(v) ? v : [v];
  },
});

const qs: Question[] = [
  { id: "len", label: "髪の長さ", type: "single", options: ["ショート", "ロング"], required: true, firstVisitOnly: false, hint: "" },
  { id: "care", label: "気になること", type: "multi", options: ["くせ毛", "白髪"], required: false, firstVisitOnly: false, hint: "" },
  { id: "src", label: "きっかけ", type: "single", options: ["Instagram"], required: false, firstVisitOnly: true, hint: "" },
  { id: "free", label: "ひとこと", type: "text", options: [], required: false, firstVisitOnly: false, hint: "" },
];

describe("parseAnswers", () => {
  it("選択肢に無い値は捨て、回答時点の質問文と一緒に保存する", () => {
    const r = parseAnswers(fd({ q_len: "ロング", q_care: ["くせ毛", "偽物"], q_src: "Instagram", q_free: " よろしく " }), true, qs);
    expect(r.error).toBeUndefined();
    expect(r.answers.items).toEqual([
      { id: "len", label: "髪の長さ", value: "ロング" },
      { id: "care", label: "気になること", value: ["くせ毛"] },
      { id: "src", label: "きっかけ", value: "Instagram" },
      { id: "free", label: "ひとこと", value: "よろしく" },
    ]);
  });
  it("初回限定の質問は 2 回目以降では無視する", () => {
    const r = parseAnswers(fd({ q_len: "ロング", q_src: "Instagram" }), false, qs);
    expect(r.answers.items?.map((i) => i.id)).toEqual(["len"]);
    expect(questionsFor(qs, false).map((q) => q.id)).toEqual(["len", "care", "free"]);
  });
  it("必須が未回答ならエラー", () => {
    expect(parseAnswers(fd({}), true, qs).error).toBe("「髪の長さ」にお答えください");
  });
});

describe("normalizeQuestions", () => {
  it("壊れた質問(質問文なし・選択式なのに選択肢なし・id 重複)を落とし、選択肢の重複と空行を除く", () => {
    const out = normalizeQuestions([
      { id: "a", label: " 髪の長さ ", type: "single", options: ["ショート", "", "ショート", " ロング "] },
      { id: "b", label: "", type: "single", options: ["x"] },
      { id: "c", label: "選択肢なし", type: "multi", options: [] },
      { id: "a", label: "重複", type: "text" },
      { id: "d", label: "自由", type: "text", required: true, firstVisitOnly: "yes" },
    ]);
    expect(out).toEqual([
      { id: "a", label: "髪の長さ", type: "single", options: ["ショート", "ロング"], required: false, firstVisitOnly: false, hint: "" },
      { id: "d", label: "自由", type: "text", options: [], required: true, firstVisitOnly: false, hint: "" },
    ]);
  });
  it("配列でなければ既定の質問", () => {
    expect(normalizeQuestions(undefined)).toBe(DEFAULT_QUESTIONS);
  });
});

describe("describeAnswers", () => {
  it("新旧どちらの保存形式も読める", () => {
    expect(describeAnswers({ firstVisit: true, items: [{ id: "x", label: "髪", value: ["a", "b"] }] })).toEqual([
      { label: "ご来店", value: "初めて" },
      { label: "髪", value: "a・b" },
    ]);
    expect(describeAnswers({ firstVisit: false, hairLength: "ボブ", source: "Instagram" })).toEqual([
      { label: "ご来店", value: "2回目以降" },
      { label: "髪の長さ", value: "ボブ" },
      { label: "来店のきっかけ", value: "Instagram" },
    ]);
  });
});
