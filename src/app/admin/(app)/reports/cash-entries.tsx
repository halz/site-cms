"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { CashEntryKind, PaymentMethod } from "@/db/schema";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { addCashEntry, type CashEntryState, deleteCashEntry } from "./actions";

type Entry = { id: number; kind: CashEntryKind; category: string; amount: number; paymentMethod: PaymentMethod; note: string | null };

const KIND_LABELS: Record<CashEntryKind, string> = { income: "収入", expense: "支出" };

/** 日報: 収入・支出の調整(雑収入・釣銭補充・消耗品の現金購入など、売上以外のお金の出入り) */
export function CashEntries({ date, entries }: { date: string; entries: Entry[] }) {
  const [state, action] = useActionState<CashEntryState, FormData>(addCashEntry, null);
  return (
    <div className="space-y-3">
      {entries.length > 0 ? (
        <ul className="list">
          {entries.map((e) => (
            <li key={e.id} className="flex min-h-11 items-center gap-3 px-4 py-1.5 text-[14px]">
              <span className={`chip border ${e.kind === "income" ? "text-success" : "text-danger"}`}>{KIND_LABELS[e.kind]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{e.category}</span>
                {e.note && <span className="block truncate text-[12px] text-subtle">{e.note}</span>}
              </span>
              <span className="text-[12px] text-subtle">{PAYMENT_LABELS[e.paymentMethod]}</span>
              <span className={`w-24 text-right font-medium tabular-nums ${e.kind === "income" ? "text-success" : "text-danger"}`}>
                {e.kind === "income" ? "+" : "−"}
                {yen(e.amount)}
              </span>
              <form action={deleteCashEntry.bind(null, e.id)}>
                <button className="btn-ghost h-7 px-2 text-[12px] text-subtle hover:text-danger" aria-label={`${e.category} を削除`}>
                  削除
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-subtle">この日の収入・支出の調整はありません。</p>
      )}
      <KeepForm key={state?.savedAt ?? 0} action={action} className="grid gap-2 rounded-xl border border-dashed border-border p-3 sm:grid-cols-[auto_1fr_8rem_7rem_1fr_auto] sm:items-end">
        <input type="hidden" name="date" value={date} />
        <label className="text-[12px] text-soft">
          区分
          <select name="kind" className="field mt-0.5" defaultValue="expense">
            <option value="income">収入</option>
            <option value="expense">支出</option>
          </select>
        </label>
        <label className="text-[12px] text-soft">
          項目
          <input name="category" className="field mt-0.5" placeholder="例: 消耗品の購入、釣銭の補充" maxLength={40} required />
        </label>
        <label className="text-[12px] text-soft">
          金額(円)
          <input name="amount" type="number" inputMode="numeric" min={1} className="field mt-0.5 text-right tabular-nums" required />
        </label>
        <label className="text-[12px] text-soft">
          支払方法
          <select name="paymentMethod" className="field mt-0.5" defaultValue="cash">
            {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((p) => (
              <option key={p} value={p}>{PAYMENT_LABELS[p]}</option>
            ))}
          </select>
        </label>
        <label className="text-[12px] text-soft">
          メモ
          <input name="note" className="field mt-0.5" maxLength={200} placeholder="任意" />
        </label>
        <SubmitButton className="btn-secondary h-10">追加</SubmitButton>
        <div className="sm:col-span-6">
          <FormError message={state?.error} />
        </div>
      </KeepForm>
    </div>
  );
}
