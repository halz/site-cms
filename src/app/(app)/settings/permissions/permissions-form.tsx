"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { PermissionSettings } from "@/lib/domain/permissions";
import { savePermissions, type PermissionsState } from "./actions";

export function PermissionsForm({ p }: { p: PermissionSettings }) {
  const [state, action] = useActionState<PermissionsState, FormData>(savePermissions, null);
  return (
    <KeepForm action={action} className="card space-y-4">
      <h2 className="section-title">スタッフ（共通パスワードでのログイン）に許可する操作</h2>
      <label className="flex items-start gap-2 text-[14px]">
        <input type="checkbox" name="staffCanEditSale" defaultChecked={p.staffCanEditSale} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          会計の修正
          <span className="block text-[12px] leading-relaxed text-soft">会計後に明細・金額・支払方法を直せるようにします（予約詳細・会計履歴の「会計を修正」）。</span>
        </span>
      </label>
      <label className="flex items-start gap-2 text-[14px]">
        <input type="checkbox" name="staffCanVoidSale" defaultChecked={p.staffCanVoidSale} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          会計の削除
          <span className="block text-[12px] leading-relaxed text-soft">会計を取り消せるようにします（予約詳細・会計履歴の「会計を削除」）。</span>
        </span>
      </label>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <SubmitButton className="btn-primary" pendingText="保存中…">
        保存
      </SubmitButton>
    </KeepForm>
  );
}
