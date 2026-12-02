"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { LineMessageKind } from "@/db/schema";
import { markLineReplied, pushLineReply, type LineReplyState } from "../actions";

export type LineReplyProps = {
  reservationId: number;
  customerName: string;
  lineName: string | null;
  draft: { id: number; kind: LineMessageKind; body: string } | null;
  chatUrl: string;
  botName: string | null;
  canPush: boolean; // トークン設定済み(Push できる)
  chatReply: boolean; // チャットで手動返信する機能がオン
  /** 返信待ちの下書きがないときの初期文面(レシートなど) */
  initialText?: string;
  /** 送る文面の種類(下書きがないとき)。既定は custom */
  kind?: LineMessageKind;
  /** Push のボタンの下の補足。null で出さない */
  hint?: string | null;
};

/**
 * 予約詳細の LINE パネル(常に表示)。
 * - チャット返信オフ(既定): 文面を書いて「LINE で送る」(Push)だけ。確定・お断りのお知らせは自動で送られる
 * - チャット返信オン: 「文面をコピーしてチャットを開く」→ チャットで貼り付けて送信 → 「返信済みにする」。Push も選べる
 */
export function LineReplyPanel(p: LineReplyProps) {
  const [text, setText] = useState(p.draft?.body ?? p.initialText ?? "");
  const [copied, setCopied] = useState(false);
  const [markState, markAction] = useActionState<LineReplyState, FormData>(markLineReplied.bind(null, p.reservationId), null);
  const [pushState, pushAction] = useActionState<LineReplyState, FormData>(pushLineReply.bind(null, p.reservationId), null);
  const state = pushState ?? markState;
  const kind: LineMessageKind = p.draft?.kind ?? p.kind ?? "custom";
  const hidden = (
    <>
      <input type="hidden" name="kind" value={kind} />
      {p.draft && <input type="hidden" name="draftId" value={p.draft.id} />}
      <input type="hidden" name="text" value={text} />
    </>
  );
  const copyAndOpen = () => {
    window.open(p.chatUrl, "_blank", "noopener");
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <div className="space-y-2.5">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={text ? Math.min(10, Math.max(3, text.split("\n").length + 1)) : 3}
        maxLength={5000}
        className="field text-[14px] leading-relaxed"
        placeholder={p.chatReply ? "チャットで送る文面" : "お客様に LINE で送るメッセージ"}
        aria-label="LINE で送る文面"
      />
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      {p.chatReply ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className="btn-primary" onClick={copyAndOpen} disabled={!text.trim()}>
              {copied ? "コピーしました" : "文面をコピーしてチャットを開く"}
            </button>
            <form action={markAction}>
              {hidden}
              <SubmitButton className="btn-secondary" pendingText="記録中…">
                返信済みにする
              </SubmitButton>
            </form>
            {p.canPush && (
              <form action={pushAction} className="ml-auto">
                {hidden}
                <SubmitButton className="btn-line" pendingText="送信中…">
                  Push で送る
                </SubmitButton>
              </form>
            )}
          </div>
          <p className="text-[12px] leading-relaxed text-subtle">
            チャット一覧で <b className="text-soft">{p.lineName ?? p.customerName}</b> か「予約番号 {p.reservationId}」を探して貼り付けてください。
          </p>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {p.canPush ? (
            <form action={pushAction}>
              {hidden}
              <SubmitButton className="btn-line" pendingText="送信中…" disabled={!text.trim()}>
                LINE で送る
              </SubmitButton>
            </form>
          ) : (
            <p className="text-[12px] text-warning">公式アカウントのアクセストークンが未設定のため送れません（設定 → LINE 連携）</p>
          )}
          {p.hint !== null && <p className="text-[12px] text-subtle">{p.hint ?? "予約の確定・お断り・日時提案のお知らせは、ボタンを押したときに自動で送られます。"}</p>}
        </div>
      )}
    </div>
  );
}
