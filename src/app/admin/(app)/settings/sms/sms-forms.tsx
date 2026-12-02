"use client";

import { useActionState, useState, useTransition } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { SmsCounter } from "@/components/sms-counter";
import { clearSmsToken, refreshSmsNow, regenerateSmsWebhook, saveSmsConnection, sendSmsTest, type SmsFormState } from "./actions";

function Result({ state }: { state: SmsFormState }) {
  return (
    <>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
    </>
  );
}

export type SmsConnection = {
  env: "sandbox" | "production";
  productionUrl: string | null;
  tokenMasked: string | null;
  monthlyLimit: number | null;
  autoBookingNotice: boolean;
  autoReminder: boolean;
};

export function SmsConnectionForm({ s }: { s: SmsConnection }) {
  const [state, action] = useActionState<SmsFormState, FormData>(saveSmsConnection, null);
  const [env, setEnv] = useState(s.env);
  const [pending, start] = useTransition();
  return (
    <KeepForm key={s.tokenMasked ?? ""} action={action} className="card space-y-4">
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[12px] text-soft">環境</legend>
        {(
          [
            ["sandbox", "開発環境（テスト用。本物の SMS は送られません）"],
            ["production", "本番（お客様に実際に届きます。1 通ごとに料金がかかります）"],
          ] as const
        ).map(([v, label]) => (
          <label key={v} className="flex items-center gap-2 text-[14px]">
            <input type="radio" name="env" value={v} checked={env === v} onChange={() => setEnv(v)} className="size-4 accent-[var(--accent)]" />
            {label}
          </label>
        ))}
      </fieldset>
      <label className="block text-[12px] text-soft">
        本番の URL（契約時に SMSLINK から案内されます）
        <input name="productionUrl" type="url" defaultValue={s.productionUrl ?? ""} className="field mt-0.5 font-mono" placeholder="https://xxxx.cpaasnow.com" required={env === "production"} />
      </label>
      <label className="block text-[12px] text-soft" htmlFor="apiToken">
        API トークン {s.tokenMasked && <span className="text-success">{s.tokenMasked}</span>}
        <input
          id="apiToken"
          name="apiToken"
          type="password"
          autoComplete="off"
          className="field mt-0.5 font-mono"
          placeholder={s.tokenMasked ? "変更する場合だけ入力" : "SMSLINK の管理画面「設定」の API トークン"}
        />
      </label>
      <label className="block text-[12px] text-soft">
        月の上限（通数。空欄なら上限なし）
        <input name="monthlyLimit" inputMode="numeric" defaultValue={s.monthlyLimit ?? ""} className="field mt-0.5 w-40 tabular-nums" placeholder="例: 300" />
        <span className="mt-0.5 block text-[11px] text-subtle">今月この通数に達したら、自動送信も手動の送信も止めます（長い SMS は 2 通分以上になります）。</span>
      </label>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-[12px] text-soft">自動送信（LINE と連携していない、携帯番号のあるお客様だけ）</legend>
        <label className="flex items-start gap-2 text-[14px]">
          <input type="checkbox" name="autoBookingNotice" defaultChecked={s.autoBookingNotice} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            Web 予約の確定・お断り・日時の提案を SMS で送る
            <span className="block text-[12px] text-soft">LINE 連携済みのお客様には、これまでどおり LINE で送ります。</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-[14px]">
          <input type="checkbox" name="autoReminder" defaultChecked={s.autoReminder} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            前日のリマインドを毎朝 SMS で送る
            <span className="block text-[12px] text-soft">送った分は「連絡」で送信済みになります。お礼・再来店・誕生月は自動では送りません（連絡画面から送れます）。</span>
          </span>
        </label>
      </fieldset>
      <Result state={state} />
      <div className="flex items-center gap-2">
        {s.tokenMasked && (
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => confirm("API トークンを削除しますか？\nSMS を送れなくなります") && start(() => clearSmsToken())}
          >
            トークンを削除
          </button>
        )}
        <SubmitButton className="btn-primary ml-auto px-5">保存</SubmitButton>
      </div>
    </KeepForm>
  );
}

export function SmsTestForm({ sandbox }: { sandbox: boolean }) {
  const [state, action] = useActionState<SmsFormState, FormData>(sendSmsTest, null);
  const [text, setText] = useState("テスト送信です。");
  return (
    <KeepForm action={action} className="space-y-3">
      <label className="block text-[12px] text-soft">
        宛先の携帯番号
        <input name="to" inputMode="tel" className="field mt-0.5 w-56 tabular-nums" defaultValue={sandbox ? "09001111101" : ""} placeholder="090-1234-5678" required />
        {sandbox && <span className="mt-0.5 block text-[11px] text-subtle">開発環境のテスト番号: 09001111101（届く）／ 09001111201（圏外で届かない）／ 09002222001（SMS を受け取れない番号）</span>}
      </label>
      <label className="block text-[12px] text-soft">
        本文
        <textarea name="text" rows={2} className="field mt-0.5" value={text} onChange={(e) => setText(e.target.value)} required />
      </label>
      <div className="flex items-center gap-3">
        <SmsCounter text={text} />
        <SubmitButton className="btn-secondary ml-auto" pendingText="送信中…">
          テスト送信
        </SubmitButton>
      </div>
      <Result state={state} />
    </KeepForm>
  );
}

export function SmsRefreshButton() {
  const [state, setState] = useState<SmsFormState>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex items-center gap-2">
      {state?.ok && <span className="text-[12px] text-subtle">{state.ok}</span>}
      <button type="button" className="btn-ghost h-7 px-2.5 text-[12px]" disabled={pending} onClick={() => start(async () => setState(await refreshSmsNow()))}>
        {pending ? "確認中…" : "結果を確認"}
      </button>
    </span>
  );
}

export function RegenerateWebhookButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn-ghost h-7 px-2.5 text-[12px]"
      disabled={pending}
      onClick={() => confirm("Webhook の URL を作り直しますか？\nSMSLINK の管理画面にも新しい URL を登録し直す必要があります") && start(() => regenerateSmsWebhook())}
    >
      作り直す
    </button>
  );
}
