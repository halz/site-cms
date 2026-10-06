"use client";

import { useActionState, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { adjustStock, toggleItem, type FormState } from "../actions";

const MODES = [
  ["use", "使用・廃棄"],
  ["add", "追加"],
  ["set", "実数に合わせる"],
] as const;

export function AdjustForm({ itemId, unit, active }: { itemId: number; unit: string; active: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(adjustStock.bind(null, itemId), null);
  const [mode, setMode] = useState<(typeof MODES)[number][0]>("use");
  return (
    <KeepForm action={action} className="space-y-2.5">
      <div className="grid grid-cols-3 gap-1.5">
        {MODES.map(([k, label]) => (
          <label key={k} className="choice px-1.5 text-center">
            <input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          name="quantity"
          inputMode="decimal"
          className="field tabular-nums"
          placeholder={mode === "set" ? "数えた数" : "数量"}
          aria-label="数量"
          required
        />
        <span className="shrink-0 text-[13px] text-soft">{unit}</span>
      </div>
      <input name="note" className="field" placeholder="メモ(任意)" aria-label="メモ" />
      <FormError message={state?.error} />
      <div className="flex items-center gap-2">
        {state?.ok && <span className="text-xs text-success">{state.message}</span>}
        <button type="button" className="btn-ghost" onClick={() => toggleItem(itemId, !active)}>
          {active ? "使わなくなった" : "使用を再開"}
        </button>
        <SubmitButton className="btn-secondary ml-auto px-4">在庫を更新</SubmitButton>
      </div>
    </KeepForm>
  );
}
