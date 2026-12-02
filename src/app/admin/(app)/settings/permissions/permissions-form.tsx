"use client";

import { useActionState, useState, useTransition } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { PermissionSettings } from "@/lib/domain/permissions";
import { savePermissions, saveSmsFeature, type PermissionsState } from "./actions";

/** cms = CMS モード(サイトの管理画面): LP の権限だけを出す */
export function PermissionsForm({ p, cms = false }: { p: PermissionSettings; cms?: boolean }) {
  const [state, action] = useActionState<PermissionsState, FormData>(savePermissions, null);
  return (
    <KeepForm action={action} className="card space-y-4">
      <h2 className="section-title">スタッフ（共通パスワードでのログイン）に許可する操作</h2>
      {cms ? (
        // CMS モード: 会計・SMS は無いので出さず、今の値をそのまま送る
        <>
          {p.staffCanEditSale && <input type="hidden" name="staffCanEditSale" value="on" />}
          {p.staffCanVoidSale && <input type="hidden" name="staffCanVoidSale" value="on" />}
          {p.staffCanManageSms && <input type="hidden" name="staffCanManageSms" value="on" />}
        </>
      ) : (
        <>
          <label className="flex items-start gap-2 text-[14px]">
            <input type="checkbox" name="staffCanEditSale" defaultChecked={p.staffCanEditSale} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              会計の修正
              <span className="block text-[12px] leading-relaxed text-soft">会計後に明細・金額・支払方法を直せるようにします（予約詳細・会計履歴の「会計を修正」）。</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-[14px]">
            <input type="checkbox" name="staffCanVoidSale" defaultChecked={p.staffCanVoidSale} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              会計の削除
              <span className="block text-[12px] leading-relaxed text-soft">会計を取り消せるようにします（予約詳細・会計履歴の「会計を削除」）。</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-[14px]">
            <input type="checkbox" name="staffCanManageSms" defaultChecked={p.staffCanManageSms} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              SMS 連携の設定（SMSLINK）
              <span className="block text-[12px] leading-relaxed text-soft">
                「設定 → SMS 連携」を表示し、API トークン・環境・月の上限などを見たり変えたりできるようにします。SMS 機能がオンのときだけ有効です。お客様への SMS の送信は、この設定に関係なくできます。
              </span>
            </span>
          </label>
        </>
      )}
      <label className="flex items-start gap-2 text-[14px]">
        <input type="checkbox" name="staffCanEditLp" defaultChecked={p.staffCanEditLp} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          LP の編集
          <span className="block text-[12px] leading-relaxed text-soft">LP を作成し、内容を編集できるようにします（下書きまで。お客様側には反映されません）。{!cms && "LP 作成の機能がオンのときだけ有効です。"}</span>
        </span>
      </label>
      <label className="flex items-start gap-2 text-[14px]">
        <input type="checkbox" name="staffCanPublishLp" defaultChecked={p.staffCanPublishLp} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          LP の公開
          <span className="block text-[12px] leading-relaxed text-soft">LP の公開・非公開・削除と、トップに出す LP（ホーム）の切り替えをできるようにします。{cms ? "Instagram・Google 連携とサイトの設定も変えられます。" : "LP 作成の機能がオンのときだけ有効です。"}</span>
        </span>
      </label>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <SubmitButton className="btn-primary" pendingText="保存中…">
        保存
      </SubmitButton>
    </KeepForm>
  );
}

/** 機能のオン・オフ(Godmode だけ)。SMS 送信と、children で渡すほかの機能(LP 作成) */
export function FeatureToggles({ smsEnabled, children }: { smsEnabled: boolean; children?: React.ReactNode }) {
  const [state, setState] = useState<PermissionsState>(null);
  const [on, setOn] = useState(smsEnabled);
  const [pending, start] = useTransition();
  return (
    <section className="card space-y-3">
      <h2 className="section-title">機能</h2>
      <label className="flex items-start gap-3 text-[14px]">
        <input
          type="checkbox"
          role="switch"
          aria-label="SMS 送信（SMSLINK）を使う"
          checked={on}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            start(async () => setState(await saveSmsFeature(next)));
          }}
          className="mt-0.5 size-4 accent-[var(--accent)]"
        />
        <span>
          SMS 送信（SMSLINK）を使う
          <span className="block text-[12px] leading-relaxed text-soft">
            オンにすると、連絡画面・顧客カルテから SMS を送れるようになります（送信 1 通ごとに SMSLINK の料金がかかります）。オフの間は、これまでどおりスマホの SMS アプリを開くリンクになり、自動送信もしません。接続の設定は「設定 → SMS 連携」です。
          </span>
        </span>
      </label>
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <FormError message={state?.error} />
      {children}
    </section>
  );
}
