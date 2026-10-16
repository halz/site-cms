"use client";

import { useState, useTransition } from "react";
import { CopyButton } from "@/components/copy-button";
import { markSent, sendEmail, sendLine, skipTask } from "./actions";

export type TaskCardProps = {
  id: number;
  customerId: number;
  customerName: string;
  body: string;
  sub: string;
  smsHref: string | null;
  mailHref: string | null;
  canAutoEmail: boolean;
  canLine: boolean; // Push で送れる(トークン設定済み・LINE 連携済み)
  chatUrl: string | null; // 公式アカウントのチャット画面(LINE 連携済みのお客様のとき)
  pushDefault: boolean; // 設定が「自動送信」
};

export function TaskCard(t: TaskCardProps) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <li className="flex gap-3 p-4">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-[13px] text-soft shadow-raised">
        {t.customerName.slice(0, 1)}
      </span>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <a href={`/customers/${t.customerId}`} className="text-[14px] font-medium hover:underline">
            {t.customerName} 様
          </a>
          <span className="text-[12px] text-subtle tabular-nums">{t.sub}</span>
        </div>
        <p className="rounded-lg border border-border bg-hover px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap text-soft">
          {t.body}
        </p>
        {error && <p className="text-[13px] text-danger">{error}</p>}
        <div className="flex flex-wrap gap-1.5">
          {t.chatUrl && (
            // チャット(通数制限なし)で送る: 文面をコピーしてチャット画面を開く。送ったら「送信済みにする」
            <>
              <CopyButton text={t.body} className={t.pushDefault ? "btn-secondary" : "btn-primary"} label="コピー" />
              <a href={t.chatUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary">
                LINE チャットを開く
              </a>
            </>
          )}
          {t.canLine && (
            <button
              type="button"
              className={t.pushDefault ? "btn-primary" : "btn-secondary"}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await sendLine(t.id);
                  setError(res.error ?? null);
                })
              }
            >
              {pending ? "送信中…" : "LINE で Push 送信"}
            </button>
          )}
          {t.smsHref && (
            // SMS アプリを開くと同時に送信済みにする(送らなかった場合は履歴から戻せる)
            <a href={t.smsHref} className={t.canLine ? "btn-secondary" : "btn-primary"} onClick={() => start(() => markSent(t.id, "sms"))}>
              SMSで送る
            </a>
          )}
          {t.canAutoEmail ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await sendEmail(t.id);
                  setError(res.error ?? null);
                })
              }
            >
              {pending ? "送信中…" : "メール送信"}
            </button>
          ) : (
            t.mailHref && (
              <a href={t.mailHref} className="btn-secondary" onClick={() => start(() => markSent(t.id, "email"))}>
                メールで送る
              </a>
            )
          )}
          {!t.chatUrl && <CopyButton text={t.body} />}
          <button type="button" className="btn-secondary" disabled={pending} onClick={() => start(() => markSent(t.id, t.chatUrl ? "line-chat" : "manual"))}>
            送信済みにする
          </button>
          <button type="button" className="btn-ghost" disabled={pending} onClick={() => start(() => skipTask(t.id))}>
            今回は送らない
          </button>
        </div>
      </div>
    </li>
  );
}
