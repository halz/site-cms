"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/page-header";
import { SmsCounter } from "@/components/sms-counter";
import { SubmitButton } from "@/components/submit-button";
import { sendCustomSms, type LineSendState } from "../actions";

/** 顧客詳細から SMS を送る(SMSLINK)。送れない状態なら理由を出す */
export function SmsMessageForm({ customerId, notReady, phone }: { customerId: number; notReady: string | null; phone: string }) {
  const [text, setText] = useState("");
  const [state, action] = useActionState<LineSendState, FormData>(sendCustomSms.bind(null, customerId), null);
  // 送れたら入力欄を空にする(結果が新しくなったことをレンダー中に検知する)
  const [seen, setSeen] = useState<LineSendState>(null);
  if (seen !== state) {
    setSeen(state);
    if (state?.ok) setText("");
  }
  return (
    <form action={action} className="space-y-2">
      <textarea
        name="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        className="field text-[14px]"
        placeholder={`${phone} に送る SMS（70 文字までで 1 通）`}
        aria-label="SMS で送るメッセージ"
        disabled={Boolean(notReady)}
      />
      {notReady && <p className="text-[12px] text-warning">{notReady}</p>}
      <FormError message={state?.error} />
      <div className="flex flex-wrap items-center gap-2">
        <SmsCounter text={text} />
        {state?.ok && <span className="text-[13px] text-success">SMSLINK が受け付けました</span>}
        <SubmitButton className="btn-primary ml-auto" pendingText="送信中…" disabled={Boolean(notReady) || !text.trim()}>
          SMS で送る
        </SubmitButton>
      </div>
    </form>
  );
}
