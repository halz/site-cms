import type { Metadata } from "next";
import Link from "next/link";
import { getAwaitingCheckout, menuLabel } from "@/lib/data/reservations";
import { yen } from "@/lib/domain/report";
import { formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { STATUS_LABELS, statusStyle } from "@/lib/labels";

export const metadata: Metadata = { title: "会計待ち" };

export default async function AwaitingCheckoutPage() {
  const today = jstDate();
  const list = await getAwaitingCheckout(today);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <p className="text-[13px] leading-relaxed text-soft">
        施術中のお客様と、前日以前の予約で会計がまだのものです。過去日のものは会計するか、予約詳細から無断キャンセルにしてください。
      </p>
      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-[13px] text-subtle">会計待ちはありません</p>
      ) : (
        <ul className="list">
          {list.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <span className="w-16 shrink-0 tabular-nums">
                {r.date !== today && <span className="block text-[11px] text-danger">{formatDateJa(r.date)}</span>}
                <span className="text-[14px] font-medium">{minToHm(r.startMin)}</span>
              </span>
              <Link href={`/admin/reservations/${r.id}`} className="min-w-0 flex-1">
                <span className="block truncate text-[14px] leading-tight hover:underline">{r.customer.name} 様</span>
                <span className="mt-1 block truncate text-[12px] leading-tight text-subtle">
                  {menuLabel(r.menus)}・{yen(r.menus.reduce((a, m) => a + m.price, 0))}
                </span>
              </Link>
              <span className="chip border" style={statusStyle(r.status)}>
                {STATUS_LABELS[r.status]}
              </span>
              <Link href={`/admin/checkout/${r.id}`} className="btn-primary">
                会計
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
