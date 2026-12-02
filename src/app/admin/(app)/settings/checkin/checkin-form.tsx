"use client";

import { useActionState, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { CheckinSettings } from "@/lib/domain/checkin";
import { saveCheckin, type CheckinSettingsState } from "./actions";

export function CheckinSettingsForm({ s }: { s: CheckinSettings }) {
  const [state, action] = useActionState<CheckinSettingsState, FormData>(saveCheckin, null);
  const [enabled, setEnabled] = useState(s.enabled);
  return (
    <KeepForm action={action} className="card space-y-3">
      <label className="flex items-start gap-2 text-[14px] font-medium">
        <input type="checkbox" name="enabled" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          チェックイン機能を使う
          <span className="block text-[12px] leading-relaxed font-normal text-soft">
            オフにすると、お客様のチェックインページは案内だけになり、管理画面の「受付」メニュー・来店の通知・チェックインボタンも出なくなります。
          </span>
        </span>
      </label>
      {enabled && (
        <>
          <label className="flex items-start gap-2 text-[14px]">
            <input type="checkbox" name="autoOpenKarte" defaultChecked={s.autoOpenKarte} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              PC では来店時にカルテを自動で開く
              <span className="block text-[12px] leading-relaxed text-soft">
                ダッシュボード・受付・予約・顧客の一覧を開いているときだけ切り替えます。入力中の画面では通知だけ出します。スマホは常に通知のみです。
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-[14px]">
            <input type="checkbox" name="sound" defaultChecked={s.sound} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              来店時に通知音を鳴らす
              <span className="block text-[12px] leading-relaxed text-soft">ブラウザの仕様で、その端末で一度でも画面を操作した後から鳴ります。</span>
            </span>
          </label>
        </>
      )}
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
      <SubmitButton className="btn-primary">保存</SubmitButton>
    </KeepForm>
  );
}
