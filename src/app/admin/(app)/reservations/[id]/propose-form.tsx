"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { proposeReschedule, type ProposeState } from "../actions";

/** 承認待ちの Web 予約に、別の日時を提案する */
export function ProposeForm({ id, date, start, today }: { id: number; date: string; start: string; today: string }) {
  const [state, action] = useActionState<ProposeState, FormData>(proposeReschedule.bind(null, id), null);
  return (
    <details className="group w-full max-w-md">
      <summary className="btn-secondary inline-flex list-none">別の日時を提案</summary>
      <KeepForm action={action} className="mt-2 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[12px] text-soft">
            日付
            <input name="date" type="date" min={today} defaultValue={date} className="field mt-0.5" required />
          </label>
          <label className="text-[12px] text-soft">
            開始時刻
            <input name="start" type="time" step={300} defaultValue={start} className="field mt-0.5" required />
          </label>
        </div>
        <textarea name="message" rows={2} maxLength={300} className="field" placeholder="ひとこと（任意）例: ご希望の時間は埋まっており、1 時間後なら空いています" />
        <p className="text-[12px] leading-relaxed text-subtle">
          提案した枠は仮に押さえます。お客様がマイページで「この日時で予約する」を押すと確定し、LINE 連携済みなら提案を LINE でもお知らせします。
        </p>
        <FormError message={state?.error} />
        <SubmitButton className="btn-primary">提案を送る</SubmitButton>
      </KeepForm>
    </details>
  );
}
