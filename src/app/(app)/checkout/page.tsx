import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/page-header";
import { getAwaitingCheckout, menuLabel } from "@/lib/data/reservations";
import { yen } from "@/lib/domain/report";
import { formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { STATUS_LABELS, statusStyle } from "@/lib/labels";

export const metadata: Metadata = { title: "会計待ち" };

export default async function AwaitingCheckoutPage() {
  const today = jstDate();
  const list = await getAwaitingCheckout(today);
  return (
    <div className="space-y-4">
      <PageHeader title="会計待ち" />
      <p className="text-xs text-muted">施術中のお客様と、前日以前の予約で会計がまだのものです。過去日のものは会計するか、予約詳細から無断キャンセルにしてください。</p>
      {list.length === 0 ? (
        <Empty>会計待ちはありません</Empty>
      ) : (
        <ul className="space-y-2">
          {list.map((r) => (
            <li key={r.id} className="card flex items-center gap-3 p-3">
              <div className="w-20 text-sm tabular-nums">
                {r.date !== today && <p className="text-xs text-danger">{formatDateJa(r.date)}</p>}
                <p className="font-bold">{minToHm(r.startMin)}</p>
              </div>
              <Link href={`/reservations/${r.id}`} className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.customer.name} 様</p>
                <p className="truncate text-xs text-muted">
                  {menuLabel(r.menus)}・{yen(r.menus.reduce((a, m) => a + m.price, 0))}
                </p>
              </Link>
              <span className="chip border" style={statusStyle(r.status)}>
                {STATUS_LABELS[r.status]}
              </span>
              <Link href={`/checkout/${r.id}`} className="btn-primary min-h-9 px-3">
                会計
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
