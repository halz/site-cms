"use client";

import { useActionState, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { recordCustomLineChat, sendCustomLine, type LineSendState } from "../actions";

/**
 * 公式 LINE で個別メッセージを送る。
 * 基本はチャット(通数制限なし): 文面をコピー → チャット画面で貼り付けて送信 → 「チャットで送った」を押して履歴に残す。
 * トークン設定済みなら Push(通数を使う)でも送れる
 */
export function LineMessageForm({ customerId, ready, chatUrl, lineName, pushDefault }: { customerId: number; ready: boolean; chatUrl: string; lineName: string | null; pushDefault: boolean }) {
  const [text, setText] = useState("");
  const [pushState, pushAction] = useActionState<LineSendState, FormData>(sendCustomLine.bind(null, customerId), null);
  const [chatState, chatAction] = useActionState<LineSendState, FormData>(recordCustomLineChat.bind(null, customerId), null);
  const state = pushState ?? chatState;
  // 送れたら入力欄を空にする(effect ではなく、結果が新しくなったことをレンダー中に検知する)
  const [seen, setSeen] = useState<{ push: LineSendState; chat: LineSendState }>({ push: null, chat: null });
  if (seen.push !== pushState || seen.chat !== chatState) {
    setSeen({ push: pushState, chat: chatState });
    if ((pushState?.ok && seen.push !== pushState) || (chatState?.ok && seen.chat !== chatState)) setText("");
  }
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
      <p className="text-[12px] leading-relaxed text-subtle">
        チャット一覧で <b className="text-soft">{lineName ?? "お客様の LINE 表示名"}</b> を探して貼り付けてください。お客様から一度もトークが無い場合はチャットに出ません。
      </p>
      <FormError message={state?.error} />
      <div className="flex flex-wrap items-center gap-1.5">
        {state?.ok && <span className="text-[13px] text-success">{pushState?.ok ? "送信しました" : "チャットで送ったと記録しました"}</span>}
        <CopyButton text={text} className={pushDefault ? "btn-secondary" : "btn-primary"} />
        <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary">
          LINE チャットを開く
        </a>
        <form action={chatAction}>
          <input type="hidden" name="text" value={text} />
          <SubmitButton className="btn-secondary" pendingText="記録中…">
            チャットで送った
          </SubmitButton>
        </form>
        {ready && (
          <form action={pushAction} className="ml-auto">
            <input type="hidden" name="text" value={text} />
            <SubmitButton className={pushDefault ? "btn-primary" : "btn-ghost"} pendingText="送信中…">
              Push で送る（通数を使う）
            </SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
