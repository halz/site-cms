"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { recordCustomLineChat, sendCustomLine, type LineSendState } from "../actions";

/**
 * 公式 LINE で個別メッセージを送る。
 * 既定は Push(「LINE で送る」)。チャット返信の機能がオンなら、文面をコピーしてチャットを開き、送ったら「チャットで送った」で履歴に残す
 */
export function LineMessageForm({ customerId, ready, chatUrl, lineName, chatReply }: { customerId: number; ready: boolean; chatUrl: string; lineName: string | null; chatReply: boolean }) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [pushState, pushAction] = useActionState<LineSendState, FormData>(sendCustomLine.bind(null, customerId), null);
  const [chatState, chatAction] = useActionState<LineSendState, FormData>(recordCustomLineChat.bind(null, customerId), null);
  const state = pushState ?? chatState;
  // 送れたら入力欄を空にする(effect ではなく、結果が新しくなったことをレンダー中に検知する)
  const [seen, setSeen] = useState<{ push: LineSendState; chat: LineSendState }>({ push: null, chat: null });
  if (seen.push !== pushState || seen.chat !== chatState) {
    setSeen({ push: pushState, chat: chatState });
    if ((pushState?.ok && seen.push !== pushState) || (chatState?.ok && seen.chat !== chatState)) setText("");
  }
  const copyAndOpen = () => {
    window.open(chatUrl, "_blank", "noopener");
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };
  return (
    <div className="space-y-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={5000}
        className="field text-[14px]"
        placeholder="公式 LINE でお客様に送るメッセージ"
        aria-label="LINE で送るメッセージ"
      />
      <FormError message={state?.error} />
      <div className="flex flex-wrap items-center gap-1.5">
        {state?.ok && <span className="text-[13px] text-success">{pushState?.ok ? "送信しました" : "チャットで送ったと記録しました"}</span>}
        {chatReply ? (
          <>
            <button type="button" className="btn-primary" onClick={copyAndOpen} disabled={!text.trim()}>
              {copied ? "コピーしました" : "文面をコピーしてチャットを開く"}
            </button>
            <form action={chatAction}>
              <input type="hidden" name="text" value={text} />
              <SubmitButton className="btn-secondary" pendingText="記録中…">
                チャットで送った
              </SubmitButton>
            </form>
            {ready && (
              <form action={pushAction} className="ml-auto">
                <input type="hidden" name="text" value={text} />
                <SubmitButton className="btn-ghost" pendingText="送信中…">
                  Push で送る
                </SubmitButton>
              </form>
            )}
          </>
        ) : ready ? (
          <form action={pushAction}>
            <input type="hidden" name="text" value={text} />
            <SubmitButton className="btn-primary" pendingText="送信中…" disabled={!text.trim()}>
              LINE で送る
            </SubmitButton>
          </form>
        ) : (
          <p className="text-[12px] text-warning">公式アカウントのアクセストークンが未設定のため送れません（設定 → LINE 連携）</p>
        )}
      </div>
      {chatReply && (
        <p className="text-[12px] leading-relaxed text-subtle">
          チャット一覧で <b className="text-soft">{lineName ?? "お客様の LINE 表示名"}</b> を探して貼り付けてください。
        </p>
      )}
    </div>
  );
}
