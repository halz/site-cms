import type { Metadata } from "next";
import Link from "next/link";
import { DateNav } from "@/components/date-nav";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Empty } from "@/components/page-header";
import type { PaymentMethod } from "@/db/schema";
import { computeDailySummary, getClosedReport, getMonthlySummary } from "@/lib/data/reports";
import { getReservationsForDate, menuLabel } from "@/lib/data/reservations";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { addDays, formatDateJa, isValidDate, jstDate, monthOf } from "@/lib/domain/time";
import { closeDayAction } from "./actions";

export const metadata: Metadata = { title: "売上" };

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const today = jstDate();
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : today;
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : monthOf(date);

  const [summary, closed, dayRes, monthly] = await Promise.all([
    computeDailySummary(date),
    getClosedReport(date),
    getReservationsForDate(date),
    getMonthlySummary(month),
  ]);
  const paid = dayRes.filter((r) => r.sale);
  const maxDay = Math.max(1, ...monthly.days.map((d) => d.total));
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

      {/* 月報 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">月次</h2>
          <div className="flex items-center gap-1">
            <Link href={`/reports?date=${date}&month=${shiftMonth(month, -1)}`} className="rounded-lg p-2 text-muted" aria-label="前月">
              <ChevronLeft />
            </Link>
            <span className="font-bold tabular-nums">{month.replace("-", "年")}月</span>
            <Link href={`/reports?date=${date}&month=${shiftMonth(month, 1)}`} className="rounded-lg p-2 text-muted" aria-label="翌月">
              <ChevronRight />
            </Link>
          </div>
        </div>
        <div className="card">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Mini label="月間売上" value={yen(monthly.summary.total)} />
            <Mini label="客数" value={`${monthly.summary.salesCount}人`} />
            <Mini label="客単価" value={yen(monthly.summary.averagePerCustomer)} />
            <Mini label="1日平均" value={yen(monthly.summary.averagePerDay)} />
          </dl>
          {monthly.days.length > 0 && (
            <ul className="mt-4 space-y-1">
              {monthly.days.map((d) => (
                <li key={d.date}>
                  <Link href={`/reports?date=${d.date}&month=${month}`} className="flex items-center gap-2 text-xs">
                    <span className="w-16 shrink-0 tabular-nums text-muted">{formatDateJa(d.date)}</span>
                    <span className="h-3 rounded-full bg-accent" style={{ width: `${(d.total / maxDay) * 60}%` }} />
                    <span className="ml-auto tabular-nums">{yen(d.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <a href={`/api/export/sales?month=${month}`} className="btn-secondary mt-4 w-full">
            CSV をダウンロード（会計ソフト・確定申告用）
          </a>
        </div>
      </section>
      <p className="text-center text-xs text-muted">
        <Link href={`/reports?date=${addDays(today, -1)}`}>昨日の日報</Link>
      </p>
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
