import Link from "next/link";
import { addDays, formatDateJa } from "@/lib/domain/time";
import { ChevronLeft, ChevronRight } from "./icons";

export function DateNav({ date, today, basePath }: { date: string; today: string; basePath: string }) {
  const href = (d: string) => (d === today ? basePath : `${basePath}?date=${d}`);
  return (
    <div className="flex items-center gap-1">
      <Link href={href(addDays(date, -1))} className="rounded-lg p-2 text-muted" aria-label="前日">
        <ChevronLeft />
      </Link>
      <span className="min-w-24 text-center font-bold tabular-nums">{formatDateJa(date)}</span>
      <Link href={href(addDays(date, 1))} className="rounded-lg p-2 text-muted" aria-label="翌日">
        <ChevronRight />
      </Link>
      {date !== today && (
        <Link href={basePath} className="chip ml-1 bg-accent-soft text-accent">
          今日
        </Link>
      )}
    </div>
  );
}

export function dateHref(basePath: string, date: string, today: string) {
  return date === today ? basePath : `${basePath}?date=${date}`;
}
