import Link from "next/link";
import { DateNav, dateHref } from "@/components/date-nav";
import { PlusIcon } from "@/components/icons";
import { DayTimeline } from "@/components/timeline/day-timeline";
import { getLastVisit } from "@/lib/data/customers";
import { countPendingByKind, generateMessageTasks, MESSAGE_KIND_LABELS } from "@/lib/data/messages";
import { getPromoRules } from "@/lib/data/promotions";
import { getUnclosedDays } from "@/lib/data/reports";
import {
  findFirstVisitCustomerIds,
  getReservationsForDate,
  menuLabel,
  toTimelineItems,
} from "@/lib/data/reservations";
import { applyPromotions } from "@/lib/domain/promotions";
import { yen } from "@/lib/domain/report";
import { addDays, formatDateJa, isValidDate, jstDate, jstMinutes, minToHm, weekday } from "@/lib/domain/time";
import { STATUS_LABELS, statusStyle } from "@/lib/labels";
import { getSettings } from "@/lib/settings";

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const today = jstDate();
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : today;
  const isToday = date === today;

  // 画面を開いたタイミングでも送信キューを最新化(cron が未設定でも動くように)
  await generateMessageTasks(today);

  const [s, list, pending, unclosed, rules] = await Promise.all([
    getSettings(),
    getReservationsForDate(date),
    countPendingByKind(today),
    getUnclosedDays(today),
    getPromoRules(),
  ]);
  const firstVisit = await findFirstVisitCustomerIds([...new Set(list.map((r) => r.customerId))], date);
  const items = toTimelineItems(list, firstVisit);

  const active = list.filter((r) => r.status !== "cancelled" && r.status !== "no_show");
  const done = active.filter((r) => r.status === "done");
  const salesTotal = done.reduce((a, r) => a + (r.sale?.total ?? 0), 0);
  // 見込み: 未会計の予約のメニュー料金(セット割を反映)
  const expected = active
    .filter((r) => r.status !== "done")
    .reduce((a, r) => {
      const lines = r.menus.map((m, key) => ({ key, menuId: m.menuId, amount: m.price }));
      const saving = applyPromotions(lines, rules, date).reduce((b, p) => b + p.saving, 0);
      return a + lines.reduce((b, l) => b + l.amount, 0) - saving;
    }, 0);

  const nowMin = jstMinutes();
  const next = active.find(
    (r) => (r.status === "booked" || r.status === "in_service") && (!isToday || r.endMin > nowMin),
  );
  const nextLast = next ? await getLastVisit(next.customerId, date) : null;

  const todos = [
    ...(Object.keys(MESSAGE_KIND_LABELS) as (keyof typeof MESSAGE_KIND_LABELS)[])
      .filter((kind) => pending[kind])
      .map((kind) => [kind, pending[kind]!] as const)
      .map(([kind, n]) => ({
      href: `/messages#${kind}`,
      label: `${MESSAGE_KIND_LABELS[kind]}を送る`,
      count: n,
    })),
    ...(unclosed.length
      ? [{ href: `/reports?date=${unclosed[0]}`, label: `日報の締め（${formatDateJa(unclosed[0])}〜）`, count: unclosed.length }]
      : []),
  ];

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6 lg:space-y-0">
      {/* 本日のタイムライン */}
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <DateNav date={date} today={today} basePath="/" />
          <Link href={`/reservations/new?date=${date}`} className="btn-primary min-h-9 px-3">
            <PlusIcon className="size-4" />
            予約
          </Link>
        </div>
        <DayTimeline
          date={date}
          items={items}
          openMin={s.openMin}
          closeMin={s.closeMin}
          slotStepMin={s.slotStepMin}
          prevHref={dateHref("/", addDays(date, -1), today)}
          nextHref={dateHref("/", addDays(date, 1), today)}
          closedDay={s.closedWeekdays.includes(weekday(date))}
          maxParallel={s.maxParallel}
        />
      </section>

      <div className="space-y-5 lg:sticky lg:top-6">
        {/* KPI */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
          <Kpi label="予約" value={`${active.length}件`} />
          <Kpi label="会計済 / 残り" value={`${done.length} / ${active.length - done.length}`} />
          <Kpi label={isToday ? "本日の売上" : "売上"} value={yen(salesTotal)} strong />
          <Kpi label="見込み（未会計）" value={yen(expected)} />
        </section>

        {/* 次のお客様 */}
        {next && (
          <section className="card">
            <h2 className="section-title">次のお客様</h2>
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <p className="text-xs tabular-nums text-muted">
                  {minToHm(next.startMin)}–{minToHm(next.endMin)}
                  <span className="chip ml-2 border" style={statusStyle(next.status)}>
                    {STATUS_LABELS[next.status]}
                  </span>
                </p>
                <Link href={`/customers/${next.customerId}`} className="text-lg font-bold">
                  {next.customer.name} 様
                </Link>
                <p className="text-sm">{menuLabel(next.menus)}</p>
                {next.customer.notes && <p className="mt-1 text-xs text-muted">📝 {next.customer.notes}</p>}
              </div>
              <Link href={`/reservations/${next.id}`} className="btn-secondary min-h-9 px-3">
                開く
              </Link>
            </div>
            <div className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
              {nextLast ? (
                <>
                  <p className="mb-1 text-xs font-semibold text-muted">
                    前回 {formatDateJa(nextLast.date)}：{menuLabel(nextLast.menus)}
                  </p>
                  {nextLast.karte?.treatment && <p>施術：{nextLast.karte.treatment}</p>}
                  {nextLast.karte?.recipe && <p>薬剤：{nextLast.karte.recipe}</p>}
                  {nextLast.karte?.memo && <p>メモ：{nextLast.karte.memo}</p>}
                  {!nextLast.karte && <p className="text-muted">カルテの記録はありません</p>}
                </>
              ) : (
                <p className="font-semibold text-accent">初めてのご来店です</p>
              )}
            </div>
          </section>
        )}

        {/* やること */}
        {isToday && (
          <section className="card">
            <h2 className="section-title">やること</h2>
            {todos.length ? (
              <ul className="divide-y divide-line">
                {todos.map((t) => (
                  <li key={t.href}>
                    <Link href={t.href} className="flex items-center py-2.5">
                      <span className="flex-1 text-sm">{t.label}</span>
                      <span className="chip bg-accent-soft text-accent">{t.count}件</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">対応が必要なことはありません 🎉</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function Kpi({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="card p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${strong ? "text-accent" : ""}`}>{value}</p>
    </div>
  );
}
