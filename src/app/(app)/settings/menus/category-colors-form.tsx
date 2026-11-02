"use client";

import { useActionState } from "react";
import { ColorChip } from "@/components/color-chip";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { type CategoryColors, MENU_CATEGORIES, MENU_CATEGORY_LABELS } from "@/lib/labels";
import { saveCategoryColors, type SettingsState } from "../actions";

/** カテゴリごとの色。タイムラインの予約ブロックは先頭メニューのカテゴリの色で塗られる */
export function CategoryColorsForm({ colors }: { colors: CategoryColors }) {
  const [state, action] = useActionState<SettingsState, FormData>(saveCategoryColors, null);
  return (
    <KeepForm action={action} className="card space-y-3">
      <div>
        <h2 className="section-title">カテゴリの色</h2>
        <p className="mt-1 text-xs text-muted-foreground">タイムラインの予約は、先頭メニューのカテゴリの色で表示されます。チップを押して色を選んでください。</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {MENU_CATEGORIES.map((c) => (
          <div key={c} className="flex items-center gap-3">
            <span className="w-36 shrink-0 text-[13px] font-medium">{MENU_CATEGORY_LABELS[c]}</span>
            <ColorChip name={`color_${c}`} value={colors[c]} label={`${MENU_CATEGORY_LABELS[c]} の色`} />
          </div>
        ))}
      </div>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">保存しました</p>}
      <SubmitButton className="btn-primary">色を保存</SubmitButton>
    </KeepForm>
  );
}
