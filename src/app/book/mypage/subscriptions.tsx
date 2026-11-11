"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/icons";
import type { SubscriptionStatus } from "@/db/schema";
import { yen } from "@/lib/domain/report";
import { CYCLE_STATE_LABELS, type CycleState } from "@/lib/domain/subscription";
import { formatDateJa } from "@/lib/domain/time";
import { cancelMySubscription } from "../actions";

export type MySubscription = {
  id: number;
  menuName: string;
  price: number;
  startDate: string;
  status: SubscriptionStatus;
  state: CycleState;
  cycle: { from: string; to: string } | null;
  useDate: string | null;
  nextRefill: string | null;
  validUntil: string | null;
};

const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: "ご契約中",
  suspended: "お支払いの確認待ち",
  cancelled: "解約済み",
};

/** マイページの「ご契約中のサブスク」。キャンセルは設定の文言を確認してから */
export function MySubscriptions({ subs, notice, today }: { subs: MySubscription[]; notice: string; today: string }) {
  const [target, setTarget] = useState<MySubscription | null>(null);
  const [done, setDone] = useState<{ name: string; url: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const close = () => {
    setTarget(null);
    setDone(null);
    setError(null);
  };

  return (
    <section>
      <h2 className="section-title">ご契約中のサブスク</h2>
      <ul className="space-y-2">
        {subs.map((s) => {
          const ended = s.state === "ended";
          return (
            <li key={s.id} className="card space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{s.menuName}</span>
                <span
                  className={`chip border ${s.status === "active" ? "border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] text-[var(--tag-purple-text)]" : "border-border text-subtle"}`}
                >
                  {STATUS_LABELS[s.status]}
                </span>
              </div>
              <p className="text-[13px] text-soft tabular-nums">
                月額 {yen(s.price)} ・ {formatDateJa(s.startDate)} から
              </p>
              {s.cycle && !ended && (
                <p className="text-[13px] tabular-nums">
                  今の期間 {formatDateJa(s.cycle.from)}〜{formatDateJa(s.cycle.to)} ・{" "}
                  <span className={s.state === "available" ? "font-medium text-success" : ""}>
                    {s.state === "booked" && s.useDate ? `${formatDateJa(s.useDate)} にご予約済み` : CYCLE_STATE_LABELS[s.state]}
                  </span>
                </p>
              )}
              <p className="text-[12px] text-subtle tabular-nums">
                {s.nextRefill
                  ? `次回分は ${formatDateJa(s.nextRefill)} から使えます`
                  : s.validUntil
                    ? s.validUntil < today
                      ? `${formatDateJa(s.validUntil)} で終了しました`
                      : `${formatDateJa(s.validUntil)} までご利用いただけます`
                    : ""}
              </p>
              {s.status === "active" && (
                <div className="flex justify-end">
                  <button type="button" className="btn-ghost text-danger" onClick={() => setTarget(s)}>
                    キャンセルする
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {target &&
        createPortal(
          <div className="animate-fade fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => !pending && close()}>
            <div
              role="dialog"
              aria-modal="true"
              aria-label="サブスクのキャンセル"
              className="animate-pop w-full rounded-t-2xl border border-line-strong bg-popover shadow-overlay sm:max-w-md sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex h-12 items-center gap-2 border-b border-line-strong px-4">
                <h2 className="flex-1 truncate text-[15px] font-medium">{done ? "キャンセルしました" : `${target.menuName}のキャンセル`}</h2>
                <button type="button" className="btn-icon-ghost" onClick={close} disabled={pending} aria-label="閉じる">
                  <XIcon />
                </button>
              </div>
              {done ? (
                <div className="space-y-3 p-4 text-[14px] leading-relaxed">
                  <p>
                    サブスクを解約済みにしました。
                    {target.cycle && target.cycle.to >= today && <>{formatDateJa(target.cycle.to)} まではご利用いただけます。</>}
                  </p>
                  {done.url ? (
                    <>
                      <p className="text-soft">最後に、次のページで毎月のお支払い（自動引き落とし）の停止をお願いします。ページが開かなかったときは下のボタンからお進みください。</p>
                      <a href={done.url} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">
                        お支払いの停止ページを開く
                      </a>
                    </>
                  ) : (
                    <p className="text-soft">毎月のお支払いの停止については、サロンからご案内します。</p>
                  )}
                </div>
              ) : (
                <div className="space-y-3 p-4">
                  <p
                    className="rounded-lg border-2 px-3 py-2.5 text-[14px] leading-relaxed whitespace-pre-line"
                    style={{ borderColor: "var(--tag-red-text)", background: "var(--tag-red-bg)" }}
                  >
                    {notice}
                  </p>
                  {target.cycle && (
                    <p className="text-[13px] text-soft tabular-nums">キャンセルしても、{formatDateJa(target.cycle.to)} まではご利用いただけます。</p>
                  )}
                  {error && <p className="text-[13px] text-danger">{error}</p>}
                </div>
              )}
              <div className="flex gap-2 border-t border-line-strong p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                {done ? (
                  <button type="button" className="btn-ghost flex-1" onClick={close}>
                    閉じる
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn-ghost flex-1" onClick={close} disabled={pending}>
                      やめる
                    </button>
                    <button
                      type="button"
                      className="btn-secondary flex-1 text-danger"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          setError(null);
                          const res = await cancelMySubscription(target.id);
                          if ("error" in res) {
                            setError(res.error);
                            return;
                          }
                          setDone({ name: target.menuName, url: res.cancelUrl });
                          // 解除用 URL(引き落としの停止)を続けて開く。ブロックされたときは画面のボタンから
                          if (res.cancelUrl) window.open(res.cancelUrl, "_blank", "noopener,noreferrer");
                        })
                      }
                    >
                      {pending ? "処理中…" : "キャンセルする"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
