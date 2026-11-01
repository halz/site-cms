// 施術の工程(例: カラー = 塗布 30 分 → 放置 60 分(手が空く) → 流し 15 分 → 仕上げ 15 分)。
// メニュー設定の工程を予約時にコピーし、予約ごとに分数を変えられる。
// 「手が空く」工程の時間は、別のお客様の施術を入れられる空き時間として扱う

import type { ServiceStep } from "@/db/schema";
import type { Slot } from "./schedule";

export type { ServiceStep };

export const MAX_STEPS = 12;
export const MAX_STEP_MINUTES = 12 * 60;
export const STEP_UNIT_MIN = 5; // 分数の刻み(ドラッグ・入力)

/** メニュー行から工程を決める。steps があればそれ、無ければ旧形式の放置時間から組み立て、どちらも無ければ 1 工程 */
export function stepsOf(m: { durationMin: number; steps?: ServiceStep[] | null; processStartMin?: number | null; processMin?: number | null }): ServiceStep[] {
  const fromJson = normalizeSteps(m.steps);
  if (fromJson.length) return fromJson;
  const s = m.processStartMin;
  const len = m.processMin;
  if (s != null && len != null && s >= 0 && len > 0 && s + len <= m.durationMin) {
    const out: ServiceStep[] = [];
    if (s > 0) out.push({ name: "施術", durationMin: s, free: false });
    out.push({ name: "放置", durationMin: len, free: true });
    if (m.durationMin - s - len > 0) out.push({ name: "仕上げ", durationMin: m.durationMin - s - len, free: false });
    return out;
  }
  return [{ name: "施術", durationMin: Math.max(0, m.durationMin), free: false }];
}

/** 画面や DB から来た工程を検証して正規化する。不正な行は捨てる */
export function normalizeSteps(raw: unknown): ServiceStep[] {
  if (!Array.isArray(raw)) return [];
  const out: ServiceStep[] = [];
  for (const r of raw.slice(0, MAX_STEPS) as Partial<ServiceStep>[]) {
    const name = typeof r?.name === "string" ? r.name.trim().slice(0, 20) : "";
    const durationMin = Number(r?.durationMin);
    if (!name || !Number.isInteger(durationMin) || durationMin < 0 || durationMin > MAX_STEP_MINUTES) continue;
    out.push({ name, durationMin, free: r.free === true });
  }
  return out;
}

export function stepsDuration(steps: ServiceStep[]): number {
  return steps.reduce((a, s) => a + s.durationMin, 0);
}

/** 工程の合計を durationMin に合わせる(足りなければ最後の工程を伸ばし、長ければ後ろから削る) */
export function fitSteps(steps: ServiceStep[], durationMin: number): ServiceStep[] {
  if (!steps.length) return [{ name: "施術", durationMin: Math.max(0, durationMin), free: false }];
  const total = stepsDuration(steps);
  if (total === durationMin) return steps;
  if (total < durationMin) return steps.map((s, i) => (i === steps.length - 1 ? { ...s, durationMin: s.durationMin + (durationMin - total) } : s));
  const out: ServiceStep[] = [];
  let left = durationMin;
  for (const s of steps) {
    if (left <= 0) break;
    out.push({ ...s, durationMin: Math.min(s.durationMin, left) });
    left -= s.durationMin;
  }
  return out;
}

export type MenuLike = { durationMin: number; steps?: ServiceStep[] | null; processStartMin?: number | null; processMin?: number | null };

/**
 * 予約のメニュー行の工程。
 * その予約で個別に調整した行(stepsCustom)は保存した工程を使い、それ以外はメニュー設定の「現在の」工程に追従する
 * (メニューで工程を増やしたり名前を変えたりすると既存の予約にも反映される)。メニューが無い行は保存した値か旧形式から
 */
export function lineSteps(l: MenuLike & { stepsCustom?: boolean | null; menu?: MenuLike | null }): ServiceStep[] {
  if (l.stepsCustom) {
    const own = normalizeSteps(l.steps);
    if (own.length) return own;
  }
  if (l.menu) return fitSteps(stepsOf(l.menu), l.durationMin);
  return stepsOf(l);
}

/** 工程の並びから、開始位置(相対分)つきの区間にする */
export function stepSpans(steps: ServiceStep[], offset = 0): (ServiceStep & Slot)[] {
  let at = offset;
  return steps.map((s) => {
    const span = { ...s, startMin: at, endMin: at + s.durationMin };
    at += s.durationMin;
    return span;
  });
}

/** 予約全体(複数メニューを続けて行う)の工程区間。endMin で切る */
export function reservationSegments(
  menus: (MenuLike & { name: string; stepsCustom?: boolean | null; menu?: MenuLike | null })[],
  startMin: number,
  endMin: number,
): (ServiceStep & Slot & { menuName: string })[] {
  const out: (ServiceStep & Slot & { menuName: string })[] = [];
  let at = startMin;
  for (const m of menus) {
    for (const s of stepSpans(lineSteps(m), at)) {
      if (s.startMin >= endMin) break;
      out.push({ ...s, endMin: Math.min(s.endMin, endMin), menuName: m.name });
    }
    at += m.durationMin;
  }
  return out;
}

/**
 * 工程の境界をドラッグ・入力で動かしたときの新しい分数。
 * i 番目と i+1 番目の境界を delta 分だけ後ろへ(負なら前へ)。両方とも 0 分未満にはしない。全体の長さは変えない
 */
export function moveBoundary(steps: ServiceStep[], i: number, delta: number, unit = STEP_UNIT_MIN): ServiceStep[] {
  if (i < 0 || i >= steps.length - 1) return steps;
  const d = Math.round(delta / unit) * unit;
  const a = steps[i].durationMin;
  const b = steps[i + 1].durationMin;
  const moved = Math.max(-a, Math.min(b, d));
  if (moved === 0) return steps;
  return steps.map((s, k) => (k === i ? { ...s, durationMin: a + moved } : k === i + 1 ? { ...s, durationMin: b - moved } : s));
}
