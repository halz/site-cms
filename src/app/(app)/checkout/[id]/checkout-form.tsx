"use client";

import { useActionState, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { PaymentMethod, SaleItemKind } from "@/db/schema";
import { PlusIcon, XIcon } from "@/components/icons";
import { applyPromotions, type PromoRule } from "@/lib/domain/promotions";
import { tagStyle } from "@/lib/labels";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { checkout, type CheckoutState } from "../actions";

type Item = { key: number; kind: SaleItemKind; name: string; amount: number; menuId?: number | null };

const KIND_LABELS: Record<SaleItemKind, string> = { service: "施術", product: "物販", discount: "割引" };

export function CheckoutForm({
  reservationId,
  date,
  rules,
  initialItems,
}: {
  reservationId: number;
  date: string;
  rules: PromoRule[];
  initialItems: Omit<Item, "key">[];
}) {
  const [state, action] = useActionState<CheckoutState, FormData>(checkout.bind(null, reservationId), null);
  const [items, setItems] = useState<Item[]>(initialItems.map((i, key) => ({ ...i, key })));
  const [nextKey, setNextKey] = useState(initialItems.length);

  const [excluded, setExcluded] = useState<number[]>([]);

  const signed = (i: Item) => (i.kind === "discount" ? -Math.abs(i.amount) : Math.abs(i.amount));
  const promoLines = items.map((i) => ({ key: i.key, menuId: i.kind === "service" ? (i.menuId ?? null) : null, amount: Math.abs(i.amount) }));
  // 適用可能なセット割(外したものも表示して戻せるようにする)
  const possible = applyPromotions(promoLines, rules, date);
  const applied = applyPromotions(promoLines, rules, date, excluded);
  const total = items.reduce((a, i) => a + signed(i), 0) - applied.reduce((a, p) => a + p.saving, 0);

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
        value={JSON.stringify(items.map(({ kind, name, amount, menuId }) => ({ kind, name, amount, menuId: menuId ?? null })))}
      />
      <input type="hidden" name="excludedPromotions" value={JSON.stringify(excluded)} />
      <section className="card space-y-2">
        <h2 className="section-title">明細</h2>
        {items.map((i) => (
          <div key={i.key} className="flex items-center gap-2">
            <span className="chip w-12 shrink-0 justify-center border" style={tagStyle(i.kind === "discount" ? "green" : i.kind === "product" ? "orange" : "neutral")}>{KIND_LABELS[i.kind]}</span>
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
              className="btn-icon-ghost"
              onClick={() => setItems((list) => list.filter((x) => x.key !== i.key))}
              aria-label="削除"
            >
              <XIcon />
            </button>
          </div>
        ))}
        {applied.map((p) => (
          <div key={p.promotionId} className="flex items-center gap-2 rounded-lg border border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] py-1.5 pr-1.5 pl-2 text-[13px]">
            <span className="chip w-12 shrink-0 justify-center border border-[var(--tag-purple-border)] text-[var(--tag-purple-text)]">セット</span>
            <span className="flex-1 truncate text-[var(--tag-purple-text)]">{p.name}</span>
            <span className="font-medium text-[var(--tag-purple-text)] tabular-nums">{yen(-p.saving)}</span>
            <button type="button" className="btn-ghost h-7 px-2.5 sm:h-6" onClick={() => setExcluded((e) => [...e, p.promotionId])}>
              外す
            </button>
          </div>
        ))}
        {possible
          .filter((p) => excluded.includes(p.promotionId))
          .map((p) => (
            <button
              key={p.promotionId}
              type="button"
              className="w-full rounded-lg border border-dashed border-line-strong px-3 py-2 text-left text-[12px] text-subtle transition-colors hover:text-foreground"
              onClick={() => setExcluded((e) => e.filter((id) => id !== p.promotionId))}
            >
              ＋ セット割「{p.name}」を適用する（{yen(p.saving)} 引き）
            </button>
          ))}
        <div className="flex gap-2 pt-1">
          <button type="button" className="btn-ghost" onClick={() => add("service")}>
            <PlusIcon className="size-3" />
            施術
          </button>
          <button type="button" className="btn-ghost" onClick={() => add("product")}>
            <PlusIcon className="size-3" />
            物販
          </button>
          <button type="button" className="btn-ghost" onClick={() => add("discount")}>
            <PlusIcon className="size-3" />
            割引
          </button>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">支払方法</h2>
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((p) => (
            <label
              key={p}
              className="choice h-10"
            >
              <input type="radio" name="paymentMethod" value={p} defaultChecked={p === "cash"} className="sr-only" />
              {PAYMENT_LABELS[p]}
            </label>
          ))}
        </div>
      </section>

      <div className="card flex items-baseline justify-between">
        <span className="text-[12px] text-soft">合計（税込）</span>
        <span className="text-[28px] leading-none font-semibold tracking-[-0.01em] tabular-nums">{yen(total)}</span>
      </div>

      <FormError message={state?.error} />
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5" pendingText="記録中…">
        会計を確定する
      </SubmitButton>
    </KeepForm>
  );
}
