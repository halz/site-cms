"use client";

import { useActionState, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { PaymentMethod, SaleItemKind } from "@/db/schema";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { checkout, type CheckoutState } from "../actions";

type Item = { key: number; kind: SaleItemKind; name: string; amount: number };

const KIND_LABELS: Record<SaleItemKind, string> = { service: "施術", product: "物販", discount: "割引" };

export function CheckoutForm({
  reservationId,
  initialItems,
}: {
  reservationId: number;
  initialItems: Omit<Item, "key">[];
}) {
  const [state, action] = useActionState<CheckoutState, FormData>(checkout.bind(null, reservationId), null);
  const [items, setItems] = useState<Item[]>(initialItems.map((i, key) => ({ ...i, key })));
  const [nextKey, setNextKey] = useState(initialItems.length);

  const signed = (i: Item) => (i.kind === "discount" ? -Math.abs(i.amount) : Math.abs(i.amount));
  const total = items.reduce((a, i) => a + signed(i), 0);

  const add = (kind: SaleItemKind) => {
    setItems((list) => [...list, { key: nextKey, kind, name: kind === "discount" ? "割引" : "", amount: 0 }]);
    setNextKey((k) => k + 1);
  };
  const update = (key: number, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  return (
    <KeepForm action={action} className="space-y-4">
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(items.map(({ kind, name, amount }) => ({ kind, name, amount })))}
      />
      <section className="card space-y-2">
        <h2 className="section-title">明細</h2>
        {items.map((i) => (
          <div key={i.key} className="flex items-center gap-2">
            <span className="chip w-10 justify-center bg-surface-2 text-muted">{KIND_LABELS[i.kind]}</span>
            <input
              className="field min-w-0 flex-1 py-2"
              value={i.name}
              placeholder={i.kind === "product" ? "商品名" : "品目"}
              onChange={(e) => update(i.key, { name: e.target.value })}
              aria-label="品目名"
            />
            <input
              className="field w-24 py-2 text-right tabular-nums"
              type="number"
              inputMode="numeric"
              value={i.amount || ""}
              onChange={(e) => update(i.key, { amount: Number(e.target.value) || 0 })}
              aria-label="金額"
            />
            <button
              type="button"
              className="px-1 text-muted"
              onClick={() => setItems((list) => list.filter((x) => x.key !== i.key))}
              aria-label="削除"
            >
              ✕
            </button>
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <button type="button" className="btn-ghost min-h-9 px-2" onClick={() => add("service")}>＋施術</button>
          <button type="button" className="btn-ghost min-h-9 px-2" onClick={() => add("product")}>＋物販</button>
          <button type="button" className="btn-ghost min-h-9 px-2" onClick={() => add("discount")}>＋割引</button>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">支払方法</h2>
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((p) => (
            <label
              key={p}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-line text-sm has-checked:border-accent has-checked:bg-accent-soft has-checked:font-semibold has-checked:text-accent"
            >
              <input type="radio" name="paymentMethod" value={p} defaultChecked={p === "cash"} className="sr-only" />
              {PAYMENT_LABELS[p]}
            </label>
          ))}
        </div>
      </section>

      <div className="card flex items-baseline justify-between">
        <span className="text-sm text-muted">合計（税込）</span>
        <span className="text-2xl font-bold tabular-nums text-accent">{yen(total)}</span>
      </div>

      <FormError message={state?.error} />
      <SubmitButton className="btn-primary w-full" pendingText="記録中…">
        会計を確定する
      </SubmitButton>
    </KeepForm>
  );
}
