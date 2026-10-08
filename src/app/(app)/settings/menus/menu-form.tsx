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
  processStartMin: number | null;
  processMin: number | null;
  bookable: boolean;
  description: string | null;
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
        <div className="grid grid-cols-[1fr_1fr] gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-[12px] text-soft">
            放置 開始(何分後)
            <input name="processStartMin" type="number" inputMode="numeric" step={5} className="field mt-0.5" defaultValue={menu?.processStartMin ?? ""} placeholder="なし" />
          </label>
          <label className="text-[12px] text-soft">
            放置(何分間)
            <input name="processMin" type="number" inputMode="numeric" step={5} className="field mt-0.5" defaultValue={menu?.processMin ?? ""} placeholder="なし" />
          </label>
          <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-[13px] sm:col-span-1">
            <input name="bookable" type="checkbox" defaultChecked={menu?.bookable ?? true} className="size-4 accent-[var(--accent)]" />
            Web 予約に出す
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-subtle">
          放置時間（カラーの放置など手が空く時間）には、別のお客様の施術を入れられます。空欄なら施術中は手が空かない扱いです。
        </p>
        <textarea
          name="description"
          rows={2}
          maxLength={300}
          className="field"
          defaultValue={menu?.description ?? ""}
          placeholder="Web 予約での説明（任意）例: シャンプー・ブロー込み"
          aria-label="Web 予約での説明"
        />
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
