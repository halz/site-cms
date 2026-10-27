"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { signConsent, type FormState } from "../../actions";
import { SignaturePad } from "./signature-pad";

/** お客様に端末を渡して、氏名・同意のチェック・署名をしてもらう */
export function ConsentSignForm({
  reservationId,
  typeId,
  defaultName,
}: {
  reservationId: number;
  typeId: string;
  defaultName: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(
    signConsent.bind(null, reservationId, typeId),
    null,
  );
  // 送信後にフォームがリセットされて署名が消えないよう KeepForm を使う
  return (
    <KeepForm action={action} className="card space-y-4">
      <h2 className="text-[15px] font-medium">ご署名</h2>
      <label className="block">
        <span className="label">お名前</span>
        <input
          name="signedName"
          defaultValue={defaultName}
          required
          maxLength={50}
          className="field text-[16px]"
          autoComplete="off"
        />
      </label>
      <div>
        <span className="label">署名</span>
        <SignaturePad />
      </div>
      <label className="flex items-start gap-2 text-[15px]">
        <input
          type="checkbox"
          name="agree"
          required
          className="mt-1 size-5 accent-[var(--accent)]"
        />
        上記の内容を確認し、同意します
      </label>
      <FormError message={state?.error} />
      <SubmitButton
        className="btn-primary h-12 w-full text-[15px]"
        pendingText="保存中…"
      >
        署名して同意する
      </SubmitButton>
    </KeepForm>
  );
}
