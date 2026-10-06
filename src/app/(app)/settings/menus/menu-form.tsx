"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { saveMenu, toggleMenu, type SettingsState } from "../actions";

type Menu = {
  id: number;
  name: string;
  category: string;
  price: number;
  durationMin: number;
  cycleDays: number | null;
  active: boolean;
  sortOrder: number;
};

export function MenuForm({ menu, nextSortOrder, children }: { menu?: Menu; nextSortOrder?: number; children?: React.ReactNode }) {
  const [state, action] = useActionState<SettingsState, FormData>(saveMenu.bind(null, menu?.id ?? null), null);
  return (
    <div className={`card space-y-3 ${menu && !menu.active ? "opacity-60" : ""}`}>
      <KeepForm action={action} className="space-y-2">
        <input type="hidden" name="sortOrder" value={menu?.sortOrder ?? nextSortOrder ?? 0} />
        <div className="grid grid-cols-[1fr_8rem] gap-2">
          <input name="name" className="field" defaultValue={menu?.name} placeholder="メニュー名" aria-label="メニュー名" required />
          <select name="category" className="field" defaultValue={menu?.category ?? "cut"} aria-label="カテゴリ">
            {Object.entries(MENU_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-[12px] text-soft">
            料金(円)
            <input name="price" type="number" inputMode="numeric" className="field mt-0.5" defaultValue={menu?.price} required />
          </label>
          <label className="text-[12px] text-soft">
            所要(分)
            <input name="durationMin" type="number" inputMode="numeric" step={5} className="field mt-0.5" defaultValue={menu?.durationMin} required />
          </label>
          <label className="text-[12px] text-soft">
            再来店(日)
            <input name="cycleDays" type="number" inputMode="numeric" className="field mt-0.5" defaultValue={menu?.cycleDays ?? ""} placeholder="—" />
          </label>
        </div>
        <FormError message={state?.error} />
        <div className="flex items-center gap-2">
          {state?.ok && <span className="text-xs text-success">保存しました</span>}
          {menu && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => toggleMenu(menu.id, !menu.active)}
            >
              {menu.active ? "休止する" : "再開する"}
            </button>
          )}
          <SubmitButton className="btn-secondary ml-auto min-h-9 px-4">{menu ? "保存" : "追加"}</SubmitButton>
        </div>
      </KeepForm>
      {children}
    </div>
  );
}
