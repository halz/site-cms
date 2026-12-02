"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { saveStaff, type StaffState } from "./actions";

export function StaffForm({ s, nextSortOrder }: { s?: { id: number; name: string; role: string | null; active: boolean; sortOrder: number }; nextSortOrder?: number }) {
  const [state, action] = useActionState<StaffState, FormData>(saveStaff.bind(null, s?.id ?? null), null);
  return (
    <KeepForm action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="sortOrder" value={s?.sortOrder ?? nextSortOrder ?? 0} />
      <label className="min-w-[140px] flex-1 text-[12px] text-soft">
        お名前
        <input name="name" className="field mt-0.5" defaultValue={s?.name} placeholder="例: 田中" required maxLength={30} />
      </label>
      <label className="min-w-[120px] flex-1 text-[12px] text-soft">
        役割（任意）
        <input name="role" className="field mt-0.5" defaultValue={s?.role ?? ""} placeholder="スタイリスト" maxLength={30} />
      </label>
      <SubmitButton className="btn-secondary">{s ? "保存" : "追加"}</SubmitButton>
      {state?.ok && <span className="text-[12px] text-success">保存しました</span>}
      <FormError message={state?.error} />
    </KeepForm>
  );
}
