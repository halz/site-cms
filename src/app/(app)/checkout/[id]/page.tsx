import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getPromoRules } from "@/lib/data/promotions";
import { getReservation } from "@/lib/data/reservations";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "会計" };

export default async function CheckoutPage({ params }: PageProps<"/checkout/[id]">) {
  const { id } = await params;
  const r = await getReservation(Number(id));
  if (!r) notFound();
  if (r.sale || r.status === "cancelled" || r.status === "no_show") redirect(`/reservations/${r.id}`);
  const rules = await getPromoRules();

  return (
    <>
      <PageHeader title="会計" back={`/reservations/${r.id}`} />
      <p className="mb-3 text-sm text-muted">
        {formatDateJa(r.date)} {minToHm(r.startMin)}〜 <b className="text-ink">{r.customer.name} 様</b>
      </p>
      <CheckoutForm
        reservationId={r.id}
        date={r.date}
        rules={rules}
        initialItems={r.menus.map((m) => ({ kind: "service" as const, name: m.name, amount: m.price, menuId: m.menuId }))}
      />
    </>
  );
}
