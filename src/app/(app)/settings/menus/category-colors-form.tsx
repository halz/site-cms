"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { CATEGORY_TONE_OPTIONS, type CategoryColors, MENU_CATEGORIES, MENU_CATEGORY_LABELS, tagStyle } from "@/lib/labels";
import { saveCategoryColors, type SettingsState } from "../actions";

/** カテゴリごとの色。タイムラインの予約ブロックは先頭メニューのカテゴリの色で塗られる */
export function CategoryColorsForm({ colors }: { colors: CategoryColors }) {
  const [state, action] = useActionState<SettingsState, FormData>(saveCategoryColors, null);
  return (
    <KeepForm action={action} className="card space-y-3">
      <div>
        <h2 className="section-title">カテゴリの色</h2>
        <p className="mt-1 text-xs text-muted-foreground">タイムラインの予約は、先頭メニューのカテゴリの色で表示されます。</p>
      </div>
      <div className="space-y-2">
        {MENU_CATEGORIES.map((c) => (
          <fieldset key={c} className="flex flex-wrap items-center gap-2">
            <legend className="sr-only">{MENU_CATEGORY_LABELS[c]}</legend>
            <span className="w-32 shrink-0 text-[13px] font-medium">{MENU_CATEGORY_LABELS[c]}</span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_TONE_OPTIONS.map((o) => (
                <label key={o.tone} className="cursor-pointer" title={o.label}>
                  <input type="radio" name={`color_${c}`} value={o.tone} defaultChecked={colors[c] === o.tone} className="peer sr-only" />
                  <span
                    className="inline-flex h-8 min-w-12 items-center justify-center rounded-md border px-2 text-[12px] opacity-60 transition peer-checked:opacity-100 peer-checked:ring-2 peer-checked:ring-primary peer-checked:ring-offset-1 peer-focus-visible:ring-2 peer-focus-visible:ring-primary"
                    style={tagStyle(o.tone)}
                  >
                    {o.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">保存しました</p>}
      <SubmitButton className="btn-primary">色を保存</SubmitButton>
    </KeepForm>
  );
}
