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
  bookingConfirmed: "Web 予約の確定（LINE で自動送信）",
  bookingDeclined: "Web 予約のお断り（LINE で自動送信。{reason} にお断りの理由）",
  bookingProposed: "Web 予約への日時提案（LINE で自動送信。{origDate}{origTime} が元の希望、{url} がマイページ）",
  bookingRequested: "Web 予約のリクエスト受付（LINE 連携で「受付のお知らせを Push」をオンにしたとき自動送信）",
} as const;

/** cms = CMS モード(サイトの管理画面): サロンの項目は出さず、今の値をそのまま送る(保存の検査を変えないため) */
export function SettingsForm({ settings, cms = false }: { settings: ShopSettings; cms?: boolean }) {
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
        <div>
          <label className="label" htmlFor="shopAddress">{cms ? "住所" : "住所（レシート・領収書に表示）"}</label>
          <input id="shopAddress" name="shopAddress" className="field" maxLength={120} defaultValue={settings.shopAddress} placeholder="例: 東京都渋谷区…" />
        </div>
        {cms ? (
          <>
            <input type="hidden" name="invoiceNumber" value={settings.invoiceNumber} />
            <input type="hidden" name="receiptFooter" value={settings.receiptFooter} />
          </>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="invoiceNumber">登録番号（インボイス・任意）</label>
              <input id="invoiceNumber" name="invoiceNumber" className="field tabular-nums" maxLength={20} defaultValue={settings.invoiceNumber} placeholder="T1234567890123" />
            </div>
            <div>
              <label className="label" htmlFor="receiptFooter">レシートの一言</label>
              <input id="receiptFooter" name="receiptFooter" className="field" maxLength={200} defaultValue={settings.receiptFooter} />
            </div>
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">{cms ? "営業時間" : "営業時間・予約"}</h2>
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
          <div className="grid max-w-sm grid-cols-7 gap-1.5">
            {WEEKDAYS.map((w, i) => (
              <label key={i} className="choice h-10 px-0">
                <input type="checkbox" name="closedWeekdays" value={i} defaultChecked={settings.closedWeekdays.includes(i)} className="sr-only" />
                {w}
              </label>
            ))}
          </div>
        </div>
        {cms ? (
          <>
            <input type="hidden" name="slotStepMin" value={settings.slotStepMin} />
            <input type="hidden" name="defaultCycleDays" value={settings.defaultCycleDays} />
            <input type="hidden" name="maxParallel" value={settings.maxParallel} />
          </>
        ) : (
          <>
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
            <p className="text-xs text-muted-foreground">
              放置時間中の並行作業を考え、この人数までは予約の重なりを自動で許可します。超える場合は確認してから登録できます。再来店の目安はメニューごとにも設定でき、未設定のメニューにはこの日数を使います。
            </p>
          </>
        )}
      </section>

      {cms ? (
        (Object.keys(TEMPLATE_LABELS) as (keyof typeof TEMPLATE_LABELS)[]).map((k) => <input key={k} type="hidden" name={`tpl_${k}`} value={settings.templates[k]} />)
      ) : (
        <section className="card space-y-3">
          <h2 className="section-title">連絡文面テンプレート</h2>
          <p className="text-xs text-muted-foreground">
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
              <textarea id={`tpl_${k}`} name={`tpl_${k}`} rows={4} className="field text-[13px] leading-relaxed" defaultValue={settings.templates[k]} />
            </div>
          ))}
        </section>
      )}

      <FormError message={state?.error} />
      {state?.ok && <p className="text-sm text-success">保存しました</p>}
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">設定を保存</SubmitButton>
    </KeepForm>
  );
}
