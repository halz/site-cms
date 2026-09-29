import type { Metadata } from "next";
import Link from "next/link";
import { DateNav, dateHref } from "@/components/date-nav";
import { PlusIcon } from "@/components/icons";
import { Empty } from "@/components/page-header";
import { DayTimeline } from "@/components/timeline/day-timeline";
import {
  findFirstVisitCustomerIds,
  getReservationsForDate,
  getReservationsInRange,
  menuLabel,
  toTimelineItems,
} from "@/lib/data/reservations";
import { addDays, isValidDate, jstDate, minToHm, weekday, weekdayJa } from "@/lib/domain/time";
import { CHANNEL_LABELS, STATUS_LABELS, statusStyle } from "@/lib/labels";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "予約" };

export default async function ReservationsPage({ searchParams }: PageProps<"/reservations">) {
  const sp = await searchParams;
  const today = jstDate();
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : today;

  // 選択日を含む週(月曜始まり)
  const weekStart = addDays(date, -((weekday(date) + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const [s, list, weekRes] = await Promise.all([
    getSettings(),
    getReservationsForDate(date),
    getReservationsInRange(weekStart, addDays(weekStart, 6)),
  ]);
  const firstVisit = await findFirstVisitCustomerIds([...new Set(list.map((r) => r.customerId))], date);
  const countByDate = new Map<string, number>();
  for (const r of weekRes) if (r.status !== "no_show") countByDate.set(r.date, (countByDate.get(r.date) ?? 0) + 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <DateNav date={date} today={today} basePath="/reservations" />
        <Link href={`/reservations/new?date=${date}`} className="btn-primary min-h-9 px-3">
          <PlusIcon className="size-4" />
          予約
        </Link>
      </div>

      {/* 週ストリップ */}
      <div className="grid grid-cols-7 gap-1">
        {weekDays.map((d) => {
          const closed = s.closedWeekdays.includes(weekday(d));
          const n = countByDate.get(d) ?? 0;
          const selected = d === date;
          return (
            <Link
              key={d}
              href={dateHref("/reservations", d, today)}
              className={`rounded-xl py-1.5 text-center ${selected ? "bg-accent text-accent-ink" : "bg-surface"} ${closed && !selected ? "opacity-50" : ""}`}
            >
              <div className="text-[10px]">{weekdayJa(d)}</div>
              <div className={`text-sm font-bold tabular-nums ${d === today && !selected ? "text-accent" : ""}`}>
                {Number(d.slice(8))}
              </div>
              <div className="h-3 text-[10px] tabular-nums">{closed ? "休" : n ? `${n}件` : ""}</div>
            </Link>
          );
        })}
      </div>

      <section className="card">
        <DayTimeline
          date={date}
          items={toTimelineItems(list, firstVisit)}
          openMin={s.openMin}
          closeMin={s.closeMin}
          slotStepMin={s.slotStepMin}
          prevHref={dateHref("/reservations", addDays(date, -1), today)}
          nextHref={dateHref("/reservations", addDays(date, 1), today)}
          closedDay={s.closedWeekdays.includes(weekday(date))}
          maxParallel={s.maxParallel}
        />
      </section>

      <section>
        <h2 className="section-title">予約一覧</h2>
        {list.length === 0 ? (
          <Empty>この日の予約はありません</Empty>
        ) : (
          <ul className="space-y-2">
            {list.map((r) => (
              <li key={r.id}>
                <Link href={`/reservations/${r.id}`} className="card flex items-center gap-3 p-3">
                  <div className="w-12 text-sm font-bold tabular-nums">{minToHm(r.startMin)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.customer.name} 様</p>
                    <p className="truncate text-xs text-muted">
                      {menuLabel(r.menus)}・{CHANNEL_LABELS[r.channel]}
                    </p>
                  </div>
                  <span className="chip border" style={statusStyle(r.status)}>
                    {STATUS_LABELS[r.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
