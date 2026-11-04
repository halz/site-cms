// 店舗は日本国内のため、日付・時刻はすべて Asia/Tokyo 基準で扱う
export const TZ = "Asia/Tokyo";

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hmFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** JST の日付 (YYYY-MM-DD) */
export function jstDate(now: Date = new Date()): string {
  return dateFmt.format(now);
}

/** JST の 0時からの経過分 */
export function jstMinutes(now: Date = new Date()): number {
  const [h, m] = hmFmt.format(now).split(":").map(Number);
  return h * 60 + m;
}

export function isValidDate(s: string | undefined | null): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** 誕生日(YYYY-MM-DD)から、today(YYYY-MM-DD)時点の満年齢。誕生日がまだ来ていなければ 1 引く。不正・未来の日付は null */
export function ageOn(birthday: string | null | undefined, today: string): number | null {
  if (!isValidDate(birthday) || !isValidDate(today) || birthday > today) return null;
  const [by, bm, bd] = birthday.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** 0=日 ... 6=土 */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"];

export function weekdayJa(date: string): string {
  return WEEKDAYS_JA[weekday(date)];
}

/** 2026-10-03 → 10/3(土) */
export function formatDateJa(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m}/${d}(${weekdayJa(date)})`;
}

export function minToHm(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hmToMin(hm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** 誕生日(YYYY-MM-DD)の月が today と同じか */
export function isBirthdayMonthOf(birthday: string | null, today: string): boolean {
  return !!birthday && birthday.slice(5, 7) === today.slice(5, 7);
}

/** YYYY-MM を delta か月ずらす */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
