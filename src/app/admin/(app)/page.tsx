import { redirect } from "next/navigation";
import { CMS_HOME, isCmsMode } from "@/lib/app-mode";
import Link from "next/link";
import { DateNav, dateHref } from "@/components/date-nav";
import { ArrowRightIcon, CalendarIcon, CheckIcon, ChevronRight, ClockIcon, PlusIcon, WalletIcon, YenIcon } from "@/components/icons";
import { Section, Stat } from "@/components/ui";
import { TimelineView } from "@/components/timeline/timeline-view";
import { getLastVisit } from "@/lib/data/customers";
import { countPendingByKind, generateMessageTasks, MESSAGE_KIND_LABELS } from "@/lib/data/messages";
import { listPendingLineDrafts } from "@/lib/data/line-messages";
import { listRequested } from "@/lib/data/booking";
import { getPromoRules } from "@/lib/data/promotions";
import { listStaff } from "@/lib/data/staff";
import { getUnclosedDays } from "@/lib/data/reports";
import {
  findFirstVisitCustomerIds,
  getReservationsForDate,
  menuLabel,
  toTimelineItems,
  visitLabel,
} from "@/lib/data/reservations";
import { applyPromotions } from "@/lib/domain/promotions";
import { yen } from "@/lib/domain/report";
import { addDays, formatDateJa, isValidDate, jstDate, jstMinutes, minToHm, weekday } from "@/lib/domain/time";
import { isInactiveStatus, STATUS_LABELS, statusStyle } from "@/lib/labels";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { AvatarImage } from "@/components/avatar-image";

