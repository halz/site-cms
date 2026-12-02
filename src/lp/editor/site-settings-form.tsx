"use client";

import { useActionState } from "react";
import { LP_BUSINESS_KIND_MAX } from "@/lp/core/doc";
import { FormError, KeepForm, SubmitButton } from "@/lp/host/ui";
import { type LpSiteSettingsState, saveLpSiteSettings } from "./site-actions";

/**
 * LP 全体の設定(業種・予約ボタンの行き先)。
 * webBooking = このアプリに Web 予約のページがある(サロンの管理画面)。無いときは、予約ボタンを電話のボタンにする
 */
export function LpSiteSettingsForm({ value, webBooking, canEdit }: { value: { businessKind: string; bookingUrl: string | null }; webBooking: boolean; canEdit: boolean }) {
  const [state, action] = useActionState<LpSiteSettingsState, FormData>(saveLpSiteSettings, null);
  return (
    <KeepForm action={action} className="card space-y-4" data-lp-site-settings>
      <h2 className="section-title">サイトの設定</h2>
      <fieldset disabled={!canEdit} className="space-y-4">
        <div>
          <label className="label" htmlFor="businessKind">
            業種
          </label>
          <input id="businessKind" name="businessKind" className="field" maxLength={LP_BUSINESS_KIND_MAX} defaultValue={value.businessKind} placeholder={webBooking ? "美容室" : "例: 美容室・カフェ・整体院"} />
          <p className="mt-1.5 text-[12px] text-soft">AI で文章を整えるときの前提に使います（「日本の◯◯の LP」として書きます）。</p>
        </div>
        <div>
          <label className="label" htmlFor="bookingUrl">
            予約ボタンの行き先（外部の予約サイト・任意）
          </label>
          <input id="bookingUrl" name="bookingUrl" type="url" inputMode="url" className="field" maxLength={500} defaultValue={value.bookingUrl ?? ""} placeholder="https://" />
          <p className="mt-1.5 text-[12px] text-soft">
            ページの「予約」のボタンが、この URL を開きます。
            {webBooking ? "空のときは、この管理画面の Web 予約のページを開きます。" : "空のときは、電話をかけるボタンになります（電話番号が未設定なら出しません）。"}
          </p>
        </div>
      </fieldset>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      {canEdit && (
        <SubmitButton className="btn-primary" pendingText="保存中…">
          保存
        </SubmitButton>
      )}
    </KeepForm>
  );
}
