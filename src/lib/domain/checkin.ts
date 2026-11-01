// チェックイン(NFC / QR からの来店受付)のルール。DB に触らない純関数だけ置く(テストしやすいように)
import { normalizeSteps, type ServiceStep, stepsDuration } from "./steps";

export type CheckinSettings = {
  enabled: boolean; // チェックイン機能を使う(off なら受付ページ・ボタン・通知をすべて出さない)
  autoOpenKarte: boolean; // PC の管理画面を開いているとき、来店したお客様のカルテを自動で表示する
  sound: boolean; // 来店時に通知音を鳴らす
};

export const DEFAULT_CHECKIN_SETTINGS: CheckinSettings = { enabled: false, autoOpenKarte: true, sound: true };

export function normalizeCheckinSettings(raw: unknown): CheckinSettings {
  const r = (raw ?? {}) as Partial<Record<keyof CheckinSettings, unknown>>;
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  return {
    enabled: bool(r.enabled, DEFAULT_CHECKIN_SETTINGS.enabled),
    autoOpenKarte: bool(r.autoOpenKarte, DEFAULT_CHECKIN_SETTINGS.autoOpenKarte),
    sound: bool(r.sound, DEFAULT_CHECKIN_SETTINGS.sound),
  };
}

/** お客様向けチェックインページのパス(NFC タグ・QR にはこの URL を入れる) */
export const CHECKIN_PATH = "/book/checkin";

export const CHECKIN_METHOD_LABELS = { self: "お客様のスマホ", staff: "スタッフ" } as const;
export const CHECKIN_STATUS_LABELS = { waiting: "受付待ち", linked: "予約に紐付け済み", dismissed: "取り下げ" } as const;

type TodayReservation = { id: number; status: string; startMin: number };

/**
 * チェックインしたお客様の当日の予約から、何をするか決める。
 * - already: すでに来店済み・施術中・会計済みの予約がある → 何も作らない(冪等)
 * - reservation: 予約がちょうど 1 件 → その予約を来店済みにする
 * - waiting: 予約がない / 複数ある / 承認待ち・提案中しかない → 受付待ちにしてスタッフが判断
 */
export type CheckinDecision =
  | { kind: "already"; reservationId: number }
  | { kind: "reservation"; reservationId: number }
  | { kind: "waiting"; reason: "none" | "multiple" | "pending" };

export function decideCheckin(today: TodayReservation[]): CheckinDecision {
  const arrived = today.filter((r) => r.status === "checked_in" || r.status === "in_service" || r.status === "done").sort((a, b) => a.startMin - b.startMin);
  if (arrived.length) return { kind: "already", reservationId: arrived[0].id };
  const booked = today.filter((r) => r.status === "booked");
  if (booked.length === 1) return { kind: "reservation", reservationId: booked[0].id };
  if (booked.length > 1) return { kind: "waiting", reason: "multiple" };
  const pending = today.some((r) => r.status === "requested" || r.status === "proposed");
  return { kind: "waiting", reason: pending ? "pending" : "none" };
}

export const WAITING_REASON_LABELS: Record<Extract<CheckinDecision, { kind: "waiting" }>["reason"], string> = {
  none: "当日の予約なし",
  multiple: "当日の予約が複数",
  pending: "承認待ちの予約あり",
};

// ---- 当日のメニュー編集 ----

/** 予約のメニュー行(スナップショット)。menuId が null なら当日限りのカスタム行 */
export type MenuLine = {
  menuId: number | null;
  name: string;
  category: string;
  price: number;
  durationMin: number;
  processStartMin?: number | null;
  processMin?: number | null;
  steps?: ServiceStep[] | null; // 工程(その予約だけの分数)
  stepsCustom?: boolean; // true = この予約で個別に調整した。false = メニュー設定の工程に追従
};

export const MAX_MENU_LINES = 20;
export const MAX_LINE_PRICE = 1_000_000;
export const MAX_LINE_MINUTES = 12 * 60;

export function recalcLines(lines: MenuLine[]): { durationMin: number; price: number } {
  return {
    durationMin: lines.reduce((a, l) => a + l.durationMin, 0),
    price: lines.reduce((a, l) => a + l.price, 0),
  };
}

/** 画面から送られたメニュー行を検証して正規化する。問題があればエラー文を返す */
export function parseMenuLines(raw: unknown): { lines: MenuLine[]; error?: undefined } | { lines?: undefined; error: string } {
  if (!Array.isArray(raw)) return { error: "形式が正しくありません" };
  if (!raw.length) return { error: "メニューを 1 つ以上入れてください" };
  if (raw.length > MAX_MENU_LINES) return { error: `メニューは ${MAX_MENU_LINES} 行までです` };
  const lines: MenuLine[] = [];
  for (const [i, l] of (raw as Partial<MenuLine>[]).entries()) {
    const name = typeof l?.name === "string" ? l.name.trim().slice(0, 60) : "";
    if (!name) return { error: `${i + 1} 行目の名前を入力してください` };
    const price = Number(l.price);
    const durationMin = Number(l.durationMin);
    if (!Number.isInteger(price) || price < 0 || price > MAX_LINE_PRICE) return { error: `「${name}」の料金が正しくありません` };
    if (!Number.isInteger(durationMin) || durationMin < 0 || durationMin > MAX_LINE_MINUTES) return { error: `「${name}」の所要時間が正しくありません` };
    const menuId = l.menuId == null ? null : Number(l.menuId);
    if (menuId != null && !(Number.isInteger(menuId) && menuId > 0)) return { error: "形式が正しくありません" };
    const opt = (v: unknown) => (v == null || v === "" ? null : Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null);
    const steps = normalizeSteps(l.steps);
    lines.push({
      menuId,
      name,
      category: typeof l.category === "string" && l.category ? l.category : "other",
      price,
      durationMin: steps.length ? stepsDuration(steps) : durationMin,
      processStartMin: opt(l.processStartMin),
      processMin: opt(l.processMin),
      steps: steps.length ? steps : null,
      stepsCustom: l.stepsCustom === true && steps.length > 0,
    });
  }
  return { lines };
}

/** 現在時刻を予約の刻みに切り上げる(飛び込みの開始時刻の初期値) */
export function roundUpToStep(min: number, step: number): number {
  const s = Math.max(1, step);
  return Math.min(24 * 60 - s, Math.ceil(min / s) * s);
}
