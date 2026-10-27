"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { ConsentSettings } from "@/lib/domain/consent";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { saveConsentForm, type ConsentFormState } from "./actions";

export function ConsentForm({ c }: { c: ConsentSettings }) {
  const [state, action] = useActionState<ConsentFormState, FormData>(saveConsentForm, null);
  return (
    <KeepForm action={action} className="card space-y-4">
      <label className="block text-[12px] text-soft">
        タイトル
        <input name="title" defaultValue={c.title} maxLength={80} required className="field mt-0.5" />
      </label>
      <label className="block text-[12px] text-soft">
        本文（改行で段落。署名した時点の文面が記録に残ります）
        <textarea name="body" defaultValue={c.body} rows={14} maxLength={5000} required className="field mt-0.5 text-[14px] leading-relaxed" />
      </label>
      <fieldset>
        <legend className="text-[12px] text-soft">同意書が必要なメニューの分類</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2 text-[14px]">
          {Object.entries(MENU_CATEGORY_LABELS).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5">
              <input type="checkbox" name="categories" value={key} defaultChecked={c.categories.includes(key)} className="size-4 accent-[var(--accent)]" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <div className="flex justify-end">
        <SubmitButton className="btn-primary px-5">保存</SubmitButton>
      </div>
    </KeepForm>
  );
}
