"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { selfCheckIn, type CheckinState } from "./actions";

/** 「チェックインする」ボタン。本名が未登録なら氏名・電話番号の入力を同じ画面で */
export function CheckinForm({ needName, phone }: { needName: boolean; phone: string | null }) {
  const [state, action] = useActionState<CheckinState, FormData>(selfCheckIn, null);
  return (
    <KeepForm action={action} className="space-y-4">
      {needName && (
        <div className="card space-y-3">
          <p className="text-[13px] leading-relaxed text-soft">初めてのご来店ですね。カルテ作成のため、お名前をご記入ください。</p>
          <label className="block">
            <span className="label">お名前</span>
            <input name="name" className="field" required maxLength={50} autoComplete="name" placeholder="山田 花子" />
          </label>
          <label className="block">
            <span className="label">電話番号（任意）</span>
            <input name="phone" type="tel" inputMode="tel" className="field" defaultValue={phone ?? ""} autoComplete="tel" />
          </label>
        </div>
      )}
      <FormError message={state?.error} />
      <SubmitButton className="btn-primary h-14 w-full text-[16px]" pendingText="受付中…">
        チェックインする
      </SubmitButton>
    </KeepForm>
  );
}
