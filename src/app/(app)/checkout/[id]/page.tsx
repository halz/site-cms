import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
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
  const rules = await getPromoRules();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={`会計 ・ ${r.customer.name} 様`}
        back={`/reservations/${r.id}`}
        meta={<span className="text-[12px] text-subtle tabular-nums">{formatDateJa(r.date)} {minToHm(r.startMin)}〜</span>}
      />
      <CheckoutForm
        reservationId={r.id}
        date={r.date}
        rules={rules}
        initialItems={r.menus.map((m) => ({ kind: "service" as const, name: m.name, amount: m.price, menuId: m.menuId }))}
      />
    </div>
  );
}
