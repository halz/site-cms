"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { sendBulkLine, type BulkLineState } from "./actions";

/**
 * 顧客一覧をまるごと包むフォーム。LINE 連携済みの行にチェックを付けて、画面下のバーから同じ文面をまとめて送る。
 * チェックボックスは一覧側(サーバー描画)にあり、ここでは選択数の表示と全選択だけ扱う
 */
export function BulkLineForm({ lineCount, ready, children }: { lineCount: number; ready: boolean; children: React.ReactNode }) {
  const [state, action, pending] = useActionState<BulkLineState, FormData>(sendBulkLine, null);
  const [selected, setSelected] = useState(0);
  // 送信が終わったら文面欄を閉じる(state が変わった回だけ)
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<BulkLineState>(null);
  if (state !== seen) {
    setSeen(state);
    if (state && !state.error) setOpen(false);
  }

  // 一覧のチェック状態を数える(行は Link を含むので、フォーム全体の change を拾う)
  const recount = (form: HTMLFormElement) => setSelected(form.querySelectorAll<HTMLInputElement>('input[name="ids"]:checked').length);

  const toggleAll = (form: HTMLFormElement, on: boolean) => {
    form.querySelectorAll<HTMLInputElement>('input[name="ids"]').forEach((el) => (el.checked = on));
    recount(form);
  };

  return (
    <form action={action} onChange={(e) => recount(e.currentTarget)} className="contents">
      {children}
      {ready && lineCount > 0 && (
        <div className="sticky bottom-0 z-20 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:px-6">
          {state && !state.error && (
            <p className="mb-2 text-[13px]">
              <span className="text-success">{state.sent} 人に送信しました</span>
              {state.failed?.length ? (
                <span className="text-danger">
                  ・送れなかった {state.failed.length} 人: {state.failed.map((f) => `${f.name}（${f.error}）`).join("、")}
                </span>
              ) : null}
            </p>
          )}
          <FormError message={state?.error} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] tabular-nums">
              LINE 送信: <b>{selected}</b> 人を選択
            </span>
            <button type="button" className="btn-ghost" onClick={(e) => toggleAll(e.currentTarget.form!, true)}>
              表示中の LINE 連携 {lineCount} 人を全選択
            </button>
            <button type="button" className="btn-ghost" onClick={(e) => toggleAll(e.currentTarget.form!, false)}>
              解除
            </button>
            <button type="button" className="btn-primary ml-auto" disabled={!selected} onClick={() => setOpen((v) => !v)}>
              {open ? "閉じる" : "文面を書く"}
            </button>
          </div>
          {open && (
            <div className="mt-2 space-y-2">
              <textarea
                name="text"
                rows={4}
                maxLength={5000}
                className="field text-[14px]"
                placeholder={"{name}様\nいつもありがとうございます。…"}
                required
              />
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-subtle">{"{name}"} はお客様の名前に置き換わります。送信数は月の上限に含まれます</span>
                <SubmitButton className="btn-primary ml-auto px-5">{pending ? "送信中…" : `${selected} 人に LINE で送る`}</SubmitButton>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
