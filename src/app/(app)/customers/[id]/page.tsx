import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlusIcon } from "@/components/icons";
import { Empty, PageHeader } from "@/components/page-header";
import { getCustomer, getCustomerHistory, getCustomerStats } from "@/lib/data/customers";
import { menuLabel } from "@/lib/data/reservations";
import { yen } from "@/lib/domain/report";
import { diffDays, formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { STATUS_LABELS, statusStyle } from "@/lib/labels";

export const metadata: Metadata = { title: "顧客カルテ" };

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const { id } = await params;
  const customer = await getCustomer(Number(id));
  if (!customer) notFound();
  const [stats, history] = await Promise.all([getCustomerStats(customer.id), getCustomerHistory(customer.id)]);
  const today = jstDate();
  const upcoming = history.filter((h) => h.date >= today && h.status === "booked").reverse();
  const past = history.filter((h) => !(h.date >= today && h.status === "booked"));

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${customer.name} 様`}
        back="/customers"
        action={
          <Link href={`/customers/${customer.id}/edit`} className="btn-secondary min-h-9 px-3">
            編集
          </Link>
        }
      />

      <section className="card space-y-1 text-sm">
        {customer.kana && <p className="text-muted">{customer.kana}</p>}
        {customer.phone && (
          <p>
            📞 <a href={`tel:${customer.phone}`} className="text-accent">{customer.phone}</a>
          </p>
        )}
        {customer.email && <p>✉️ {customer.email}</p>}
        {customer.birthday && <p>🎂 {customer.birthday.slice(5).replace("-", "/")}</p>}
        {customer.source && <p className="text-muted">きっかけ：{customer.source}</p>}
        {customer.notes && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-surface-2 p-3">{customer.notes}</p>}
        {!customer.allowContact && <p className="text-xs text-danger">連絡不可（リマインド等は作成されません）</p>}
      </section>

      <section className="grid grid-cols-3 gap-2">
        <Stat label="来店回数" value={`${stats.visitCount}回`} />
        <Stat label="平均単価" value={yen(stats.averageSpent)} />
        <Stat
          label="最終来店"
          value={stats.lastVisitDate ? `${diffDays(stats.lastVisitDate, today)}日前` : "—"}
        />
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title mb-0">今後の予約</h2>
          <Link href={`/reservations/new?customer=${customer.id}`} className="btn-ghost min-h-8 px-2">
            <PlusIcon className="size-4" />
            予約を入れる
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted">予約はありません</p>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((r) => (
              <li key={r.id}>
                <Link href={`/reservations/${r.id}`} className="card block p-3 text-sm">
                  <b className="tabular-nums">
                    {formatDateJa(r.date)} {minToHm(r.startMin)}
                  </b>
                  <span className="ml-2">{menuLabel(r.menus)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="section-title">来店履歴・カルテ</h2>
        {past.length === 0 ? (
          <Empty>履歴はまだありません</Empty>
        ) : (
          <ul className="space-y-2">
            {past.map((r) => (
              <li key={r.id}>
                <Link href={`/reservations/${r.id}`} className="card block p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <b className="tabular-nums">{formatDateJa(r.date)}</b>
                    <span className="flex-1 truncate">{menuLabel(r.menus)}</span>
                    {r.status === "done" ? (
                      <span className="tabular-nums">{r.sale ? yen(r.sale.total) : ""}</span>
                    ) : (
                      <span className="chip border" style={statusStyle(r.status)}>{STATUS_LABELS[r.status]}</span>
                    )}
                  </div>
                  {r.karte && (
                    <div className="mt-2 space-y-0.5 text-xs text-muted">
                      {r.karte.treatment && <p>施術：{r.karte.treatment}</p>}
                      {r.karte.recipe && <p>薬剤：{r.karte.recipe}</p>}
                      {r.karte.memo && <p>メモ：{r.karte.memo}</p>}
                    </div>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-3 text-center">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="font-bold tabular-nums">{value}</p>
    </div>
  );
}
