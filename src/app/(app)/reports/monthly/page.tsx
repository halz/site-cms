import type { Metadata } from "next";
import Link from "next/link";
import { CalendarIcon, ChevronLeft, ChevronRight, TableIcon, UsersIcon, YenIcon } from "@/components/icons";
import { Empty, Toolbar } from "@/components/page-header";
import { Section, SegmentBar, Stat } from "@/components/ui";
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

  const label = `${month.slice(0, 4)}年${Number(month.slice(5))}月`;

  return (
    <div className="space-y-6">
      <Toolbar
        action={
          <a href={`/api/export/sales?month=${month}`} className="btn-secondary">
            <TableIcon className="size-3" />
            CSV をダウンロード
          </a>
        }
      >
        <div className="flex h-9 items-center overflow-hidden rounded-full bg-secondary shadow-raised sm:h-[30px]">
          <Link href={`/reports/monthly?month=${shiftMonth(month, -1)}`} className="flex h-full items-center px-2 text-subtle hover:text-icon" aria-label="前月">
            <ChevronLeft />
          </Link>
          <span className="h-full w-px bg-border" />
          <span className="min-w-[96px] px-2 text-center text-[13px] leading-none font-medium tabular-nums sm:text-[12px]">{label}</span>
          <span className="h-full w-px bg-border" />
          <Link href={`/reports/monthly?month=${shiftMonth(month, 1)}`} className="flex h-full items-center px-2 text-subtle hover:text-icon" aria-label="翌月">
            <ChevronRight />
          </Link>
        </div>
      </Toolbar>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="月間売上" icon={<YenIcon className="size-3" />} value={yen(monthly.summary.total)} accent />
        <Stat label="客数" icon={<UsersIcon className="size-3" />} value={`${monthly.summary.salesCount}人`} />
        <Stat label="客単価" value={yen(monthly.summary.averagePerCustomer)} />
        <Stat label="1日平均" icon={<CalendarIcon className="size-3" />} value={yen(monthly.summary.averagePerDay)} />
      </div>

      <Section title="日別の売上">
        {monthly.days.length === 0 ? (
          <Empty>この月の売上はまだありません</Empty>
        ) : (
          <ul className="list">
            {monthly.days.map((d) => (
              <li key={d.date}>
                <Link href={`/reports?date=${d.date}`} className="flex h-11 items-center gap-3 px-4 text-[13px] transition-colors hover:bg-hover">
                  <span className="w-20 shrink-0 tabular-nums">{formatDateJa(d.date)}</span>
                  <SegmentBar value={d.total / maxDay} segments={40} className="flex-1" />
                  <span className="w-10 shrink-0 text-right text-subtle tabular-nums">{d.salesCount}人</span>
                  <span className="w-20 shrink-0 text-right font-medium tabular-nums">{yen(d.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
