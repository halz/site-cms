import type { Metadata } from "next";
import Link from "next/link";
import { DateNav } from "@/components/date-nav";
import { Empty } from "@/components/page-header";
import type { PaymentMethod } from "@/db/schema";
import { computeDailySummary, getClosedReport } from "@/lib/data/reports";
import { getReservationsForDate, menuLabel } from "@/lib/data/reservations";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { isValidDate, jstDate, monthOf } from "@/lib/domain/time";
import { closeDayAction } from "./actions";

export const metadata: Metadata = { title: "売上" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const today = jstDate();
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : today;

  const [summary, closed, dayRes] = await Promise.all([
    computeDailySummary(date),
    getClosedReport(date),
    getReservationsForDate(date),
  ]);
  const paid = dayRes.filter((r) => r.sale);
  const changedSinceClose = closed && closed.snapshot.total !== summary.total;

  return (
    <div className="space-y-5">
      {/* 日報 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">日報</h1>
          <DateNav date={date} today={today} basePath="/reports" />
        </div>

        <div className="card">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">売上合計</span>
            <span className="text-3xl font-bold tabular-nums text-accent">{yen(summary.total)}</span>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
            <Mini label="客数" value={`${summary.salesCount}人`} />
            <Mini label="客単価" value={yen(summary.averagePerCustomer)} />
            <Mini label="新規 / 再来" value={`${summary.newCustomers} / ${summary.repeatCustomers}`} />
            <Mini label="施術" value={yen(summary.serviceTotal)} />
            <Mini label="物販" value={yen(summary.productTotal)} />
            <Mini label="割引" value={yen(summary.discountTotal)} />
          </dl>
          <div className="mt-3 border-t border-line pt-3">
            <p className="mb-1 text-xs font-semibold text-muted">支払方法別</p>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((p) => (
                <div key={p}>
                  <p className="text-muted">{PAYMENT_LABELS[p]}</p>
                  <p className="font-semibold tabular-nums">{yen(summary.byPayment[p])}</p>
                </div>
              ))}
            </div>
          </div>
          {(summary.cancelled > 0 || summary.noShow > 0) && (
            <p className="mt-3 text-xs text-muted">
              キャンセル {summary.cancelled}件（うち無断 {summary.noShow}件）
            </p>
          )}
          <div className="mt-4 flex items-center gap-2">
            {closed ? (
              <p className="flex-1 text-xs text-[var(--st-done)]">
                ✓ 締め済み
                {changedSinceClose && <span className="ml-1 text-danger">（締め後に変更があります）</span>}
              </p>
            ) : (
              <p className="flex-1 text-xs text-muted">未締め（翌朝に自動で締まります）</p>
            )}
            {date <= today && (
              <form action={closeDayAction.bind(null, date)}>
                <button className="btn-secondary min-h-9 px-3">{closed ? "締め直す" : "日報を締める"}</button>
              </form>
            )}
          </div>
        </div>

        <div>
          <h2 className="section-title">会計一覧</h2>
          {paid.length === 0 ? (
            <Empty>この日の会計はありません</Empty>
          ) : (
            <ul className="divide-y divide-line rounded-2xl border border-line bg-surface text-sm">
              {paid.map((r) => (
                <li key={r.id}>
                  <Link href={`/reservations/${r.id}`} className="flex items-center gap-2 px-4 py-2.5">
                    <span className="flex-1 truncate">
                      {r.customer.name} 様 <span className="text-xs text-muted">{menuLabel(r.menus)}</span>
                    </span>
                    <span className="text-xs text-muted">{PAYMENT_LABELS[r.sale!.paymentMethod]}</span>
                    <span className="w-20 text-right font-semibold tabular-nums">{yen(r.sale!.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <Link href={`/reports/monthly?month=${monthOf(date)}`} className="btn-secondary w-full">
        月次集計・CSV 出力 →
      </Link>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
