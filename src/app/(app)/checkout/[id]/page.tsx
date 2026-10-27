import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { listConsentsForReservation } from "@/lib/data/consents";
import { missingConsentTypes } from "@/lib/domain/consent";
import { getConsentSettings } from "@/lib/settings";
import { getPromoRules } from "@/lib/data/promotions";
import { getReservation } from "@/lib/data/reservations";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { isInactiveStatus } from "@/lib/labels";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "会計" };

export default async function CheckoutPage({ params }: PageProps<"/checkout/[id]">) {
  const { id } = await params;
  const r = await getReservation(Number(id));
  if (!r) notFound();
  if (r.sale || isInactiveStatus(r.status) || r.status === "requested" || r.status === "proposed") redirect(`/reservations/${r.id}`);
  const [rules, consentSettings, signed] = await Promise.all([getPromoRules(), getConsentSettings(), listConsentsForReservation(r.id)]);
  // 紐付いたメニューの同意書が未署名なら、会計前に気づけるよう注意を出す
  const missing = missingConsentTypes(r.menus, consentSettings.types, signed.map((c) => c.typeId));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={`会計 ・ ${r.customer.name} 様`}
        back={`/reservations/${r.id}`}
        meta={<span className="text-[12px] text-subtle tabular-nums">{formatDateJa(r.date)} {minToHm(r.startMin)}〜</span>}
      />
      {missing.length > 0 && (
        <div className="banner-warning mb-4 flex flex-wrap items-center gap-2">
          <span className="font-medium">同意書が未署名です: {missing.map((t) => t.title).join("・")}</span>
          <span>会計の前にお客様に署名してもらってください。</span>
          <Link href={`/reservations/${r.id}/consent`} className="btn-primary ml-auto">
            同意書に署名してもらう
          </Link>
        </div>
      )}
      <CheckoutForm
        reservationId={r.id}
        date={r.date}
        rules={rules}
        initialItems={r.menus.map((m) => ({ kind: "service" as const, name: m.name, amount: m.price, menuId: m.menuId }))}
      />
    </div>
  );
}
