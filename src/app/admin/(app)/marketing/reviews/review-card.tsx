"use client";

import { useActionState, useState, useTransition } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { Tag } from "@/components/ui";
import { REVIEW_REPLY_MAX } from "@/lib/domain/social";
import { deleteReply, draftReply, replyReview, type ReplyState } from "./actions";

export type ReviewView = {
  id: string;
  stars: number;
  comment: string | null;
  reviewerName: string | null;
  createdAt: string;
  reply: string | null;
  replyAt: string | null;
  isNew: boolean;
};

const QUICK = ["お礼を丁寧に", "短めに", "ご指摘へのお詫びと改善を伝える"];

export function ReviewCard({ r, canReply, aiOn }: { r: ReviewView; canReply: boolean; aiOn: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.reply ?? "");
  const [state, action] = useActionState<ReplyState, FormData>(async (prev, fd) => {
    const res = await replyReview(prev, fd);
    if (res?.ok) setEditing(false);
    return res;
  }, null);
  const [aiPending, startAi] = useTransition();
  const [aiError, setAiError] = useState<string | null>(null);
  const [delState, setDelState] = useState<ReplyState>(null);
  const [delPending, startDel] = useTransition();
  const showForm = canReply && (editing || !r.reply);

  const draft = (instruction: string) =>
    startAi(async () => {
      setAiError(null);
      const res = await draftReply(r.id, instruction);
      if (res.text) setText(res.text);
      else setAiError(res.error ?? "下書きを作れませんでした");
    });

  return (
    <li className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] tracking-[0.1em] text-[#e0a100]" aria-label={`星 ${r.stars} つ`}>
          {"★".repeat(r.stars)}
          <span className="text-line-strong">{"★".repeat(Math.max(0, 5 - r.stars))}</span>
        </span>
        <span className="text-[13px] font-medium">{r.reviewerName ?? "匿名"}</span>
        <span className="text-[12px] text-subtle">{r.createdAt}</span>
        {r.isNew && <Tag tone="orange">新着</Tag>}
        {!r.reply && <Tag tone="yellow">未返信</Tag>}
      </div>
      {r.comment ? <p className="text-[14px] leading-relaxed whitespace-pre-line">{r.comment}</p> : <p className="text-[13px] text-subtle">（本文なし。評価だけの口コミです）</p>}

      {r.reply && !editing && (
        <div className="space-y-2 rounded-lg bg-hover px-3 py-2.5">
          <p className="text-[12px] text-soft">お店からの返信 {r.replyAt && `・${r.replyAt}`}</p>
          <p className="text-[14px] leading-relaxed whitespace-pre-line">{r.reply}</p>
          {canReply && (
            <div className="flex gap-2">
              <button type="button" className="btn-ghost" onClick={() => (setText(r.reply ?? ""), setEditing(true))}>
                返信を直す
              </button>
              <button
                type="button"
                className="btn-ghost text-danger"
                disabled={delPending}
                onClick={() => {
                  if (!window.confirm("Google から返信を削除します。よろしいですか？")) return;
                  startDel(async () => setDelState(await deleteReply(r.id)));
                }}
              >
                {delPending ? "削除中…" : "返信を削除"}
              </button>
            </div>
          )}
          <FormError message={delState?.error} />
        </div>
      )}

      {showForm && (
        <form action={action} className="space-y-2">
          <input type="hidden" name="id" value={r.id} />
          {aiOn && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-soft">AI で下書き:</span>
              <button type="button" className="btn-secondary h-8 px-3 text-[12px]" disabled={aiPending} onClick={() => draft("")}>
                {aiPending ? "作成中…" : "おまかせ"}
              </button>
              {QUICK.map((q) => (
                <button key={q} type="button" className="btn-ghost h-8 px-2.5 text-[12px]" disabled={aiPending} onClick={() => draft(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          <FormError message={aiError} />
          <textarea
            name="comment"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={REVIEW_REPLY_MAX}
            className="field min-h-24"
            placeholder="返信を入力（Google 上でだれでも見られます）"
            aria-label="返信"
          />
          <div className="flex items-center gap-2">
            <SubmitButton pendingText="送信中…" disabled={!text.trim()}>
              {r.reply ? "返信を更新" : "返信する"}
            </SubmitButton>
            {editing && (
              <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>
                やめる
              </button>
            )}
            <span className="ml-auto text-[12px] text-subtle tabular-nums">
              {text.length} / {REVIEW_REPLY_MAX}
            </span>
          </div>
          <FormError message={state?.error} />
          {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
        </form>
      )}
    </li>
  );
}
