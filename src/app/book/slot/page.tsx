import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { availabilityForRange } from "@/lib/data/availability";
import { menusFromParam } from "@/lib/data/book-public";
import { yen } from "@/lib/domain/report";
import { addDays, diffDays, formatDateJa, isValidDate, jstDate, minToHm, monthOf, monthRange, shiftMonth, weekday, weekdayJa } from "@/lib/domain/time";
import { needsPhoneConfirm } from "@/lib/domain/booking";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { getMember } from "@/lib/member";
import { CalendarGridIcon, WeekStripIcon } from "@/components/icons";
import { DayCell, type DayInfo, Legend } from "./day-cell";

export const metadata: Metadata = { title: "日時を選ぶ" };

const WEEK = 7;
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

export default async function SlotPage({ searchParams }: PageProps<"/book/slot">) {
  const sp = await searchParams;
  // ログイン中なら、加入しているサブスクメニューも通す(0 円)
  const member = await getMember();
  const [b, menus, shop] = await Promise.all([getBookingSettings(), menusFromParam(sp.m, member?.id), getSettings()]);
  if (!b.enabled || !menus.length) redirect("/book");
  const m = menus.map((x) => x.id).join(",");
  const view = sp.view === "week" ? "week" : "month";
  const today = jstDate();
  const last = addDays(today, b.horizonDays);
  const wanted = typeof sp.from === "string" && isValidDate(sp.from) ? sp.from : today;

  // 月表示: その月の全日 / 週表示: from から 7 日
  let from: string;
  let count: number;
  let month = "";
  if (view === "month") {
    month = monthOf(wanted);
    if (month < monthOf(today)) month = monthOf(today);
    if (month > monthOf(last)) month = monthOf(last);
    const r = monthRange(month);
    from = r.from;
    count = diffDays(r.from, r.to) + 1;
  } else {
    from = wanted > today ? wanted : today;
    count = WEEK;
  }
  const { days } = await availabilityForRange(menus, from, count);

  const picked = typeof sp.d === "string" ? days.find((d) => d.date === sp.d && d.status === "open") : undefined;
  const selected = picked ?? days.find((d) => d.status === "open" && !needsPhoneConfirm(d.date, today, b.sameDayByPhone)) ?? days.find((d) => d.status === "open");
  const total = menus.reduce((a, x) => a + x.price, 0);
  const minutes = menus.reduce((a, x) => a + x.durationMin, 0);
  const href = (p: Record<string, string>) => `/book/slot?${new URLSearchParams({ m, view, ...p })}`;

  // 前後へのナビ
  let prevHref: string | null = null;
  let nextHref: string | null = null;
  let prevLabel = "";
  let nextLabel = "";
  if (view === "month") {
    if (month > monthOf(today)) prevHref = href({ from: `${shiftMonth(month, -1)}-01` });
    if (shiftMonth(month, 1) <= monthOf(last)) nextHref = href({ from: `${shiftMonth(month, 1)}-01` });
    prevLabel = "← 前の月";
    nextLabel = "次の月 →";
  } else {
    if (from > today) prevHref = href({ from: addDays(from, -WEEK) < today ? today : addDays(from, -WEEK) });
    if (diffDays(today, addDays(from, WEEK)) <= b.horizonDays) nextHref = href({ from: addDays(from, WEEK) });
    prevLabel = "← 前の週";
    nextLabel = "次の週 →";
  }

  // 時刻を午前・午後に分けて見やすく
  const starts = selected?.starts ?? [];
  const groups = [
    { label: "午前", list: starts.filter((t) => t < 720) },
    { label: "午後", list: starts.filter((t) => t >= 720 && t < 1020) },
    { label: "夕方以降", list: starts.filter((t) => t >= 1020) },
  ].filter((g) => g.list.length);

  const cell = (d: DayInfo, dim?: boolean) => (
    <DayCell
      key={d.date}
      d={d}
      href={href({ from, d: d.date })}
      selected={d.date === selected?.date}
      today={d.date === today}
      dim={dim}
      tall={view === "month"}
      phone={needsPhoneConfirm(d.date, today, b.sameDayByPhone)}
    />
  );
  // 当日は Web で受け付けず、空いている時間を見せたうえで電話で確認してもらう
  const phoneDay = selected ? needsPhoneConfirm(selected.date, today, b.sameDayByPhone) : false;
  const tel = shop.shopPhone.replace(/[^\d+]/g, "");

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow mb-2">STEP 2 / 3</p>
        <h1 className="text-[20px] font-semibold tracking-tight">日時を選ぶ</h1>
        <div className="mt-2 flex items-center gap-2 text-[13px] text-soft">
          <span className="min-w-0 flex-1 truncate">{menus.map((x) => x.name).join("・")}</span>
          <span className="shrink-0 tabular-nums">
            {yen(total)} ・ 約{minutes}分
          </span>
          <Link href={`/book?m=${m}`} className="shrink-0 text-accent underline">
            変更
          </Link>
        </div>
      </div>

      <div>
        {/* 表示の切り替え: 2 分割のセグメント。選択中は塗りつぶしでダークモードでも分かるように */}
        <nav aria-label="表示の切り替え" className="mb-3 grid grid-cols-2 rounded-xl border border-border bg-secondary p-1 text-[14px]">
          <Link
            href={href({ view: "month", ...(selected ? { d: selected.date } : {}) })}
            aria-current={view === "month" ? "true" : undefined}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg transition-colors ${
              view === "month" ? "bg-primary font-medium text-primary-foreground shadow-raised" : "text-soft hover:bg-hover"
            }`}
          >
            <CalendarGridIcon className="size-4" />
            月カレンダー
          </Link>
          <Link
            href={href({ view: "week", ...(selected ? { from: selected.date, d: selected.date } : {}) })}
            aria-current={view === "week" ? "true" : undefined}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg transition-colors ${
              view === "week" ? "bg-primary font-medium text-primary-foreground shadow-raised" : "text-soft hover:bg-hover"
            }`}
          >
            <WeekStripIcon className="size-4" />
            週ごと
          </Link>
        </nav>

        <div className="mb-2 flex items-center justify-between gap-2 text-[13px]">
          {prevHref ? (
            <Link href={prevHref} className="btn-ghost">
              {prevLabel}
            </Link>
          ) : (
            <span className="btn-ghost invisible">{prevLabel}</span>
          )}
          <span className="text-[15px] font-medium tabular-nums">
            {view === "month" ? `${month.replace("-", "年")}月` : `${formatDateJa(from)} 〜 ${formatDateJa(addDays(from, WEEK - 1))}`}
          </span>
          {nextHref ? (
            <Link href={nextHref} className="btn-ghost">
              {nextLabel}
            </Link>
          ) : (
            <span className="btn-ghost invisible">{nextLabel}</span>
          )}
        </div>

        {view === "month" ? (
          <MonthGrid days={days} today={today} cell={cell} />
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => (
              <div key={d.date} className="flex flex-col gap-1">
                <span className={`text-center text-[11px] ${weekdayJa(d.date) === "日" ? "text-danger" : weekdayJa(d.date) === "土" ? "text-accent" : "text-subtle"}`}>
                  {weekdayJa(d.date)}
                </span>
                {cell(d)}
              </div>
            ))}
          </div>
        )}
        <Legend />
      </div>

      {selected ? (
        <section className="space-y-3">
          <h2 className="text-[15px] font-medium">
            {formatDateJa(selected.date)} の空き時間{phoneDay ? "（本日はお電話でご予約ください）" : ""}
          </h2>
          {phoneDay && (
            <div className="rounded-xl border border-primary bg-accent-soft px-4 py-3 text-[14px] leading-relaxed">
              <p>
                当日のご予約は、空き状況をお電話で確認してから承ります。下の時間が目安の空きです。
                {!tel && "お電話でお問い合わせください。"}
              </p>
              {tel && (
                <a href={`tel:${tel}`} className="btn-primary mt-2 h-11 w-full text-[14px]">
                  電話をかけて予約する（{shop.shopPhone}）
                </a>
              )}
            </div>
          )}
          {groups.length ? (
            groups.map((g) => (
              <div key={g.label}>
                <p className="mb-1.5 text-[12px] text-subtle">{g.label}</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {g.list.map((t) =>
                    phoneDay ? (
                      <span
                        key={t}
                        aria-disabled
                        className="rounded-lg border border-dashed border-line-strong bg-card py-2.5 text-center text-[15px] font-medium text-soft tabular-nums"
                      >
                        {minToHm(t)}
                      </span>
                    ) : (
                      <Link
                        key={t}
                        href={`/book/form?${new URLSearchParams({ m, d: selected.date, t: String(t), view })}`}
                        className="rounded-lg border border-line-strong bg-card py-2.5 text-center text-[15px] font-medium tabular-nums transition-colors hover:border-primary hover:bg-accent-soft"
                      >
                        {minToHm(t)}
                      </Link>
                    ),
                  )}
                </div>
              </div>
            ))
          ) : (
            <p className="card text-center text-[14px] text-soft">この日は空きがありません。別の日を選んでください</p>
          )}
        </section>
      ) : (
        <p className="card text-center text-[14px] leading-relaxed text-soft">
          {view === "month" ? "この月" : "この週"}は空きがありません。{nextHref ? `「${nextLabel.replace(" →", "")}」をご覧ください。` : "お電話でお問い合わせください。"}
        </p>
      )}
    </div>
  );
}

/** 日曜始まりの月グリッド。前後の月のはみ出しは空マス */
function MonthGrid({ days, today, cell }: { days: DayInfo[]; today: string; cell: (d: DayInfo, dim?: boolean) => React.ReactNode }) {
  const lead = weekday(days[0].date);
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < lead; i++) cells.push(<div key={`lead-${i}`} />);
  for (const d of days) cells.push(cell(d, d.date < today));
  while (cells.length % 7) cells.push(<div key={`tail-${cells.length}`} />);
  return (
    <div className="grid grid-cols-7 gap-1">
      {WEEKDAYS.map((w) => (
        <span key={w} className={`text-center text-[11px] ${w === "日" ? "text-danger" : w === "土" ? "text-accent" : "text-subtle"}`}>
          {w}
        </span>
      ))}
      {cells}
    </div>
  );
}
