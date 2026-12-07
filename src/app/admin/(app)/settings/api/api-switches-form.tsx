"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { ApiSwitchInfo, ApiSwitches } from "@/lib/domain/api-switches";
import { saveApiSwitchesAction, type ApiSwitchesState } from "./actions";

/** API ごとのオン・オフ(チェックが付いた API だけ使える) */
export function ApiSwitchesForm({ switches, items }: { switches: ApiSwitches; items: readonly ApiSwitchInfo[] }) {
  const [state, action] = useActionState<ApiSwitchesState, FormData>(saveApiSwitchesAction, null);
  return (
    <KeepForm action={action} className="card space-y-4">
      <h2 className="section-title">使う API</h2>
      {items.map((i) => (
        <label key={i.key} className="flex items-start gap-3 text-[14px]">
          <input type="checkbox" role="switch" name={i.key} defaultChecked={switches[i.key]} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            {i.label}
            <span className="block text-[12px] leading-relaxed text-soft">{i.description}</span>
            <code className="block text-[12px] text-subtle">{i.paths.join("・")}</code>
          </span>
        </label>
      ))}
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">保存</SubmitButton>
    </KeepForm>
  );
}
