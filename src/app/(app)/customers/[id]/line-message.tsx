"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { sendCustomLine, type LineSendState } from "../actions";

/** 公式 LINE で個別メッセージを送る(送れたら入力欄を空にする) */
export function LineMessageForm({ customerId, ready }: { customerId: number; ready: boolean }) {
  const [state, action] = useActionState<LineSendState, FormData>(sendCustomLine.bind(null, customerId), null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  if (!ready)
    return (
      <p className="text-[13px] text-subtle">
        公式アカウントのアクセストークンを
        <a href="/settings/booking#messaging" className="text-accent hover:underline">
          設定
        </a>
        すると、ここから LINE を送れます。
      </p>
    );
  return (
    <form ref={ref} action={action} className="space-y-2">
      <textarea name="text" rows={3} maxLength={5000} className="field text-[14px]" placeholder="公式 LINE でお客様に送るメッセージ" required />
      <FormError message={state?.error} />
      <div className="flex items-center gap-2">
        {state?.ok && <span className="text-[13px] text-success">送信しました</span>}
        <SubmitButton className="btn-primary ml-auto px-5">LINE で送る</SubmitButton>
      </div>
    </form>
  );
}
