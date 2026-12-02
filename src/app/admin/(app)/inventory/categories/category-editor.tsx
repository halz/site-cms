"use client";

import { useActionState, useTransition } from "react";
import { ChevronDown, ChevronUp, TrashIcon } from "@/components/icons";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { addCategory, deleteCategory, moveCategory, renameCategory, type FormState } from "../actions";

type Category = { id: number; name: string; count: number };

export function CategoryEditor({ categories }: { categories: Category[] }) {
  const [state, action] = useActionState<FormState, FormData>(addCategory, null);
  const [, start] = useTransition();
  return (
    <div className="space-y-4">
      {categories.length > 0 && (
        <ul className="list">
          {categories.map((c, i) => (
            <li key={c.id} className="flex items-center gap-1.5 px-3 py-2">
              <input
                defaultValue={c.name}
                aria-label="カテゴリ名"
                className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1.5 text-[14px] outline-none focus:bg-secondary"
                onBlur={(e) => e.target.value.trim() !== c.name && start(() => renameCategory(c.id, e.target.value))}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
              <span className="count-badge">{c.count}</span>
              <button type="button" className="btn-icon-ghost" disabled={i === 0} onClick={() => start(() => moveCategory(c.id, -1))} aria-label="上へ">
                <ChevronUp />
              </button>
              <button
                type="button"
                className="btn-icon-ghost"
                disabled={i === categories.length - 1}
                onClick={() => start(() => moveCategory(c.id, 1))}
                aria-label="下へ"
              >
                <ChevronDown />
              </button>
              <button
                type="button"
                className="btn-icon-ghost hover:text-danger"
                aria-label="削除"
                onClick={() => {
                  if (confirm(`「${c.name}」を削除しますか？${c.count ? `\n${c.count}件の品目は未分類になります` : ""}`))
                    start(() => deleteCategory(c.id));
                }}
              >
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <KeepForm key={categories.length} action={action} className="card space-y-2">
        <label className="label" htmlFor="new-category">カテゴリを追加</label>
        <div className="flex gap-2">
          <input id="new-category" name="name" className="field" placeholder="例: カラー剤" required />
          <SubmitButton className="btn-primary h-auto min-h-9 px-4" pendingText="追加中…">
            追加
          </SubmitButton>
        </div>
        <FormError message={state?.error} />
      </KeepForm>
    </div>
  );
}
