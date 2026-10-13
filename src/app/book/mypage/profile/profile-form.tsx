"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { updateMyProfile, type ProfileState } from "../../actions";

type P = { name: string; kana: string; phone: string; birthday: string; allowContact: boolean };

export function ProfileForm({ p, today }: { p: P; today: string }) {
  const [state, action] = useActionState<ProfileState, FormData>(updateMyProfile, null);
  return (
    <KeepForm action={action} className="card space-y-3">
      <label className="block">
        <span className="label">お名前</span>
        <input name="name" className="field" defaultValue={p.name} required maxLength={50} autoComplete="name" />
      </label>
      <label className="block">
        <span className="label">フリガナ</span>
        <input name="kana" className="field" defaultValue={p.kana} maxLength={50} />
      </label>
      <label className="block">
        <span className="label">電話番号</span>
        <input name="phone" type="tel" inputMode="tel" className="field" defaultValue={p.phone} required autoComplete="tel" />
      </label>
      <label className="block">
        <span className="label">
          生年月日<span className="ml-1 text-danger">必須</span>（お誕生月のご案内に使います）
        </span>
        <input name="birthday" type="date" className="field" defaultValue={p.birthday} min="1900-01-01" max={today} required autoComplete="bday" />
      </label>
      <label className="flex items-center gap-2 text-[14px]">
        <input type="checkbox" name="allowContact" defaultChecked={p.allowContact} className="size-5 accent-[var(--accent)]" />
        サロンからのお知らせを受け取る
      </label>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">保存しました</p>}
      <SubmitButton className="btn-primary h-11 w-full text-[14px]">保存</SubmitButton>
    </KeepForm>
  );
}