export default async function DashboardPage({ searchParams }: PageProps<"/admin">) {
  // CMS モード(サイトの管理画面)にダッシュボードは無い。ふつうは入口(proxy)で LP 作成へ移るが、サーバーの中での移動に備えて
  if (isCmsMode()) redirect(CMS_HOME);
  const sp = await searchParams;
  const today = jstDate();
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : today;
  const isToday = date === today;

  // 画面を開いたタイミングでも送信キューを最新化(cron が未設定でも動くように)
  await generateMessageTasks(today);

  const [s, list, pending, unclosed, rules, lineDrafts, booking, requests] = await Promise.all([
    getSettings(),
    getReservationsForDate(date),
    countPendingByKind(today),
    getUnclosedDays(today),
    getPromoRules(),
    listPendingLineDrafts(),
    getBookingSettings(),
    listRequested(),
  ]);
  const staffList = await listStaff();
  const firstVisit = await findFirstVisitCustomerIds([...new Set(list.map((r) => r.customerId))], date);
  const items = toTimelineItems(list, firstVisit);

  const active = list.filter((r) => !isInactiveStatus(r.status));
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
    (r) => (r.status === "booked" || r.status === "checked_in" || r.status === "in_service") && (!isToday || r.endMin > nowMin),
  );
  const nextLast = next ? await getLastVisit(next.customerId, date) : null;

  const todos = [
    ...(booking.chatReply && lineDrafts.length ? [{ href: "/admin/reservations#line-drafts", label: "LINE で返信する（予約のお知らせ）", count: lineDrafts.length }] : []),
    ...(Object.keys(MESSAGE_KIND_LABELS) as (keyof typeof MESSAGE_KIND_LABELS)[])
      .filter((kind) => pending[kind])
      .map((kind) => [kind, pending[kind]!] as const)
      .map(([kind, n]) => ({
      href: `/admin/messages#${kind}`,
      label: `${MESSAGE_KIND_LABELS[kind]}を送る`,
      count: n,
    })),
    ...(unclosed.length
      ? [{ href: `/admin/reports?date=${unclosed[0]}`, label: `日報の締め（${formatDateJa(unclosed[0])}〜）`, count: unclosed.length }]
      : []),
  ];

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6 lg:space-y-0">
      {/* 本日のタイムライン */}
      <section className="card min-w-0">
        <div className="mb-3 flex items-center justify-between">
          <DateNav date={date} today={today} basePath="/admin" />
          <Link href={`/admin/reservations/new?date=${date}`} className="btn-primary">
            <PlusIcon className="size-3" />
            予約を追加
          </Link>
        </div>
        <TimelineView
          date={date}
          items={items}
          openMin={s.openMin}
          closeMin={s.closeMin}
          slotStepMin={s.slotStepMin}
          prevHref={dateHref("/admin", addDays(date, -1), today)}
          nextHref={dateHref("/admin", addDays(date, 1), today)}
          closedDay={s.closedWeekdays.includes(weekday(date))}
          maxParallel={s.maxParallel}
          staff={staffList}
          categoryColors={s.categoryColors}
        />
      </section>

      <div className="space-y-6 lg:sticky lg:top-0">
        {/* KPI */}
        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
          <Stat label="予約" icon={<CalendarIcon className="size-3" />} value={`${active.length}件`} />
          <Stat label="会計済 / 残り" icon={<CheckIcon className="size-3" />} value={`${done.length} / ${active.length - done.length}`} />
          <Stat label={isToday ? "本日の売上" : "売上"} icon={<YenIcon className="size-3" />} value={yen(salesTotal)} accent />
          <Stat label="見込み（未会計）" icon={<WalletIcon className="size-3" />} value={yen(expected)} />
        </section>

        {/* 承認待ちの予約リクエスト(Web 予約)。承認するまで枠は仮押さえ */}
        {requests.length > 0 && (
          <Section
            title={`予約リクエスト ${requests.length}件`}
            action={
              <Link href="/admin/reservations#requests" className="btn-ghost h-7 px-2.5 sm:h-6">
                一覧
                <ArrowRightIcon className="size-3" />
              </Link>
            }
          >
            <ul className="list">
              {requests.slice(0, 5).map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/reservations/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-hover">
                    <span className="w-[88px] shrink-0 text-[13px] font-medium tabular-nums">
                      {formatDateJa(r.date)} {minToHm(r.startMin)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] leading-tight">{r.customer.name} 様</span>
                      <span className="mt-0.5 block truncate text-[12px] leading-tight text-subtle">{menuLabel(r.menus)}</span>
                    </span>
                    <span className="chip border" style={statusStyle(r.status)}>
                      {STATUS_LABELS[r.status]}
                    </span>
                  </Link>
                </li>
              ))}
              {requests.length > 5 && (
                <li className="px-4 py-2 text-center text-[12px] text-subtle">ほか {requests.length - 5} 件は一覧で</li>
              )}
            </ul>
          </Section>
        )}

        {/* 次のお客様 */}
        {next && (
          <Section
            title="次のお客様"
            action={
              <Link href={`/admin/reservations/${next.id}`} className="btn-ghost h-7 px-2.5 sm:h-6">
                開く
                <ArrowRightIcon className="size-3" />
              </Link>
            }
          >
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center gap-3 p-4">
                <AvatarImage name={next.customer.name} src={next.customer.linePictureUrl} className="size-10 rounded-[10px] text-[15px]" />
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/customers/${next.customerId}`} className="block truncate text-[15px] leading-tight font-medium hover:underline">
                    {next.customer.name} 様
                  </Link>
                  <p className="mt-1 flex items-center gap-1.5 text-[12px] text-subtle tabular-nums">
                    <ClockIcon className="size-3" />
                    {minToHm(next.startMin)}–{minToHm(next.endMin)}
                    <span className="h-2 w-px bg-line-strong" />
                    <span className="truncate">{menuLabel(next.menus)}</span>
                  </p>
                </div>
                <span className="chip border" style={statusStyle(next.status)}>
                  {STATUS_LABELS[next.status]}
                </span>
              </div>
              {next.customer.notes && (
                <p className="border-t border-border px-4 py-2.5 text-[13px] text-soft">{next.customer.notes}</p>
              )}
              <div className="border-t border-border bg-hover px-4 py-3 text-[13px] leading-relaxed">
                {nextLast ? (
                  <>
                    <p className="mb-1 text-[12px] text-subtle">
                      前回 {formatDateJa(nextLast.date)} ・ {visitLabel(nextLast)}
                    </p>
                    {nextLast.karte?.treatment && <p>施術：{nextLast.karte.treatment}</p>}
                    {nextLast.karte?.recipe && <p>薬剤：{nextLast.karte.recipe}</p>}
                    {nextLast.karte?.memo && <p className="text-soft">メモ：{nextLast.karte.memo}</p>}
                    {!nextLast.karte && <p className="text-subtle">カルテの記録はありません</p>}
                  </>
                ) : (
                  <p className="text-accent">初めてのご来店です</p>
                )}
              </div>
            </div>
          </Section>
        )}

        {/* やること */}
        {isToday && (
          <Section title="やること">
            {todos.length ? (
              <ul className="list">
                {todos.map((t) => (
                  <li key={t.href}>
                    <Link href={t.href} className="flex h-11 items-center gap-2 px-4 transition-colors hover:bg-hover">
                      <span className="flex-1 truncate text-[14px]">{t.label}</span>
                      <span className="count-badge">{t.count}</span>
                      <ChevronRight className="size-3 text-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-[13px] text-subtle">
                対応が必要なことはありません
              </p>
            )}
          </Section>
        )}
      </div>
    </div>
  );
}
