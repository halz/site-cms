"use client";

import { useActionState, useState } from "react";
import { StepsEditor } from "@/components/steps/steps-editor";
import { type ServiceStep, stepsDuration, stepsOf } from "@/lib/domain/steps";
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
  steps: ServiceStep[] | null;
  bookable: boolean;
  description: string | null;
  active: boolean;
  sortOrder: number;
};

export function MenuForm({ menu, nextSortOrder, children }: { menu?: Menu; nextSortOrder?: number; children?: React.ReactNode }) {
  const [state, action] = useActionState<SettingsState, FormData>(saveMenu.bind(null, menu?.id ?? null), null);
  // 工程(名前・分数・手が空く)。旧形式の放置時間しか無いメニューは 施術 → 放置 → 仕上げ に変換して表示
  const [steps, setSteps] = useState<ServiceStep[]>(() => (menu ? stepsOf(menu) : [{ name: "施術", durationMin: 60, free: false }]));
  const total = stepsDuration(steps);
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
            <input type="number" className="field mt-0.5 tabular-nums" value={total} readOnly aria-label="所要時間(工程の合計)" />
            <input type="hidden" name="durationMin" value={total} />
          </label>
          <label className="text-[12px] text-soft">
            再来店(日)
            <input name="cycleDays" type="number" inputMode="numeric" className="field mt-0.5" defaultValue={menu?.cycleDays ?? ""} placeholder="—" />
          </label>
        </div>
        <div className="rounded-lg border border-border p-2.5">
          <p className="mb-1.5 text-[12px] text-soft">
            工程 <span className="text-subtle">— 境界をドラッグするか分数を入力。「手が空く」工程（放置など）の時間は別のお客様を入れられます</span>
          </p>
          <input type="hidden" name="steps" value={JSON.stringify(steps)} />
          <StepsEditor steps={steps} onChange={setSteps} />
        </div>
        <label className="flex items-center gap-2 text-[13px]">
          <input name="bookable" type="checkbox" defaultChecked={menu?.bookable ?? true} className="size-4 accent-[var(--accent)]" />
          Web 予約に出す
        </label>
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
