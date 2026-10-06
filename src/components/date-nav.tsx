import Link from "next/link";
import { addDays, formatDateJa, shiftMonth } from "@/lib/domain/time";
import { ChevronLeft, ChevronRight } from "./icons";

/** 日付切替のセグメント: [<][10/3(土)][>] + 今日 */
export function DateNav({ date, today, basePath }: { date: string; today: string; basePath: string }) {
  const href = (d: string) => (d === today ? basePath : `${basePath}?date=${d}`);
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex h-9 items-center overflow-hidden rounded-full bg-secondary shadow-raised sm:h-[30px]">
        <Link href={href(addDays(date, -1))} className="flex h-full items-center px-2 text-subtle hover:text-icon" aria-label="前日">
          <ChevronLeft />
        </Link>
        <span className="h-full w-px bg-border" />
        <span className="min-w-[84px] px-2 text-center text-[13px] leading-none font-medium tabular-nums sm:text-[12px]">
          {formatDateJa(date)}
        </span>
        <span className="h-full w-px bg-border" />
        <Link href={href(addDays(date, 1))} className="flex h-full items-center px-2 text-subtle hover:text-icon" aria-label="翌日">
          <ChevronRight />
        </Link>
      </div>
      {date !== today && (
        <Link href={basePath} className="btn-ghost px-2.5">
          今日
        </Link>
      )}
    </div>
  );
}

export function dateHref(basePath: string, date: string, today: string) {
  return date === today ? basePath : `${basePath}?date=${date}`;
}

/** 月切替のセグメント: [<][2026年10月][>] */
export function MonthNav({ month, current, basePath }: { month: string; current: string; basePath: string }) {
  const href = (m: string) => (m === current ? basePath : `${basePath}?month=${m}`);
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex h-9 items-center overflow-hidden rounded-full bg-secondary shadow-raised sm:h-[30px]">
        <Link href={href(shiftMonth(month, -1))} className="flex h-full items-center px-2 text-subtle hover:text-icon" aria-label="前月">
          <ChevronLeft />
        </Link>
        <span className="h-full w-px bg-border" />
        <span className="min-w-[96px] px-2 text-center text-[13px] leading-none font-medium tabular-nums sm:text-[12px]">
          {month.slice(0, 4)}年{Number(month.slice(5))}月
        </span>
        <span className="h-full w-px bg-border" />
        <Link href={href(shiftMonth(month, 1))} className="flex h-full items-center px-2 text-subtle hover:text-icon" aria-label="翌月">
          <ChevronRight />
        </Link>
      </div>
      {month !== current && (
        <Link href={basePath} className="btn-ghost px-2.5">
          今月
        </Link>
      )}
    </div>
  );
}
