"use client";

import { useActionState, useState } from "react";
import { CONTACT_KIND_LABELS, CONTACT_KINDS, CONTACT_LIMITS, type ContactKind, type LpContactMethod, LP_BUSINESS_KIND_MAX, LP_LIST_MAX } from "@/lp/core/doc";
import { FormError, KeepForm, SubmitButton } from "@/lp/host/ui";
import { type LpSiteSettingsState, saveLpSiteSettings } from "./site-actions";

/** 連絡手段の種類ごとの、入力欄の案内 */
const VALUE_HINTS: Record<ContactKind, { placeholder: string; inputMode: "tel" | "email" | "url" | "text" }> = {
  tel: { placeholder: "例: 03-1234-5678（店舗情報の電話番号とは別の番号があるとき）", inputMode: "tel" },
  line: { placeholder: "https://lin.ee/…（LINE 公式アカウントの URL）", inputMode: "url" },
  booking: { placeholder: "https://…（ホットペッパーなどの予約ページ）", inputMode: "url" },
  mail: { placeholder: "例: info@example.com", inputMode: "email" },
  instagram: { placeholder: "例: @sample_shop（お店の Instagram とは別のとき）", inputMode: "text" },
  url: { placeholder: "https://…", inputMode: "url" },
};

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * LP 全体の設定(業種・予約ボタンの行き先・連絡手段)。
 * webBooking = このアプリに Web 予約のページがある。無いときは(このアプリはいつも無い)、予約ボタンを電話のボタンにする。
 * 連絡手段 = 予約・問い合わせのセクションと、画面に固定するボタンが、ここから選ぶ(お店の電話・予約ボタンの行き先・Instagram は、設定済みなら自動で選べる)
 */
export function LpSiteSettingsForm({
  value,
  webBooking,
  mycrmBooking = false,
  canEdit,
}: {
  value: { businessKind: string; bookingUrl: string | null; contacts?: LpContactMethod[] };
  webBooking: boolean;
  /** MyCRM と連携していて、MyCRM の Web 予約がオン(空のときの行き先が MyCRM の予約ページになる) */
  mycrmBooking?: boolean;
  canEdit: boolean;
}) {
  const [state, action] = useActionState<LpSiteSettingsState, FormData>(saveLpSiteSettings, null);
  const [contacts, setContacts] = useState<LpContactMethod[]>(value.contacts ?? []);
  // 保存すると、サーバーが整えた値(電話番号・Instagram のアカウント名の形など)に入れ替わる。画面にも、保存された値をそのまま出す
  const saved = JSON.stringify(value.contacts ?? []);
  const [syncedWith, setSyncedWith] = useState(saved);
  if (syncedWith !== saved) {
    setSyncedWith(saved);
    setContacts(value.contacts ?? []);
  }
  const patch = (i: number, p: Partial<LpContactMethod>) => setContacts((cs) => cs.map((c, j) => (j === i ? { ...c, ...p } : c)));
  return (
    <KeepForm action={action} className="card space-y-4" data-lp-site-settings>
      <h2 className="section-title">サイトの設定</h2>
      <fieldset disabled={!canEdit} className="space-y-4">
        <div>
          <label className="label" htmlFor="businessKind">
            業種
          </label>
          <input id="businessKind" name="businessKind" className="field" maxLength={LP_BUSINESS_KIND_MAX} defaultValue={value.businessKind} placeholder="例: 飲食店・カフェ・整体院・看板製作" />
          <p className="mt-1.5 text-[12px] text-soft">AI で文章を整えるときの前提に使います（「日本の◯◯の LP」として書きます）。</p>
        </div>
        <div>
          <label className="label" htmlFor="bookingUrl">
            予約ボタンの行き先（外部の予約サイト・任意）
          </label>
          <input id="bookingUrl" name="bookingUrl" type="url" inputMode="url" className="field" maxLength={500} defaultValue={value.bookingUrl ?? ""} placeholder="https://" />
          <p className="mt-1.5 text-[12px] text-soft">
            ページの「予約」のボタンが、この URL を開きます。
            {webBooking ? "空のときは、この管理画面の Web 予約のページを開きます。" : mycrmBooking ? "空のときは、MyCRM の Web 予約のページを開きます。" : "空のときは、電話をかけるボタンになります（電話番号が未設定なら出しません）。"}
          </p>
        </div>
        <div className="space-y-3" data-contacts>
          <div>
            <p className="label mb-0">連絡手段（任意）</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-soft">
              LINE・メール・ほかの電話など、お客様が連絡できる手段を登録します（{LP_LIST_MAX.contactSettings} 件まで）。「予約・問い合わせ」のセクションと、画面に固定するボタンが、ここから選びます。お店の電話番号（店舗情報）・上の予約ボタンの行き先・お店の Instagram は、登録しなくても選べます。
              削除した手段は、使っているセクション・固定ボタンから外れます。
            </p>
          </div>
          <input type="hidden" name="contacts" value={JSON.stringify(contacts)} />
          {contacts.map((c, i) => (
            <div key={c.id} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <select aria-label={`連絡手段 ${i + 1} の種類`} className="field min-w-0 flex-1" value={c.kind} onChange={(e) => patch(i, { kind: e.target.value as ContactKind })}>
                  {CONTACT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {CONTACT_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn-secondary shrink-0" onClick={() => setContacts((cs) => cs.filter((_, j) => j !== i))}>
                  削除
                </button>
              </div>
              <input aria-label={`連絡手段 ${i + 1} の名前`} className="field" maxLength={CONTACT_LIMITS.label} value={c.label} placeholder="名前（任意。空なら「電話」「LINE」など）" onChange={(e) => patch(i, { label: e.target.value })} />
              <input
                aria-label={`連絡手段 ${i + 1} の連絡先`}
                className="field"
                maxLength={CONTACT_LIMITS.value}
                inputMode={VALUE_HINTS[c.kind].inputMode}
                value={c.value}
                placeholder={VALUE_HINTS[c.kind].placeholder}
                onChange={(e) => patch(i, { value: e.target.value })}
              />
            </div>
          ))}
          <button type="button" className="btn-secondary" disabled={contacts.length >= LP_LIST_MAX.contactSettings} onClick={() => setContacts((cs) => [...cs, { id: newId(), kind: "line", label: "", value: "" }])}>
            {contacts.length >= LP_LIST_MAX.contactSettings ? `${LP_LIST_MAX.contactSettings} 件までです` : "連絡手段を追加"}
          </button>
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
