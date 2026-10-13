import { diffDays, isBirthdayMonthOf } from "./time";

export type CustomerFilter = {
  /** 最終来店: 30日以内 / 60日以上前(来店なし含まず) / 来店なし */
  last?: "recent" | "lapsed" | "none";
  /** 次回予約の有無 */
  next?: "yes" | "no";
  /** 今月が誕生月 */
  birthday?: boolean;
  /** LINE 連携あり(公式 LINE で送れる) */
  line?: boolean;
};

export type FilterableCustomer = {
  lastVisitDate: string | null;
  nextDate: string | null;
  birthday: string | null;
  lineUserId?: string | null;
};

export function filterCustomers<T extends FilterableCustomer>(rows: T[], f: CustomerFilter, today: string): T[] {
  return rows.filter((r) => {
    if (f.last === "recent" && !(r.lastVisitDate && diffDays(r.lastVisitDate, today) <= 30)) return false;
    if (f.last === "lapsed" && !(r.lastVisitDate && diffDays(r.lastVisitDate, today) >= 60)) return false;
    if (f.last === "none" && r.lastVisitDate) return false;
    if (f.next === "yes" && !r.nextDate) return false;
    if (f.next === "no" && r.nextDate) return false;
    if (f.birthday && !isBirthdayMonthOf(r.birthday, today)) return false;
    if (f.line && !r.lineUserId) return false;
    return true;
  });
}

export function parseCustomerFilter(sp: Record<string, string | string[] | undefined>): CustomerFilter {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const last = one("last");
  const next = one("next");
  return {
    last: last === "recent" || last === "lapsed" || last === "none" ? last : undefined,
    next: next === "yes" || next === "no" ? next : undefined,
    birthday: one("birthday") === "1",
    line: one("line") === "1",
  };
}
