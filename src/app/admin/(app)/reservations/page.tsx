import type { Metadata } from "next";
import Link from "next/link";
import { DateNav, dateHref } from "@/components/date-nav";
import { PlusIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { Section } from "@/components/ui";
import { TimelineView } from "@/components/timeline/timeline-view";
import {
  findFirstVisitCustomerIds,
  getReservationsForDate,
  getReservationsInRange,
  menuLabel,
  toTimelineItems,
} from "@/lib/data/reservations";
import { listRequested } from "@/lib/data/booking";
import { listPendingLineDrafts } from "@/lib/data/line-messages";
import { listStaff } from "@/lib/data/staff";
import { addDays, formatDateJa, isValidDate, jstDate, minToHm, weekday, weekdayJa } from "@/lib/domain/time";
import { CHANNEL_LABELS, STATUS_LABELS, statusStyle } from "@/lib/labels";
import { getBookingSettings, getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "予約" };

export default async function ReservationsPage({ searchParams }: PageProps<"/admin/reservations">) {
  const sp = await searchParams;
  const today = jstDate();
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : today;

  // 選択日を含む週(月曜始まり)
  const weekStart = addDays(date, -((weekday(date) + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const [s, list, weekRes, requests, lineDrafts, booking] = await Promise.all([
    getSettings(),
    getReservationsForDate(date),
    getReservationsInRange(weekStart, addDays(weekStart, 6)),
    listRequested(),
    listPendingLineDrafts(),
    getBookingSettings(),
  ]);
  const staffList = await listStaff();
  const firstVisit = await findFirstVisitCustomerIds([...new Set(list.map((r) => r.customerId))], date);
  const countByDate = new Map<string, number>();
  for (const r of weekRes) if (r.status !== "no_show") countByDate.set(r.date, (countByDate.get(r.date) ?? 0) + 1);

  return (
    <div>
      <Toolbar
        action={
          <Link href={`/admin/reservations/new?date=${date}`} className="btn-primary">
            <PlusIcon className="size-3" />
            予約を追加
          </Link>
        }
      >
        <DateNav date={date} today={today} basePath="/admin/reservations" />
      </Toolbar>

      {requests.length > 0 && (
        <section id="requests" className="mb-5 scroll-mt-20">
          <h2 className="section-title">承認待ち・日時提案中の Web 予約 {requests.length}件</h2>
          <ul className="list">
            {requests.map((r) => (
              <li key={r.id}>
                <Link href={`/admin/reservations/${r.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover">
                  <span className="w-24 shrink-0 text-[13px] font-medium tabular-nums">
                    {formatDateJa(r.date)} {minToHm(r.startMin)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] leading-tight">{r.customer.name} 様</span>
                    <span className="mt-1 block truncate text-[12px] leading-tight text-subtle">{menuLabel(r.menus)}</span>
                  </span>
                  <span className="chip border" style={statusStyle(r.status)}>
                    {STATUS_LABELS[r.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {booking.chatReply && lineDrafts.length > 0 && (
        <section id="line-drafts" className="mb-5 scroll-mt-20">
          <h2 className="section-title">LINE の返信待ち {lineDrafts.length}件</h2>
          <ul className="list">
            {lineDrafts.map((r) => (
              <li key={r.id}>
                <Link href={`/admin/reservations/${r.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover">
                  <span className="w-24 shrink-0 text-[13px] font-medium tabular-nums">
                    {formatDateJa(r.date)} {minToHm(r.startMin)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] leading-tight">{r.customer.name} 様</span>
                    <span className="mt-1 block truncate text-[12px] leading-tight text-subtle">{menuLabel(r.menus)}</span>
                  </span>
                  <span className="chip border text-warning">{{ requested: "受付", confirmed: "確定", declined: "お断り", proposed: "日時提案", task: "連絡", custom: "メッセージ", receipt: "レシート" }[r.draftKind]}を返信</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 週の下線タブ */}
      <nav className="mb-5 grid grid-cols-7 border-b border-border">
        {weekDays.map((d) => {
          const closed = s.closedWeekdays.includes(weekday(d));
          const n = countByDate.get(d) ?? 0;
          const selected = d === date;
          return (
            <Link
              key={d}
              href={dateHref("/admin/reservations", d, today)}
              aria-current={selected ? "date" : undefined}
              className={`-mb-px flex flex-col items-center gap-1.5 border-b py-2.5 transition-colors ${
                selected ? "border-foreground text-foreground" : "border-transparent text-subtle hover:text-soft"
              } ${closed && !selected ? "opacity-50" : ""}`}
            >
              <span className="text-[11px] leading-none">{weekdayJa(d)}</span>
              <span
                className={`text-[15px] leading-none tabular-nums ${selected ? "font-medium" : ""} ${d === today && !selected ? "text-accent" : ""}`}
              >
                {Number(d.slice(8))}
              </span>
              <span className="h-4 text-[11px] leading-4">
                {closed ? "休" : n ? <span className="count-badge min-w-5">{n}</span> : ""}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="card min-w-0">
          <TimelineView
            date={date}
            items={toTimelineItems(list, firstVisit)}
            openMin={s.openMin}
            closeMin={s.closeMin}
            slotStepMin={s.slotStepMin}
            prevHref={dateHref("/admin/reservations", addDays(date, -1), today)}
            nextHref={dateHref("/admin/reservations", addDays(date, 1), today)}
            closedDay={s.closedWeekdays.includes(weekday(date))}
            maxParallel={s.maxParallel}
            staff={staffList}
            categoryColors={s.categoryColors}
          />
        </section>

        <Section title={`予約一覧 ${list.length}件`}>
          {list.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[13px] text-subtle">この日の予約はありません</p>
          ) : (
            <ul className="list">
              {list.map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/reservations/${r.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover">
                    <span className="w-11 shrink-0 text-[14px] font-medium tabular-nums">{minToHm(r.startMin)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] leading-tight">{r.customer.name} 様</span>
                      <span className="mt-1 block truncate text-[12px] leading-tight text-subtle">
                        {menuLabel(r.menus)}・{CHANNEL_LABELS[r.channel]}
                      </span>
                    </span>
                    <span className="chip border" style={statusStyle(r.status)}>
                      {STATUS_LABELS[r.status]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
