import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getSaleDetail } from "@/lib/data/sales-history";
import { getSettings } from "@/lib/settings";
import { ReceiptPreview } from "./receipt-preview";

export const metadata: Metadata = { title: "レシートの印刷" };

/** レシート・領収書の印刷プレビュー(管理画面のメニューなしで紙だけを出す) */
export default async function ReceiptPage({ params, searchParams }: PageProps<"/admin/receipt/[id]">) {
  await requireAuth();
  const { id } = await params;
  const sp = await searchParams;
  const [s, shop] = await Promise.all([getSaleDetail(Number(id)), getSettings()]);
  if (!s) notFound();
  // 戻り先は会計履歴だけ(外部 URL へは戻さない)
  const back = typeof sp.back === "string" && /^\/sales(\?|$)/.test(sp.back) ? sp.back : `/admin/sales?sale=${s.id}`;
  return (
    <ReceiptPreview
      back={back}
      shop={{ shopName: shop.shopName, shopPhone: shop.shopPhone, shopAddress: shop.shopAddress, invoiceNumber: shop.invoiceNumber, receiptFooter: shop.receiptFooter }}
      sale={{
        saleId: s.id,
        date: s.date,
        at: s.createdAt,
        customerName: s.customer?.name ?? null,
        staffName: s.reservation?.staff?.name ?? null,
        paymentMethod: s.paymentMethod,
        total: s.total,
        items: s.items.map((i) => ({ kind: i.kind, name: i.name, amount: i.amount })),
      }}
    />
  );
}
