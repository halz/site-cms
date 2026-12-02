"use client";

import { useActionState, useState, useTransition } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { MAX_OPTIONS, MAX_QUESTIONS, newQuestionId, QUESTION_TYPE_LABELS, type Question, type QuestionType } from "@/lib/domain/booking-form";
import { resetQuestions, saveQuestions, type BookingFormState } from "../actions";

type Draft = Omit<Question, "options"> & { optionsText: string }; // 選択肢は 1 行 1 つで編集

const toDraft = (q: Question): Draft => ({ ...q, optionsText: q.options.join("\n") });
const toQuestion = (d: Draft): Question => ({
  ...d,
  options: d.optionsText
    .split("\n")
    .map((o) => o.trim())
    .filter(Boolean),
});

export function QuestionsEditor({ initial }: { initial: Question[] }) {
  const [items, setItems] = useState<Draft[]>(initial.map(toDraft));
  const [state, action] = useActionState<BookingFormState, FormData>(saveQuestions, null);
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);

  const update = (i: number, patch: Partial<Draft>) => {
    setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    setDirty(true);
  };
  const move = (i: number, d: -1 | 1) => {
    setItems((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const next = [...xs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setDirty(true);
  };
  const remove = (i: number) => {
    setItems((xs) => xs.filter((_, j) => j !== i));
    setDirty(true);
  };
  const add = () => {
    setItems((xs) => [...xs, { id: newQuestionId(), label: "", type: "single", optionsText: "", required: false, firstVisitOnly: false, hint: "" }]);
    setDirty(true);
  };

  return (
    <form action={action} className="space-y-4">
      {/* 質問の並びや選択肢はサーバーアクションで検証・正規化する */}
      <input type="hidden" name="questions" value={JSON.stringify(items.map(toQuestion))} />

      {items.length === 0 && (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[13px] text-subtle">質問がありません。「質問を追加」で作成してください</p>
      )}
      <ol className="space-y-3">
        {items.map((q, i) => (
          <li key={q.id} className="card space-y-3">
            <div className="flex items-center gap-2">
              <span className="count-badge">{i + 1}</span>
              <input
                value={q.label}
                onChange={(e) => update(i, { label: e.target.value })}
                maxLength={60}
                placeholder="質問文（例: 現在の髪の長さ）"
                className="field min-w-0 flex-1"
                aria-label={`質問 ${i + 1} の質問文`}
              />
              <div className="flex shrink-0 gap-1">
                <button type="button" className="btn-ghost h-8 px-2" onClick={() => move(i, -1)} disabled={i === 0} aria-label="上へ">
                  ↑
                </button>
                <button type="button" className="btn-ghost h-8 px-2" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="下へ">
                  ↓
                </button>
                <button type="button" className="btn-ghost h-8 px-2 text-danger" onClick={() => confirm(`「${q.label || "この質問"}」を削除しますか？`) && remove(i)} aria-label="削除">
                  削除
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
              <label className="block text-[12px] text-soft">
                答え方
                <select value={q.type} onChange={(e) => update(i, { type: e.target.value as QuestionType })} className="field mt-0.5">
                  {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
              {q.type !== "text" ? (
                <label className="block text-[12px] text-soft">
                  選択肢（1 行に 1 つ、{MAX_OPTIONS} 個まで）
                  <textarea
                    value={q.optionsText}
                    onChange={(e) => update(i, { optionsText: e.target.value })}
                    rows={Math.min(8, Math.max(3, q.optionsText.split("\n").length))}
                    className="field mt-0.5"
                    placeholder={"ショート\nボブ\nミディアム"}
                  />
                </label>
              ) : (
                <p className="self-end text-[12px] text-subtle">自由に文章で答えてもらいます（500 文字まで）</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} className="size-4 accent-[var(--accent)]" />
                必須
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={q.firstVisitOnly} onChange={(e) => update(i, { firstVisitOnly: e.target.checked })} className="size-4 accent-[var(--accent)]" />
                初めてのお客様にだけ聞く
              </label>
              <input
                value={q.hint}
                onChange={(e) => update(i, { hint: e.target.value })}
                maxLength={100}
                placeholder="補足（任意）例: 当てはまるものをすべて"
                className="field min-w-[12rem] flex-1 text-[13px]"
                aria-label={`質問 ${i + 1} の補足`}
              />
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" onClick={add} disabled={items.length >= MAX_QUESTIONS}>
          ＋ 質問を追加
        </button>
        <button
          type="button"
          className="btn-ghost"
          disabled={pending}
          onClick={() => confirm("質問を最初の内容に戻しますか？\n今の質問はすべて置き換わります") && start(() => resetQuestions().then(() => location.reload()))}
        >
          最初の質問に戻す
        </button>
        <span className="ml-auto text-[12px] text-subtle">{items.length} / {MAX_QUESTIONS} 問</span>
      </div>

      <FormError message={state?.error} />
      {state?.ok && !dirty && <p className="text-[13px] text-success">{state.ok}</p>}
      <div className="flex items-center justify-end gap-2">
        <a href="/book" target="_blank" rel="noreferrer" className="btn-ghost">
          予約ページで確認
        </a>
        <SubmitButton className="btn-primary px-5" onClick={() => setDirty(false)}>
          保存
        </SubmitButton>
      </div>
    </form>
  );
}
