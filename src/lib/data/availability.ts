import "server-only";
import { availableStarts, dayStatus, type DayStatus, type MenuStep } from "@/lib/domain/booking";
import { addDays, jstDate, jstMinutes } from "@/lib/domain/time";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { bookingRules, getBlocksInRange, getScheduledVisitsByDate } from "./booking";

/** 期間内の各日について、Web 予約で選べる開始時刻 */
export async function availabilityForRange(steps: MenuStep[], from: string, days: number) {
  const to = addDays(from, days - 1);
  const [shop, b, visits, blocks] = await Promise.all([
    getSettings(),
    getBookingSettings(),
    getScheduledVisitsByDate(from, to),
    getBlocksInRange(from, to),
  ]);
  const rules = bookingRules(shop, b);
  const today = jstDate();
  const nowMin = jstMinutes();
  const out: { date: string; starts: number[]; status: DayStatus }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const dayBlocks = blocks.filter((x) => x.date === date);
    const starts = availableStarts({ date, steps, existing: visits.get(date) ?? [], blocks: dayBlocks, rules, today, nowMin });
    out.push({ date, starts, status: dayStatus({ date, today, rules, blocks: dayBlocks, starts }) });
  }
  return { days: out, rules, today };
}
