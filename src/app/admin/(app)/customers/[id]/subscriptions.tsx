"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { CopyButton } from "@/components/copy-button";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { yen } from "@/lib/domain/report";
import { CYCLE_STATE_LABELS, type CycleState, SUBSCRIPTION_STATUS_LABELS } from "@/lib/domain/subscription";
import { formatDateJa } from "@/lib/domain/time";
import type { SubscriptionStatus } from "@/db/schema";
import { changeSubscription, startSubscription, type SubscriptionFormState } from "../subscription-actions";

export type KarteSubscription = {
  id: number;
  menuName: string;
  price: number;
  startDate: string;
  status: SubscriptionStatus;
  state: CycleState;
  cycle: { from: string; to: string } | null;
  useDate: string | null;
  useReservationId: number | null;
  nextRefill: string | null;
  validUntil: string | null;
  cancelledBy: "customer" | "staff" | null;
  subscribeUrl: string | null;
  cancelUrl: string | null;
};

export type SubscriptionPlan = { id: number; name: string; price: number; subscribeUrl: string | null };

const STATUS_TONE: Record<SubscriptionStatus, string> = {
  active: "border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] text-[var(--tag-purple-text)]",
  suspended: "border-[var(--tag-orange-border)] bg-[var(--tag-orange-bg)] text-[var(--tag-orange-text)]",
  cancelled: "border-border text-subtle",
};

/** 顧客カルテのサブスク欄: 加入の一覧と開始・停止・再開・解約 */
export function CustomerSubscriptions({ customerId, subs, plans, today }: { customerId: number; subs: KarteSubscription[]; plans: SubscriptionPlan[]; today: string }) {
  const [state, action] = useActionState<SubscriptionFormState, FormData>(startSubscription.bind(null, customerId), null);
  const [pending, start] = useTransition();
  const [planId, setPlanId] = useState(plans[0]?.id ?? 0);
  const plan = plans.find((p) => p.id === planId);
  const run = (id: number, a: "suspend" | "resume" | "cancel", confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    start(() => changeSubscription(id, a));
  };

  return (
    <div className="space-y-3">
      {subs.length > 0 && (
        <ul className="list">
          {subs.map((s) => (
            <li key={s.id} className="space-y-1.5 px-4 py-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-medium">{s.menuName}</span>
                <span className={`chip border ${STATUS_TONE[s.status]}`}>{SUBSCRIPTION_STATUS_LABELS[s.status]}</span>
                <span className="ml-auto text-subtle tabular-nums">月額 {yen(s.price)}</span>
              </div>
              <p className="text-soft tabular-nums">
                開始 {formatDateJa(s.startDate)}
                {s.cycle && (
                  <>
                    {" "}・ 今の期間 {formatDateJa(s.cycle.from)}〜{formatDateJa(s.cycle.to)}
                  </>
                )}
              </p>
              <p className="flex flex-wrap items-center gap-x-2">
                <span className={s.state === "available" ? "font-medium text-success" : s.state === "ended" ? "text-subtle" : ""}>{CYCLE_STATE_LABELS[s.state]}</span>
                {s.useReservationId && s.useDate && (
                  <Link href={`/admin/reservations/${s.useReservationId}`} className="text-accent tabular-nums hover:underline">
                    {formatDateJa(s.useDate)} の予約
                  </Link>
                )}
                <span className="text-subtle tabular-nums">
                  {s.nextRefill ? `次の補充 ${formatDateJa(s.nextRefill)}` : s.validUntil ? `${formatDateJa(s.validUntil)} まで利用可${s.validUntil < today ? "（終了）" : ""}` : ""}
                </span>
                {s.status === "cancelled" && s.cancelledBy === "customer" && <span className="text-subtle">（お客様がマイページで解約）</span>}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {s.status === "active" && (
                  <button type="button" className="btn-ghost h-7 px-2.5 text-[12px]" disabled={pending} onClick={() => run(s.id, "suspend", "引き落としが確認できないため停止しますか？\n今の期間から先は使えなくなります（再開で戻せます）。")}>
                    支払い未確認で停止
                  </button>
                )}
                {s.status !== "active" && (
                  <button type="button" className="btn-ghost h-7 px-2.5 text-[12px]" disabled={pending} onClick={() => run(s.id, "resume", "サブスクを再開しますか？（加入中に戻り、30日ごとの補充が続きます）")}>
                    再開
                  </button>
                )}
                {s.status !== "cancelled" && (
                  <button type="button" className="btn-ghost h-7 px-2.5 text-[12px] text-danger" disabled={pending} onClick={() => run(s.id, "cancel", "サブスクを解約しますか？\n今の期間の最後の日までは使えます。Airペイ側の自動引き落としの停止も忘れずに行ってください。")}>
                    解約
                  </button>
                )}
                {s.cancelUrl && (
                  <a href={s.cancelUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost h-7 px-2.5 text-[12px]">
                    解除用 URL
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {plans.length > 0 ? (
        <form action={action} className="card space-y-2">
          <p className="text-[12px] text-soft">来店時に Airペイ で自動引き落としを設定したら、ここで開始します（開始日から 30 日ごとに 1 回分が補充されます）。</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-[12px] text-soft">
              プラン
              <select name="menuId" className="field mt-0.5" value={planId} onChange={(e) => setPlanId(Number(e.target.value))}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}（月額 {yen(p.price)}）
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[12px] text-soft">
              開始日（支払い日）
              <input name="startDate" type="date" className="field mt-0.5" defaultValue={today} required />
            </label>
            <SubmitButton className="btn-primary h-10" pendingText="記録中…">
              サブスクを開始
            </SubmitButton>
          </div>
          {plan?.subscribeUrl && (
            <p className="flex flex-wrap items-center gap-2 text-[12px] text-subtle">
              登録用 URL:
              <a href={plan.subscribeUrl} target="_blank" rel="noopener noreferrer" className="max-w-[16rem] truncate text-accent hover:underline">
                {plan.subscribeUrl}
              </a>
              <CopyButton text={plan.subscribeUrl} className="btn-ghost h-7 px-2.5 text-[12px]" label="コピー" />
            </p>
          )}
          <FormError message={state?.error} />
          {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
        </form>
      ) : (
        subs.length === 0 && <p className="text-[13px] text-subtle">サブスクのメニューがありません（設定 → メニュー・料金 で「サブスク版を作る」）</p>
      )}
    </div>
  );
}
