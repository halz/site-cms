"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { TEMPLATE_VARIABLES } from "@/lib/domain/template";
import { minToHm } from "@/lib/domain/time";
import type { ShopSettings } from "@/lib/settings";
import { saveShopSettings, type SettingsState } from "./actions";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
const TEMPLATE_LABELS = {
  reminder: "前日リマインド",
  thanks: "来店お礼",
  revisit: "再来店フォロー",
  birthday: "誕生月",
} as const;

export function SettingsForm({ settings }: { settings: ShopSettings }) {
  const [state, action] = useActionState<SettingsState, FormData>(saveShopSettings, null);
  return (
    <KeepForm action={action} className="space-y-4">
      <section className="card space-y-3">
        <h2 className="section-title">店舗情報</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="shopName">店舗名</label>
            <input id="shopName" name="shopName" className="field" defaultValue={settings.shopName} />
          </div>
          <div>
            <label className="label" htmlFor="shopPhone">電話番号</label>
            <input id="shopPhone" name="shopPhone" type="tel" className="field" defaultValue={settings.shopPhone} />
          </div>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">営業時間・予約</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="open">開店</label>
            <input id="open" name="open" type="time" className="field" defaultValue={minToHm(settings.openMin)} />
          </div>
          <div>
            <label className="label" htmlFor="close">閉店</label>
            <input id="close" name="close" type="time" className="field" defaultValue={minToHm(settings.closeMin)} />
          </div>
        </div>
        <div>
          <span className="label">定休日</span>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((w, i) => (
              <label key={i} className="flex size-10 cursor-pointer items-center justify-center rounded-xl border border-line text-sm has-checked:border-accent has-checked:bg-accent-soft has-checked:font-bold has-checked:text-accent">
                <input type="checkbox" name="closedWeekdays" value={i} defaultChecked={settings.closedWeekdays.includes(i)} className="sr-only" />
                {w}
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="slotStepMin">予約時刻の刻み（分）</label>
            <input id="slotStepMin" name="slotStepMin" type="number" className="field" defaultValue={settings.slotStepMin} />
          </div>
          <div>
            <label className="label" htmlFor="defaultCycleDays">再来店の目安（日）</label>
            <input id="defaultCycleDays" name="defaultCycleDays" type="number" className="field" defaultValue={settings.defaultCycleDays} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="maxParallel">同時に施術できる人数</label>
          <input id="maxParallel" name="maxParallel" type="number" min={1} max={5} className="field" defaultValue={settings.maxParallel} />
        </div>
        <p className="text-xs text-muted">
          放置時間中の並行作業を考え、この人数までは予約の重なりを自動で許可します。超える場合は確認してから登録できます。再来店の目安はメニューごとにも設定でき、未設定のメニューにはこの日数を使います。
        </p>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">連絡文面テンプレート</h2>
        <p className="text-xs text-muted">
          使える差し込み：
          {Object.entries(TEMPLATE_VARIABLES).map(([k, v]) => (
            <span key={k} className="mr-2 inline-block">
              <code className="rounded bg-surface-2 px-1">{`{${k}}`}</code> {v}
            </span>
          ))}
        </p>
        {(Object.keys(TEMPLATE_LABELS) as (keyof typeof TEMPLATE_LABELS)[]).map((k) => (
          <div key={k}>
            <label className="label" htmlFor={`tpl_${k}`}>{TEMPLATE_LABELS[k]}</label>
            <textarea id={`tpl_${k}`} name={`tpl_${k}`} rows={4} className="field text-sm" defaultValue={settings.templates[k]} />
          </div>
        ))}
      </section>

      <FormError message={state?.error} />
      {state?.ok && <p className="text-sm text-[var(--st-done)]">保存しました</p>}
      <SubmitButton className="btn-primary w-full">設定を保存</SubmitButton>
    </KeepForm>
  );
}
