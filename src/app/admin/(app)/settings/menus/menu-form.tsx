"use client";

import { useActionState, useEffect, useState } from "react";
import { StepsEditor } from "@/components/steps/steps-editor";
import { type ServiceStep, stepsDuration, stepsOf } from "@/lib/domain/steps";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { createSubscriptionMenu, saveMenu, toggleMenu, type SettingsState } from "../actions";

export type Menu = {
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
  discountExempt: boolean;
  isSubscription: boolean;
  subscribeUrl: string | null;
  cancelUrl: string | null;
};

/**
 * メニューの編集フォーム(一覧の行を開いたとき・追加のとき)。枠は呼び出し側が持つ。
 * 保存できたら onSaved を呼ぶ(一覧で行を閉じる)
 */
export function MenuForm({
  menu,
  nextSortOrder,
  onSaved,
  onCancel,
  onSubscriptionCreated,
  extraActions,
  children,
}: {
  menu?: Menu;
  nextSortOrder?: number;
  onSaved?: () => void;
  onCancel?: () => void;
  /** 「サブスク版を作る」で作ったメニューの ID(一覧でそのメニューを開く) */
  onSubscriptionCreated?: (id: number) => void;
  /** 保存ボタンの並びに足すもの(表示順の ↑↓ など) */
  extraActions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const [state, action] = useActionState<SettingsState, FormData>(saveMenu.bind(null, menu?.id ?? null), null);
  // 工程(名前・分数・手が空く)。旧形式の放置時間しか無いメニューは 施術 → 放置 → 仕上げ に変換して表示
  const [steps, setSteps] = useState<ServiceStep[]>(() => (menu ? stepsOf(menu) : [{ name: "施術", durationMin: 60, free: false }]));
  const total = stepsDuration(steps);
  const [subError, setSubError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const sub = Boolean(menu?.isSubscription);
  useEffect(() => {
    if (state?.ok) onSaved?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 保存結果が変わったときだけ
  }, [state]);
  return (
    <div className="space-y-3">
      <KeepForm action={action} className="space-y-2">
        <input type="hidden" name="sortOrder" value={menu?.sortOrder ?? nextSortOrder ?? 0} />
        <div className="grid grid-cols-[1fr_8rem] gap-2">
          <label className="text-[12px] text-soft">
            メニュー名
            <input name="name" className="field mt-0.5" defaultValue={menu?.name} placeholder="例: カット" required autoFocus={!menu} />
          </label>
          <label className="text-[12px] text-soft">
            カテゴリ
            <select name="category" className="field mt-0.5" defaultValue={menu?.category ?? "cut"}>
              {Object.entries(MENU_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-[12px] text-soft">
            {sub ? "月額(円)" : "料金(円)"}
            <input name="price" type="number" inputMode="numeric" className="field mt-0.5" defaultValue={menu?.price} required />
          </label>
          <label className="text-[12px] text-soft">
            所要(分) = 工程の合計
            <input type="number" className="field mt-0.5 tabular-nums text-subtle" value={total} readOnly aria-label="所要時間(工程の合計)" />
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
        {sub && (
          <div className="space-y-2 rounded-lg border border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] p-2.5">
            <p className="text-[12px] leading-relaxed text-[var(--tag-purple-text)]">
              サブスクメニュー: 加入中のお客様だけが、開始日から 30 日ごとに 1 回、0 円で予約できます。料金は月額として表示用に使い、予約・会計では 0 円になります。
              {!menu?.subscribeUrl && " 登録用・解除用の URL を入れて保存すると使えるようになります。"}
            </p>
            <label className="block text-[12px] text-soft">
              登録用 URL（必須）
              <input name="subscribeUrl" type="url" className="field mt-0.5" defaultValue={menu?.subscribeUrl ?? ""} placeholder="https://" required />
            </label>
            <label className="block text-[12px] text-soft">
              解除用 URL（必須・お客様がマイページでキャンセルするときに開きます）
              <input name="cancelUrl" type="url" className="field mt-0.5" defaultValue={menu?.cancelUrl ?? ""} placeholder="https://" required />
            </label>
          </div>
        )}
        <label className="flex items-center gap-2 text-[13px]">
          <input name="bookable" type="checkbox" defaultChecked={menu?.bookable ?? true} className="size-4 accent-[var(--accent)]" />
          {sub ? "Web 予約に出す（加入中のお客様だけに表示）" : "Web 予約に出す"}
        </label>
        <label className="flex items-start gap-2 text-[13px]">
          <input name="discountExempt" type="checkbox" defaultChecked={menu?.discountExempt ?? false} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            割引対象外
            <span className="block text-[11px] text-subtle">会計で合計に対する割引（% / 円）をかけるとき、このメニューの金額を対象に含めません</span>
          </span>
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
        <FormError message={state?.error ?? subError} />
        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton className="btn-primary min-h-9 px-5">{menu ? "保存" : "追加"}</SubmitButton>
          {onCancel && (
            <button type="button" className="btn-ghost" onClick={onCancel}>
              キャンセル
            </button>
          )}
          {extraActions}
          {menu && !sub && (
            <button
              type="button"
              className="btn-ghost"
              disabled={creating}
              onClick={async () => {
                setCreating(true);
                setSubError(null);
                const res = await createSubscriptionMenu(menu.id);
                setCreating(false);
                if ("error" in res) setSubError(res.error);
                else onSubscriptionCreated?.(res.id);
              }}
            >
              {creating ? "作成中…" : "サブスク版を作る"}
            </button>
          )}
          {menu && (
            <button type="button" className="btn-ghost ml-auto text-subtle" onClick={() => toggleMenu(menu.id, !menu.active)}>
              {menu.active ? "停止する" : "再開する"}
            </button>
          )}
        </div>
      </KeepForm>
      {children}
    </div>
  );
}
