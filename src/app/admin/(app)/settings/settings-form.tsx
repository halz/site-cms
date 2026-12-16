"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { minToHm } from "@/lib/domain/time";
import type { ShopSettings } from "@/lib/settings";
import type { ShopFrom } from "@/lib/shop-info";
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

/** サロン時代の項目(レシート・予約・連絡文面)は画面に出さず、今の値をそのまま送る(保存の検査を変えないため) */
export type ShopInherit = { from: ShopFrom; values: ShopSettings; mycrmUrl: string | null };

/** MyCRM から反映している項目の札(読むだけ)と、MyCRM で変えるためのリンク */
function FromMycrm({ url }: { url: string | null }) {
  return (
    <p className="mt-1 text-[12px] leading-relaxed text-soft" data-from-mycrm>
      MyCRM から反映しています
      {url && (
        <>
          {" "}
          <a href={url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center underline sm:min-h-0">
            MyCRM で変える
          </a>
        </>
      )}
    </p>
  );
}

/** MyCRM から反映している項目の値。入力欄に見えないよう、ただの文字で出す(長い店名・住所も、折り返して全部読める) */
function Inherited({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="min-w-0 whitespace-pre-wrap break-words text-[14px] leading-relaxed" data-inherited>
      {children}
    </p>
  );
}

/** inherit が無い(連携していない)ときは、いままでどおり全部を直せる。MyCRM から反映している項目は読むだけ(名前を付けず送らない。保存は、サーバーが自分の値のまま残す) */
export function SettingsForm({ settings, inherit }: { settings: ShopSettings; inherit?: ShopInherit }) {
  const from = inherit?.from;
  const v = inherit?.values ?? settings;
  const url = inherit?.mycrmUrl ?? null;
  const [state, action] = useActionState<SettingsState, FormData>(saveShopSettings, null);
  return (
    <KeepForm action={action} className="space-y-4">
      <section className="card space-y-3">
        <h2 className="section-title">店舗情報</h2>
        {/* 狭い幅では、電話番号の欄を少し広げる(「090-1234-5678」が欠けない) */}
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] max-[360px]:grid-cols-1!">
          <div>
            {from?.name ? <span className="label">店舗名</span> : <label className="label" htmlFor="shopName">店舗名</label>}
            {from?.name ? (
              <Inherited id="shopName">{v.shopName}</Inherited>
            ) : (
              <input id="shopName" name="shopName" className="field" defaultValue={settings.shopName} placeholder="例: 山田食堂" />
            )}
            {from?.name && <FromMycrm url={url} />}
          </div>
          <div>
            {from?.phone ? <span className="label">電話番号</span> : <label className="label" htmlFor="shopPhone">電話番号</label>}
            {from?.phone ? (
              <Inherited id="shopPhone">{v.shopPhone}</Inherited>
            ) : (
              <input id="shopPhone" name="shopPhone" type="tel" className="field" defaultValue={settings.shopPhone} aria-describedby="shopPhoneNote" />
            )}
            {from?.phone && <FromMycrm url={url} />}
          </div>
          {!from?.phone && <p id="shopPhoneNote" className="col-span-full -mt-1.5 text-[12px] leading-relaxed text-soft [word-break:auto-phrase]">番号だけを入れてください。受付時間などの補足は、ページの「基本情報の表」に項目を追加して書けます</p>}
        </div>
        <div>
          {from?.address ? <span className="label">住所</span> : <label className="label" htmlFor="shopAddress">住所</label>}
          {from?.address ? (
            <Inherited id="shopAddress">{v.shopAddress}</Inherited>
          ) : (
            <input id="shopAddress" name="shopAddress" className="field" maxLength={120} defaultValue={settings.shopAddress} placeholder="例: 東京都渋谷区…" />
          )}
          {from?.address && <FromMycrm url={url} />}
        </div>
        <>
          <input type="hidden" name="invoiceNumber" value={settings.invoiceNumber} />
          <input type="hidden" name="receiptFooter" value={settings.receiptFooter} />
        </>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">営業時間</h2>
        <div className="grid grid-cols-2 gap-3 max-[360px]:grid-cols-1">
          <div>
            {from?.hours ? <span className="label">開店</span> : <label className="label" htmlFor="open">開店</label>}
            {from?.hours ? <Inherited id="open">{minToHm(v.openMin)}</Inherited> : <input id="open" name="open" type="time" className="field" defaultValue={minToHm(settings.openMin)} />}
          </div>
          <div>
            {from?.hours ? <span className="label">閉店</span> : <label className="label" htmlFor="close">閉店</label>}
            {from?.hours ? <Inherited id="close">{minToHm(v.closeMin)}</Inherited> : <input id="close" name="close" type="time" className="field" defaultValue={minToHm(settings.closeMin)} />}
          </div>
        </div>
        <div>
          <span className="label">定休日</span>
          {from?.hours ? (
            <Inherited id="closedWeekdays">{v.closedWeekdays.length ? v.closedWeekdays.map((d) => WEEKDAYS[d]).join("・") : "なし"}</Inherited>
          ) : (
            <div className="grid max-w-sm grid-cols-7 gap-1.5">
              {WEEKDAYS.map((w, i) => (
                <label key={i} className="choice h-10 px-0">
                  <input type="checkbox" name="closedWeekdays" value={i} defaultChecked={settings.closedWeekdays.includes(i)} className="sr-only" />
                  {w}
                </label>
              ))}
            </div>
          )}
        </div>
        {from?.hours && <FromMycrm url={url} />}
        <>
          <input type="hidden" name="slotStepMin" value={settings.slotStepMin} />
          <input type="hidden" name="defaultCycleDays" value={settings.defaultCycleDays} />
          <input type="hidden" name="maxParallel" value={settings.maxParallel} />
        </>
      </section>

      {(Object.keys(TEMPLATE_LABELS) as (keyof typeof TEMPLATE_LABELS)[]).map((k) => (
        <input key={k} type="hidden" name={`tpl_${k}`} value={settings.templates[k]} />
      ))}

      <FormError message={state?.error} />
      {state?.ok && <p className="text-sm text-success">保存しました</p>}
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">設定を保存</SubmitButton>
    </KeepForm>
  );
}
