"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { saveSupplier, type SupplierFormState } from "./actions";

type Supplier = {
  id: number;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  terms: string | null;
  notes: string | null;
};

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const [state, action] = useActionState<SupplierFormState, FormData>(saveSupplier.bind(null, supplier?.id ?? null), null);
  return (
    <KeepForm action={action} className="card space-y-3">
      <Field name="name" label="仕入先名 *" defaultValue={supplier?.name} placeholder="例: ABC美容商事" required />
      <div className="grid grid-cols-2 gap-3">
        <Field name="contactName" label="担当者" defaultValue={supplier?.contactName} />
        <Field name="phone" label="電話番号" type="tel" defaultValue={supplier?.phone} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="email" label="メール(発注先)" type="email" defaultValue={supplier?.email} />
        <Field name="website" label="URL(発注サイト)" type="url" defaultValue={supplier?.website} placeholder="https://" />
      </div>
      <Field name="address" label="住所" defaultValue={supplier?.address} />
      <Field name="terms" label="取引条件" defaultValue={supplier?.terms} placeholder="例: 月末締め翌月末払い・3,000円以上送料無料・火曜配送" />
      <div>
        <label className="label" htmlFor="notes">メモ</label>
        <textarea id="notes" name="notes" rows={3} className="field" defaultValue={supplier?.notes ?? ""} />
      </div>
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
