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
  saveChatModule,
  saveLiff,
  saveLineLogin,
  saveMessagingToken,
  saveNoticeMode,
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

export function RulesForm({ s }: { s: Pick<BookingSettings, "enabled" | "leadHours" | "horizonDays" | "cancelHours" | "sameDayByPhone" | "intro" | "policy" | "pendingNote" | "subscriptionCancelNotice"> }) {
  const [state, action] = useActionState<BookingFormState, FormData>(saveBookingRules, null);
  return (
    <KeepForm action={action} className="card space-y-3">
      <label className="flex items-center gap-2 text-[14px] font-medium">
        <input type="checkbox" name="enabled" defaultChecked={s.enabled} className="size-4 accent-[var(--accent)]" />
        Web 予約を受け付ける
      </label>
      <label className="flex items-start gap-2 text-[14px]">
        <input type="checkbox" name="sameDayByPhone" defaultChecked={s.sameDayByPhone} className="mt-1 size-4 accent-[var(--accent)]" />
        <span>
          当日のご予約はお電話で確認する
          <span className="block text-[12px] leading-relaxed text-soft">
            当日分は Web から送れず、空いている時間だけを見せて「電話をかける」ボタン（設定 → 店舗の電話番号）を出します
          </span>
        </span>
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
      <label className="block text-[12px] text-soft">
        サブスクのキャンセル時の文言（お客様がマイページでキャンセルするときに表示します）
        <textarea name="subscriptionCancelNotice" rows={3} className="field mt-0.5" defaultValue={s.subscriptionCancelNotice} />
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

/** お知らせの送り方。既定は「チャットで手動返信」(Push の通数を使わない) */
export function NoticeModeForm({ s, hasToken }: { s: Pick<BookingSettings, "noticeMode" | "lineChatUrl" | "lineBasicId" | "requestNotice">; hasToken: boolean }) {
  const [state, action] = useActionState<BookingFormState, FormData>(saveNoticeMode, null);
  return (
    <KeepForm action={action} className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="text-[12px] text-soft">予約の確定・お断り・日時提案のお知らせ</legend>
        <label className="flex items-start gap-2 text-[14px]">
          <input type="radio" name="noticeMode" value="manual" defaultChecked={s.noticeMode !== "push"} className="mt-1 accent-[var(--accent)]" />
          <span>
            <b>チャットで手動返信</b>（おすすめ）
            <span className="block text-[12px] leading-relaxed text-soft">
              文面を自動で用意し、予約詳細の「LINE」からコピーして公式アカウントの<b>チャット</b>で送ります。チャットは通数制限の対象外です
            </span>
          </span>
        </label>
        <label className={`flex items-start gap-2 text-[14px] ${hasToken ? "" : "opacity-50"}`}>
          <input type="radio" name="noticeMode" value="push" defaultChecked={s.noticeMode === "push"} disabled={!hasToken} className="mt-1 accent-[var(--accent)]" />
          <span>
            <b>Push で自動送信</b>
            <span className="block text-[12px] leading-relaxed text-soft">
              承認・お断り・日時提案のたびに Messaging API で自動送信します。毎回、月の無料通数（200 通）を 1 通ずつ使います
              {hasToken ? "" : "。アクセストークンを設定すると選べます"}
            </span>
          </span>
        </label>
      </fieldset>
      <label className={`flex items-start gap-2 text-[14px] ${hasToken ? "" : "opacity-50"}`}>
        <input type="checkbox" name="requestNotice" defaultChecked={s.requestNotice} disabled={!hasToken} className="mt-1 size-4 accent-[var(--accent)]" />
        <span>
          予約リクエストを受け取ったら「受付のお知らせ」を Push する
          <span className="block text-[12px] leading-relaxed text-soft">
            お客様が先に送らなくても、この 1 通でチャット一覧に会話が出るので、以降はチャットで無料で返信できます。リクエスト 1 件につき 1 通（無料枠 200 通/月）。
            LINE の中（下の LIFF）から予約したときはお客様側から自動で一言送るので、Push は使いません{hasToken ? "" : "。アクセストークンを設定すると選べます"}
          </span>
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[12px] text-soft">
          公式アカウントのベーシック ID
          <input name="lineBasicId" defaultValue={s.lineBasicId ?? ""} placeholder="@abc1234" className="field mt-0.5 font-mono" />
          <span className="mt-0.5 block text-[11px] text-subtle">トークンを保存すると自動で入ります。お客様がトークを開くボタンに使います</span>
        </label>
        <label className="block text-[12px] text-soft">
          チャット画面の URL（任意）
          <input name="lineChatUrl" type="url" defaultValue={s.lineChatUrl ?? ""} placeholder="https://chat.line.biz/…" className="field mt-0.5 font-mono" />
          <span className="mt-0.5 block text-[11px] text-subtle">「チャットを開く」で自店のチャットが開かないときは、管理画面でチャットを開いたときの URL を貼ってください</span>
        </label>
      </div>
      <Result state={state} />
      <div className="flex justify-end">
        <SubmitButton className="btn-primary px-5">保存</SubmitButton>
      </div>
    </KeepForm>
  );
}

/** LINE の中で予約ページを開く LIFF アプリの ID */
export function LiffForm({ liffId }: { liffId: string | null }) {
  const [state, action] = useActionState<BookingFormState, FormData>(saveLiff, null);
  return (
    <KeepForm action={action} className="space-y-3">
      <label className="block text-[12px] text-soft" htmlFor="liffId">
        LIFF ID
        <input id="liffId" name="liffId" defaultValue={liffId ?? ""} placeholder="1234567890-AbCdEfGh" className="field mt-0.5 font-mono" />
        <span className="mt-0.5 block text-[11px] text-subtle">LINE Developers の LIFF タブに表示される ID。空にして保存すると解除します</span>
      </label>
      <Result state={state} />
      <div className="flex justify-end">
        <SubmitButton className="btn-primary px-5">保存</SubmitButton>
      </div>
    </KeepForm>
  );
}

/** チャットで手動返信する機能(モジュール)のスイッチ */
export function ChatModuleForm({ enabled }: { enabled: boolean }) {
  const [state, action] = useActionState<BookingFormState, FormData>(saveChatModule, null);
  return (
    <KeepForm action={action} className="space-y-2">
      <label className="flex items-start gap-2 text-[14px] font-medium">
        <input type="checkbox" name="chatReply" defaultChecked={enabled} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          公式 LINE のチャットで手動返信する機能を使う
          <span className="block text-[12px] leading-relaxed font-normal text-soft">
            オンにすると、予約詳細・顧客詳細・連絡に「文面をコピーしてチャットを開く」「返信済みにする」が出て、お知らせを Push ではなくチャットで返す運用（通数を使わない）を選べます。
            オフ（既定）では、確定・お断り・日時提案のお知らせは Push で自動送信し、チャット関連のボタンは出ません。
          </span>
        </span>
      </label>
      <Result state={state} />
      <div className="flex justify-end">
        <SubmitButton className="btn-primary px-5">保存</SubmitButton>
      </div>
    </KeepForm>
  );
}
