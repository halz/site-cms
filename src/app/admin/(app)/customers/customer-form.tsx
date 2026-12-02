"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { saveCustomer, type CustomerFormState } from "./actions";

type Customer = {
  id: number;
  name: string;
  kana: string | null;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  source: string | null;
  notes: string | null;
  allowContact: boolean;
};

export function CustomerForm({ customer }: { customer?: Customer }) {
  const [state, action] = useActionState<CustomerFormState, FormData>(saveCustomer.bind(null, customer?.id ?? null), null);
  return (
    <KeepForm action={action} className="card space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field name="name" label="お名前 *" defaultValue={customer?.name} required />
        <Field name="kana" label="ふりがな" defaultValue={customer?.kana} />
      </div>
      <Field name="phone" label="電話番号" type="tel" defaultValue={customer?.phone} />
      <Field name="email" label="メールアドレス" type="email" defaultValue={customer?.email} />
      <div className="grid grid-cols-2 gap-3">
        <Field name="birthday" label="誕生日" type="date" defaultValue={customer?.birthday} />
        <Field name="source" label="来店のきっかけ" defaultValue={customer?.source} placeholder="紹介・Instagram 等" />
      </div>
      <div>
        <label className="label" htmlFor="notes">メモ（好み・注意事項・アレルギー等）</label>
        <textarea id="notes" name="notes" rows={3} className="field" defaultValue={customer?.notes ?? ""} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="allowContact" defaultChecked={customer?.allowContact ?? true} className="checkbox" />
        リマインド・お知らせの連絡をしてよい
      </label>
      <FormError message={state?.error} />
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">保存</SubmitButton>
    </KeepForm>
  );
}

function Field({
  name,
  label,
  defaultValue,
  ...rest
}: { name: string; label: string; defaultValue?: string | null } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue">) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} className="field" defaultValue={defaultValue ?? ""} {...rest} />
    </div>
  );
}
