import { overlaps, peakConcurrency, type Slot } from "./schedule";
import { type ServiceStep, stepsOf, stepSpans } from "./steps";
import { diffDays, weekday } from "./time";

// Web 予約の空き判定。
// - 施術者は 1 人なので「手が埋まっている時間」は重ねられない。ただし放置時間(カラーの放置など)は手が空くので、別の予約の手作業を入れられる
// - 席(同時に店内にいられる人数)は maxParallel まで
// - 予約不可の時間帯(臨時休業・休憩)と重なる枠、営業時間外、受付期間外は出さない

export type MenuStep = { durationMin: number; processStartMin?: number | null; processMin?: number | null; steps?: ServiceStep[] | null };

/** 予約の中で手が埋まっている時間帯。メニューは並び順に続けて行う前提で、「手が空く」工程(放置など)を除く */
export function handsBusy(startMin: number, endMin: number, steps: MenuStep[]): Slot[] {
  const free: Slot[] = [];
  let cursor = startMin;
  for (const m of steps) {
    for (const s of stepSpans(stepsOf(m), cursor)) if (s.free && s.endMin > s.startMin) free.push({ startMin: s.startMin, endMin: s.endMin });
    cursor += m.durationMin;
  }
  const busy: Slot[] = [];
  let at = startMin;
  for (const f of free.sort((a, b) => a.startMin - b.startMin)) {
    const fs = Math.min(f.startMin, endMin);
    if (fs > at) busy.push({ startMin: at, endMin: fs });
    at = Math.max(at, Math.min(f.endMin, endMin));
  }
  if (at < endMin) busy.push({ startMin: at, endMin });
  return busy;
}

export type ScheduledVisit = Slot & { busy: Slot[]; staffId?: number | null };

export type ConflictReason = "hands" | "seats" | "blocked" | "hours";

/** 候補の枠が入れられるか。入れられない時は理由を返す */
export function checkSlot(
  candidate: ScheduledVisit,
  existing: ScheduledVisit[],
  opts: { maxParallel: number; openMin: number; closeMin: number; blocks?: Slot[]; excludeId?: number },
): ConflictReason | null {
  if (candidate.startMin < opts.openMin || candidate.endMin > opts.closeMin) return "hours";
  if ((opts.blocks ?? []).some((b) => overlaps(b, candidate))) return "blocked";
  const others = existing.filter((e) => e.id == null || e.id !== opts.excludeId);
  // 手の重なりは同じ担当(または担当未定)どうしだけ見る。席数は担当に関係なく店全体
  const sameHands = (o: ScheduledVisit) => candidate.staffId == null || o.staffId == null || o.staffId === candidate.staffId;
  if (others.filter(sameHands).some((o) => o.busy.some((b) => candidate.busy.some((c) => overlaps(b, c))))) return "hands";
  if (peakConcurrency(others, candidate) > opts.maxParallel) return "seats";
  return null;
}

export type BookingRules = {
  openMin: number;
  closeMin: number;
  closedWeekdays: number[];
  slotStepMin: number;
  maxParallel: number;
  leadMin: number; // 何分前まで受け付けるか
  horizonDays: number; // 何日先まで受け付けるか
};

/** 当日のご予約は電話で確認する運用か(Web からは送れず、空き時間と電話リンクを見せる) */
export function needsPhoneConfirm(date: string, today: string, sameDayByPhone: boolean): boolean {
  return sameDayByPhone && date === today;
}

/** その日が受付期間内か(定休日・過去・受付期間外は false) */
export function isBookableDate(date: string, today: string, rules: BookingRules): boolean {
  const d = diffDays(today, date);
  return d >= 0 && d <= rules.horizonDays && !rules.closedWeekdays.includes(weekday(date));
}

export type DayStatus = "closed" | "holiday" | "past" | "beyond" | "full" | "open";

/**
 * カレンダーに出す、その日の状態。
 * closed=定休日 / holiday=終日の予約不可(臨時休業) / past=今日より前 / beyond=受付期間より先 / full=営業日だが空きなし / open=空きあり
 */
export function dayStatus(args: { date: string; today: string; rules: BookingRules; blocks: Slot[]; starts: number[] }): DayStatus {
  const { date, today, rules, blocks, starts } = args;
  if (rules.closedWeekdays.includes(weekday(date))) return "closed";
  if (blocks.some((b) => b.startMin <= rules.openMin && b.endMin >= rules.closeMin)) return "holiday";
  const d = diffDays(today, date);
  if (d < 0) return "past";
  if (d > rules.horizonDays) return "beyond";
  return starts.length ? "open" : "full";
}

/** 予約できる開始時刻(0時からの分)の一覧 */
export function availableStarts(args: {
  date: string;
  steps: MenuStep[];
  existing: ScheduledVisit[];
  blocks: Slot[];
  rules: BookingRules;
  today: string;
  nowMin: number;
}): number[] {
  const { date, steps, existing, blocks, rules, today, nowMin } = args;
  const duration = steps.reduce((a, m) => a + m.durationMin, 0);
  if (!duration || !isBookableDate(date, today, rules)) return [];
  const daysAhead = diffDays(today, date);
  const out: number[] = [];
  for (let start = rules.openMin; start + duration <= rules.closeMin; start += rules.slotStepMin) {
    if (daysAhead * 1440 + start - nowMin < rules.leadMin) continue;
    const end = start + duration;
    const candidate = { startMin: start, endMin: end, busy: handsBusy(start, end, steps) };
    if (!checkSlot(candidate, existing, { ...rules, blocks })) out.push(start);
  }
  return out;
}

/** キャンセルできるか(予約開始の cancelMin 分前まで) */
export function canCancel(date: string, startMin: number, today: string, nowMin: number, cancelMin: number): boolean {
  return diffDays(today, date) * 1440 + startMin - nowMin >= cancelMin;
}
