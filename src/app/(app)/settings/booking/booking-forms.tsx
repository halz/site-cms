"use client";

import { useActionState, useState, useTransition } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { BookingSettings } from "@/lib/settings";
import {
  addScheduleBlock,
  clearLineLogin,
  clearMessagingToken,
  saveBookingRules,
  saveLineLogin,
  saveMessagingToken,
  type BookingFormState,
} from "./actions";

function Result({ state }: { state: BookingFormState }) {
  return (
    <>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
    </>
  );
}

export function RulesForm({ s }: { s: Omit<BookingSettings, "lineChannelId" | "lineChannelSecret" | "messagingToken"> }) {
  const [state, action] = useActionState<BookingFormState, FormData>(saveBookingRules, null);
  return (
    <KeepForm action={action} className="card space-y-3">
      <label className="flex items-center gap-2 text-[14px] font-medium">
        <input type="checkbox" name="enabled" defaultChecked={s.enabled} className="size-4 accent-[var(--accent)]" />
        Web 予約を受け付ける
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[12px] text-soft">
          受付締切(何時間前)
          <input name="leadHours" type="number" inputMode="numeric" className="field mt-0.5" defaultValue={s.leadHours} required />
        </label>
        <label className="text-[12px] text-soft">
          受付期間(何日先まで)
          <input name="horizonDays" type="number" inputMode="numeric" className="field mt-0.5" defaultValue={s.horizonDays} required />
        </label>
        <label className="text-[12px] text-soft">
          キャンセル(何時間前まで)
          <input name="cancelHours" type="number" inputMode="numeric" className="field mt-0.5" defaultValue={s.cancelHours} required />
        </label>
      </div>
      <label className="block text-[12px] text-soft">
        予約ページの案内
        <textarea name="intro" rows={2} className="field mt-0.5" defaultValue={s.intro} />
      </label>
      <label className="block text-[12px] text-soft">
        予約時の備考（承認待ちの間、お客様のマイページに表示します）
        <textarea name="pendingNote" rows={4} className="field mt-0.5" defaultValue={s.pendingNote} />
      </label>
      <label className="block text-[12px] text-soft">
        注意事項・キャンセルポリシー（送信前にお客様に同意してもらいます）
        <textarea name="policy" rows={4} className="field mt-0.5" defaultValue={s.policy} />
      </label>
      <Result state={state} />
      <div className="flex justify-end">
        <SubmitButton className="btn-primary px-5">保存</SubmitButton>
      </div>
    </KeepForm>
  );
}

export function LineLoginForm({ channelId, secret }: { channelId: string | null; secret: string | null }) {
  const [state, action] = useActionState<BookingFormState, FormData>(saveLineLogin, null);
  const [pending, start] = useTransition();
  return (
    <KeepForm key={`${channelId}-${secret}`} action={action} className="space-y-3">
      <label className="block text-[12px] text-soft" htmlFor="lineChannelId">
        チャネル ID {channelId && <span className="text-success">{channelId}</span>}
        <input id="lineChannelId" name="lineChannelId" inputMode="numeric" autoComplete="off" className="field mt-0.5 font-mono" placeholder={channelId ? "変更する場合だけ入力" : "未設定"} />
      </label>
      <label className="block text-[12px] text-soft" htmlFor="lineChannelSecret">
        チャネルシークレット {secret && <span className="text-success">{secret}</span>}
        <input id="lineChannelSecret" name="lineChannelSecret" type="password" autoComplete="off" className="field mt-0.5 font-mono" placeholder={secret ? "変更する場合だけ入力" : "未設定"} />
      </label>
      <Result state={state} />
      <div className="flex items-center gap-2">
        {(channelId || secret) && (
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => confirm("LINE ログインの設定を削除しますか？\nお客様は Web 予約にログインできなくなります") && start(() => clearLineLogin())}
          >
            設定を削除
          </button>
        )}
        <SubmitButton className="btn-primary ml-auto px-5">保存</SubmitButton>
      </div>
    </KeepForm>
  );
}

export function BlockForm({ today }: { today: string }) {
  const [state, action] = useActionState<BookingFormState, FormData>(addScheduleBlock, null);
  const [allDay, setAllDay] = useState(true);
  return (
    <KeepForm action={action} className="card space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] text-soft">
          日付
          <input name="date" type="date" min={today} defaultValue={today} className="field mt-0.5" required />
        </label>
        <label className="text-[12px] text-soft">
          最終日（連休のとき）
          <input name="endDate" type="date" min={today} className="field mt-0.5" />
        </label>
      </div>
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4 accent-[var(--accent)]" />
        終日（臨時休業）
      </label>
      {!allDay && (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[12px] text-soft">
            開始
            <input name="start" type="time" step={300} className="field mt-0.5" required />
          </label>
          <label className="text-[12px] text-soft">
            終了
            <input name="end" type="time" step={300} className="field mt-0.5" required />
          </label>
        </div>
      )}
      <input name="note" maxLength={100} className="field" placeholder="メモ（お客様には表示しません）例: 講習会" />
      <Result state={state} />
      <div className="flex justify-end">
        <SubmitButton className="btn-secondary px-5">追加</SubmitButton>
      </div>
    </KeepForm>
  );
}

export function MessagingForm({ token }: { token: string | null }) {
  const [state, action] = useActionState<BookingFormState, FormData>(saveMessagingToken, null);
  const [pending, start] = useTransition();
  return (
    <KeepForm key={token ?? ""} action={action} className="space-y-3">
      <label className="block text-[12px] text-soft" htmlFor="messagingToken">
        チャネルアクセストークン（長期） {token && <span className="text-success">{token}</span>}
        <input
          id="messagingToken"
          name="messagingToken"
          type="password"
          autoComplete="off"
          className="field mt-0.5 font-mono"
          placeholder={token ? "変更する場合だけ入力" : "未設定"}
        />
      </label>
      <Result state={state} />
      <div className="flex items-center gap-2">
        {token && (
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => confirm("アクセストークンを削除しますか？\nLINE での送信ができなくなります") && start(() => clearMessagingToken())}
          >
            削除
          </button>
        )}
        <SubmitButton className="btn-primary ml-auto px-5">確認して保存</SubmitButton>
      </div>
    </KeepForm>
  );
}
