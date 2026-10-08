import "server-only";
import { availableStarts, type MenuStep } from "@/lib/domain/booking";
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
  const out: { date: string; starts: number[] }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    out.push({
      date,
      starts: availableStarts({
        date,
        steps,
        existing: visits.get(date) ?? [],
        blocks: blocks.filter((x) => x.date === date),
        rules,
        today,
        nowMin,
      }),
    });
  }
  return { days: out, rules, today };
}
