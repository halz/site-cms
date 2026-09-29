import { diffDays } from "./time";

export type VisitInfo = {
  customerId: number;
  lastVisitDate: string; // 最終来店日
  lastMenuNames: string[];
  cycleDays: number | null; // 最終来店メニューの再来店サイクル(複数あれば最短)
  hasFutureReservation: boolean;
  allowContact: boolean;
};

export type RevisitCandidate = VisitInfo & { daysSince: number; cycleDays: number };

/**
 * 再来店フォロー候補: 最終来店からメニューのサイクル日数が経過し、次回予約がない顧客。
 * あまりに昔の顧客(サイクルの3倍超)は対象外にして、しつこい連絡を防ぐ。
 */
export function findRevisitCandidates(
  visits: VisitInfo[],
  today: string,
  defaultCycleDays: number,
): RevisitCandidate[] {
  const out: RevisitCandidate[] = [];
  for (const v of visits) {
    if (!v.allowContact || v.hasFutureReservation) continue;
    const cycle = v.cycleDays ?? defaultCycleDays;
    const daysSince = diffDays(v.lastVisitDate, today);
    if (daysSince >= cycle && daysSince <= cycle * 3) {
      out.push({ ...v, daysSince, cycleDays: cycle });
    }
  }
  return out.sort((a, b) => b.daysSince - a.daysSince);
}

/** 誕生月の顧客(当月1日以降に案内を作る) */
export function isBirthdayMonth(birthday: string | null, today: string): boolean {
  if (!birthday) return false;
  return birthday.slice(5, 7) === today.slice(5, 7);
}
