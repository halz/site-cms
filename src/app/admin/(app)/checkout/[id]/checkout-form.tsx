"use client";

import { useActionState, useState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import type { PaymentMethod, SaleItemKind } from "@/db/schema";
import { PlusIcon, XIcon } from "@/components/icons";
import { SearchSelect, type SearchOption } from "@/components/search-select";
import { type DiscountMode, resolveDiscounts } from "@/lib/domain/checkout";
import { applyPromotions, type PromoRule } from "@/lib/domain/promotions";
import { MENU_CATEGORIES, MENU_CATEGORY_LABELS, tagStyle } from "@/lib/labels";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { checkout, type CheckoutState, updateSale } from "../actions";

type Item = { key: number; kind: SaleItemKind; name: string; amount: number; menuId?: number | null; mode?: DiscountMode; rate?: number; productId?: number | null; exempt?: boolean };
export type CheckoutMenu = { id: number; name: string; category: string; price: number; discountExempt?: boolean; isSubscription?: boolean };
export type CheckoutProduct = { id: number; name: string; price: number | null; barcode: string | null; sku: string | null; stock: number; unit: string; categoryName: string | null; discountExempt?: boolean };

const KIND_LABELS: Record<SaleItemKind, string> = { service: "施術", product: "物販", discount: "割引" };

/** メニューの選択肢(カテゴリごと) */
function MenuOptions({ menus }: { menus: CheckoutMenu[] }) {
  return (
    <>
      {MENU_CATEGORIES.map((c) => {
        const list = menus.filter((m) => (MENU_CATEGORIES as readonly string[]).includes(m.category) ? m.category === c : c === "other");
        if (!list.length) return null;
        return (
          <optgroup key={c} label={MENU_CATEGORY_LABELS[c]}>
            {list.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}（{yen(m.price)}）
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

export function CheckoutForm({
  reservationId,
  date,
  rules,
  menus,
  products,
  initialItems,
  edit,
}: {
  reservationId: number;
  date: string;
  rules: PromoRule[];
  menus: CheckoutMenu[];
  /** 物販の選択肢(店販品) */
  products: CheckoutProduct[];
  initialItems: Omit<Item, "key">[];
  /** 会計後の修正のとき: 今の支払方法と、外していたセット割 */
  edit?: { paymentMethod: PaymentMethod; excludedPromotions: number[]; returnTo?: string };
}) {
  const [state, action] = useActionState<CheckoutState, FormData>((edit ? updateSale : checkout).bind(null, reservationId), null);
  const [items, setItems] = useState<Item[]>(initialItems.map((i, key) => ({ ...i, key })));
  const [nextKey, setNextKey] = useState(initialItems.length);
  const [excluded, setExcluded] = useState<number[]>(edit?.excludedPromotions ?? []);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const menuById = new Map(menus.map((m) => [m.id, m]));
  const menuOptions: SearchOption[] = MENU_CATEGORIES.flatMap((c) =>
    menus
      // サブスクメニューは予約から来た行だけ(ここからは追加しない)
      .filter((m) => !m.isSubscription && ((MENU_CATEGORIES as readonly string[]).includes(m.category) ? m.category === c : c === "other"))
      .map((m) => ({ id: m.id, label: m.name, group: MENU_CATEGORY_LABELS[c], right: yen(m.price), keywords: MENU_CATEGORY_LABELS[c] })),
  );
  const productById = new Map(products.map((p) => [p.id, p]));
  const productOptions: SearchOption[] = products.map((p) => ({
    id: p.id,
    label: p.name,
    group: p.categoryName ?? "店販品",
    hint: `在庫 ${Number.isInteger(p.stock) ? p.stock : p.stock.toFixed(1)}${p.unit}${p.barcode ? ` ・ ${p.barcode}` : ""}`,
    right: p.price != null ? yen(p.price) : "価格未設定",
    keywords: p.sku ?? "",
    code: p.barcode,
  }));

  // セット割は施術・物販だけで判定(外したものも表示して戻せるようにする)
  const promoLines = items
    .filter((i) => i.kind !== "discount")
    .map((i) => ({ key: i.key, menuId: i.kind === "service" ? (i.menuId ?? null) : null, amount: Math.abs(i.amount) }));
  const possible = applyPromotions(promoLines, rules, date);
  const applied = applyPromotions(promoLines, rules, date, excluded);
  const setSaving = applied.reduce((a, p) => a + p.saving, 0);
  // 割引(円 / %)はサーバーと同じ計算で表示する
  const resolved = resolveDiscounts(items, setSaving);
  const discountOf = (i: Item) => {
    if (i.kind !== "discount") return 0;
    if (i.mode === "percent") return Math.floor((resolved.base * (Number(i.rate) || 0)) / 100);
    return Math.abs(i.amount);
  };
  const total = resolved.subtotal - items.reduce((a, i) => a + discountOf(i), 0);

  const push = (item: Omit<Item, "key">) => {
    setItems((list) => [...list, { ...item, key: nextKey }]);
    setNextKey((k) => k + 1);
  };
  const add = (kind: SaleItemKind) => push(kind === "discount" ? { kind, name: "割引", amount: 0, mode: "yen", rate: 10 } : { kind, name: "", amount: 0 });
  const addMenu = (id: number) => {
    const m = menuById.get(id);
    if (m) push({ kind: "service", name: m.name, amount: m.isSubscription ? 0 : m.price, menuId: m.id, exempt: Boolean(m.discountExempt) });
  };
  const addProduct = (id: number) => {
    const p = productById.get(id);
    if (!p) return;
    // 価格未設定の品目は 0 円で入れて、金額欄にカーソルを置く
    if (p.price == null) setFocusKey(nextKey);
    push({ kind: "product", name: p.name, amount: p.price ?? 0, productId: p.id, exempt: Boolean(p.discountExempt) });
  };
  const update = (key: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  return (
    <KeepForm action={action} className="space-y-4">
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          items.map(({ kind, name, amount, menuId, mode, rate, productId, exempt }) => ({
            kind,
            name,
            amount,
            menuId: menuId ?? null,
            ...(kind === "discount" ? { mode: mode ?? "yen", rate: Number(rate) || 0 } : { exempt: Boolean(exempt), ...(kind === "product" && productId ? { productId } : {}) }),
          })),
        )}
      />
      <input type="hidden" name="excludedPromotions" value={JSON.stringify(excluded)} />
      {edit?.returnTo && <input type="hidden" name="returnTo" value={edit.returnTo} />}
      <section className="card space-y-2">
        <h2 className="section-title">明細</h2>
        {items.map((i) => (
          <div key={i.key} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <span className="chip w-12 shrink-0 justify-center border" style={tagStyle(i.kind === "discount" ? "green" : i.kind === "product" ? "orange" : "neutral")}>
              {KIND_LABELS[i.kind]}
            </span>
            {i.kind === "service" && i.menuId != null && menus.some((m) => m.id === i.menuId && m.isSubscription) && (
              <span className="chip shrink-0 border border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] text-[11px] text-[var(--tag-purple-text)]" title="サブスクの 1 回分（0 円）">
                サブスク
              </span>
            )}
            {i.exempt && (
              <span className="chip shrink-0 border text-[11px] text-subtle" title="合計に対する割引（% / 円）の対象金額に含めません">
                割引対象外
              </span>
            )}
            <input
              className="field min-w-0 flex-1 py-2"
              value={i.name}
              placeholder={i.kind === "product" ? "商品名" : i.kind === "discount" ? "割引名（例: 学割）" : "品目"}
              onChange={(e) => update(i.key, { name: e.target.value, ...(i.kind === "service" ? { menuId: null, exempt: false } : i.kind === "product" ? { productId: null, exempt: false } : {}) })}
              aria-label="品目名"
            />
            {i.kind === "service" && (
              <select
                className="field w-36 shrink-0 py-2 text-[13px]"
                value={i.menuId ?? ""}
                onChange={(e) => {
                  const m = menuById.get(Number(e.target.value));
                  update(i.key, m ? { name: m.name, amount: m.isSubscription ? 0 : m.price, menuId: m.id, exempt: Boolean(m.discountExempt) } : { menuId: null, exempt: false });
                }}
                aria-label="メニューから選ぶ"
              >
                <option value="">手入力</option>
                <MenuOptions menus={menus} />
              </select>
            )}
            {i.kind === "discount" && (
              <div className="flex shrink-0 rounded-lg border border-border bg-secondary p-0.5 text-[12px]" role="group" aria-label="割引の種類">
                {(["yen", "percent"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={(i.mode ?? "yen") === m}
                    onClick={() => update(i.key, { mode: m })}
                    className={`h-8 rounded-md px-2.5 transition-colors ${(i.mode ?? "yen") === m ? "bg-primary text-primary-foreground" : "text-soft hover:bg-hover"}`}
                  >
                    {m === "yen" ? "円" : "%"}
                  </button>
                ))}
              </div>
            )}
            {i.kind === "discount" && i.mode === "percent" ? (
              <span className="flex shrink-0 items-center gap-1">
                <input
                  className="field w-16 py-2 text-right tabular-nums"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={100}
                  value={i.rate || ""}
                  onChange={(e) => update(i.key, { rate: Number(e.target.value) || 0 })}
                  aria-label="割引率(%)"
                />
                <span className="text-[13px] text-soft">%</span>
                <span className="w-20 text-right text-[13px] text-success tabular-nums">{yen(-discountOf(i))}</span>
              </span>
            ) : (
              <input
                className={`field w-24 shrink-0 py-2 text-right tabular-nums ${i.kind === "discount" ? "text-success" : ""}`}
                type="number"
                inputMode="numeric"
                value={i.amount || ""}
                placeholder={i.kind === "discount" ? "割引額" : "0"}
                onChange={(e) => update(i.key, { amount: Math.abs(Number(e.target.value) || 0) })}
                autoFocus={i.key === focusKey}
                aria-label={i.kind === "discount" ? "割引額" : "金額"}
              />
            )}
            <button type="button" className="btn-icon-ghost" onClick={() => setItems((list) => list.filter((x) => x.key !== i.key))} aria-label="削除">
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
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {menus.length > 0 && <SearchSelect label={<><PlusIcon className="size-3" />メニューから追加</>} placeholder="メニュー名で絞り込み" options={menuOptions} onSelect={(o) => addMenu(o.id)} />}
          {products.length > 0 && (
            <SearchSelect
              label={<><PlusIcon className="size-3" />物販を追加</>}
              placeholder="商品名・JAN・品番で絞り込み"
              options={productOptions}
              onSelect={(o) => addProduct(o.id)}
              scan
              empty="該当する店販品がありません"
            />
          )}
          <button type="button" className="btn-ghost" onClick={() => add("service")}>
            <PlusIcon className="size-3" />
            施術（手入力）
          </button>
          <button type="button" className="btn-ghost" onClick={() => add("product")}>
            <PlusIcon className="size-3" />
            物販（手入力）
          </button>
          <button type="button" className="btn-ghost" onClick={() => add("discount")}>
            <PlusIcon className="size-3" />
            割引
          </button>
        </div>
        <p className="text-[11px] text-subtle">割引の % は、施術と物販の合計（「割引対象外」の品目を除く）からセット割を引いた金額に対してかかります（1 円未満は切り捨て）。</p>
      </section>

      <section className="card">
        <h2 className="section-title">支払方法</h2>
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((p) => (
            <label key={p} className="choice h-10">
              <input type="radio" name="paymentMethod" value={p} defaultChecked={p === (edit?.paymentMethod ?? "cash")} className="sr-only" />
              {PAYMENT_LABELS[p]}
            </label>
          ))}
        </div>
      </section>

      <div className="card flex items-baseline justify-between">
        <span className="text-[12px] text-soft">合計（税込）</span>
        <span className="text-[28px] leading-none font-semibold tracking-[-0.01em] tabular-nums">{yen(total)}</span>
      </div>

      {edit && (
        <label className="card block">
          <span className="label">修正の理由（履歴に残ります）</span>
          <input name="reason" className="field" maxLength={200} placeholder="例: 金額の打ち間違い、支払方法の変更" />
        </label>
      )}

      <FormError message={state?.error ?? resolved.error} />
      <SubmitButton className="btn-primary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5" pendingText="記録中…">
        {edit ? "会計を修正する" : "会計を確定する"}
      </SubmitButton>
    </KeepForm>
  );
}
