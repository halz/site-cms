import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Empty } from "@/components/page-header";
import { getMonthlySummary } from "@/lib/data/reports";
import { yen } from "@/lib/domain/report";
import { formatDateJa, jstDate, monthOf } from "@/lib/domain/time";

export const metadata: Metadata = { title: "月次" };

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export default async function MonthlyPage({ searchParams }: PageProps<"/reports/monthly">) {
  const sp = await searchParams;
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : monthOf(jstDate());
  const monthly = await getMonthlySummary(month);
  const maxDay = Math.max(1, ...monthly.days.map((d) => d.total));

  return (
    <div className="space-y-4">
            <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">月次</h1>
          <div className="flex items-center gap-1">
            <Link href={`/reports/monthly?month=${shiftMonth(month, -1)}`} className="rounded-lg p-2 text-muted" aria-label="前月">
              <ChevronLeft />
            </Link>
            <span className="font-bold tabular-nums">{month.replace("-", "年")}月</span>
            <Link href={`/reports/monthly?month=${shiftMonth(month, 1)}`} className="rounded-lg p-2 text-muted" aria-label="翌月">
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
                  <Link href={`/reports?date=${d.date}`} className="flex items-center gap-2 text-xs">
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
      {monthly.days.length === 0 && <Empty>この月の売上はまだありません</Empty>}
      <Link href="/reports" className="btn-ghost w-full">
        ← 日報へ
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
