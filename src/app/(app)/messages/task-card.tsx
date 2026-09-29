"use client";

import { useState, useTransition } from "react";
import { CopyButton } from "@/components/copy-button";
import { markSent, sendEmail, skipTask } from "./actions";

export type TaskCardProps = {
  id: number;
  customerId: number;
  customerName: string;
  body: string;
  sub: string;
  smsHref: string | null;
  mailHref: string | null;
  canAutoEmail: boolean;
};

export function TaskCard(t: TaskCardProps) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <li className="card space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <a href={`/customers/${t.customerId}`} className="font-bold">
          {t.customerName} 様
        </a>
        <span className="text-xs text-muted">{t.sub}</span>
      </div>
      <p className="whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-sm">{t.body}</p>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        {t.smsHref && (
          // SMS アプリを開くと同時に送信済みにする(送らなかった場合は履歴から戻せる)
          <a href={t.smsHref} className="btn-primary" onClick={() => start(() => markSent(t.id, "sms"))}>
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
        <CopyButton text={t.body} />
        <button type="button" className="btn-secondary" disabled={pending} onClick={() => start(() => markSent(t.id, "manual"))}>
          送信済みにする
        </button>
        <button type="button" className="btn-ghost" disabled={pending} onClick={() => start(() => skipTask(t.id))}>
          今回は送らない
        </button>
      </div>
    </li>
  );
}
