import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { canEditSale } from "@/lib/auth";
import { listConsentsForReservation } from "@/lib/data/consents";
import { listRetailItemsForCheckout } from "@/lib/data/inventory";
import { getActiveMenus } from "@/lib/data/menus";
import { missingConsentTypes } from "@/lib/domain/consent";
import { applyPromotions } from "@/lib/domain/promotions";
import { getConsentSettings } from "@/lib/settings";
import { getPromoRules } from "@/lib/data/promotions";
import { getReservation } from "@/lib/data/reservations";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { isInactiveStatus } from "@/lib/labels";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "会計" };

export default async function CheckoutPage({ params, searchParams }: PageProps<"/admin/checkout/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await getReservation(Number(id));
  if (!r) redirect(`/admin/reservations/${id}`); // 削除済みなら予約詳細(削除の記録)へ
  // 会計後の修正(?edit=1)は Godmode か、設定 → 権限で許可されたスタッフだけ。会計がまだなら通常の会計へ、許可がなければ予約詳細へ
  const editing = sp.edit === "1" && Boolean(r.sale) && (await canEditSale());
  // 会計履歴から修正に来たときの戻り先
  const returnTo = editing && typeof sp.back === "string" && /^\/sales(\?|$)/.test(sp.back) ? sp.back : undefined;
  if (!editing && (r.sale || isInactiveStatus(r.status) || r.status === "requested" || r.status === "proposed")) redirect(`/admin/reservations/${r.id}`);
  const [rules, consentSettings, signed, menus, products] = await Promise.all([
    getPromoRules(),
    getConsentSettings(),
    listConsentsForReservation(r.id),
    getActiveMenus(),
    listRetailItemsForCheckout(),
  ]);
  // 紐付いたメニューの同意書が未署名なら、会計前に気づけるよう注意を出す
  const missing = editing ? [] : missingConsentTypes(r.menus, consentSettings.types, signed.map((c) => c.typeId));

  // 修正のときは今の明細から。セット割の行は自動で計算し直すので除き、当時外していたセット割は外したままにする
  const saleItems = editing ? r.sale!.items : [];
  const initialItems = editing
    ? saleItems
        .filter((i) => i.promotionId == null)
        .map((i) =>
          i.kind === "discount"
            ? { kind: "discount" as const, name: i.name, amount: Math.abs(i.amount), mode: "yen" as const }
            : { kind: i.kind, name: i.name, amount: i.amount, menuId: i.menuId, exempt: i.discountExempt },
        )
    : r.menus.map((m) => ({ kind: "service" as const, name: m.name, amount: m.price, menuId: m.menuId, exempt: Boolean(m.menu?.discountExempt) }));
  const appliedBefore = new Set(saleItems.map((i) => i.promotionId).filter((x): x is number => x != null));
  const excludedPromotions = editing
    ? applyPromotions(
        initialItems.filter((i) => i.kind !== "discount").map((i, key) => ({ key, menuId: i.kind === "service" ? (i.menuId ?? null) : null, amount: Math.abs(i.amount) })),
        rules,
        r.date,
      )
        .map((p) => p.promotionId)
        .filter((pid) => !appliedBefore.has(pid))
    : [];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={`${editing ? "会計の修正" : "会計"} ・ ${r.customer.name} 様`}
        back={returnTo ?? `/admin/reservations/${r.id}`}
        meta={<span className="text-[12px] text-subtle tabular-nums">{formatDateJa(r.date)} {minToHm(r.startMin)}〜</span>}
      />
      {editing && <p className="banner-warning mb-4">会計済みの内容を修正します。修正前と修正後の内容は、予約詳細の「会計の履歴」に残ります。</p>}
      {missing.length > 0 && (
        <div className="banner-warning mb-4 flex flex-wrap items-center gap-2">
          <span className="font-medium">同意書が未署名です: {missing.map((t) => t.title).join("・")}</span>
          <span>会計の前にお客様に署名してもらってください。</span>
          <Link href={`/admin/reservations/${r.id}/consent`} className="btn-primary ml-auto">
            同意書に署名してもらう
          </Link>
        </div>
      )}
      <CheckoutForm
        reservationId={r.id}
        date={r.date}
        rules={rules}
        menus={[
          ...menus.map((m) => ({ id: m.id, name: m.name, category: m.category, price: m.price, discountExempt: m.discountExempt })),
          // この予約のサブスクメニュー(0 円)。行ごとのメニュー選択だけに出し、「メニューから追加」には出さない
          ...r.menus
            .filter((m) => m.menu?.isSubscription)
            .map((m) => ({ id: m.menu!.id, name: m.menu!.name, category: m.menu!.category, price: 0, discountExempt: m.menu!.discountExempt, isSubscription: true })),
        ]}
        products={products}
        initialItems={initialItems}
        edit={editing ? { paymentMethod: r.sale!.paymentMethod, excludedPromotions, returnTo } : undefined}
      />
    </div>
  );
}
