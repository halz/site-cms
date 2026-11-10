import type { PaymentMethod, SaleItemKind } from "@/db/schema";
import { addDays, monthOf, monthRange, shiftMonth, weekday } from "./time";

/** 会計履歴の 1 行(会計中のものと、削除したもの) */
export type HistoryRow = {
  key: string; // s{saleId} / v{auditLogId}
  saleId: number | null;
  voidLogId: number | null;
  reservationId: number | null;
  date: string; // 会計日(YYYY-MM-DD)
  at: string; // 会計した時刻(削除済みは削除した時刻)。ISO
  customerId: number | null;
  customer: string;
  staff: string | null;
  paymentMethod: PaymentMethod;
  total: number;
  items: { kind: SaleItemKind; name: string; amount: number }[];
  edits: number; // 修正の回数
  voided: boolean;
};

export type HistoryFilter = {
  q?: string;
  payment?: PaymentMethod[];
  product?: boolean; // 物販あり
  discount?: boolean; // 割引あり
  edited?: boolean; // 修正あり
  voided?: boolean; // 削除済みだけ
};

export const PERIODS = ["today", "yesterday", "week", "month", "lastMonth"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABELS: Record<Period, string> = { today: "今日", yesterday: "昨日", week: "今週", month: "今月", lastMonth: "先月" };

/** 期間のプリセット(週は月曜はじまり) */
export function periodRange(p: Period, today: string): { from: string; to: string } {
  switch (p) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const d = addDays(today, -1);
      return { from: d, to: d };
    }
    case "week":
      return { from: addDays(today, -((weekday(today) + 6) % 7)), to: today };
    case "month":
      return { from: monthRange(monthOf(today)).from, to: today };
    case "lastMonth":
      return monthRange(shiftMonth(monthOf(today), -1));
  }
}

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

/** 顧客名・伝票番号(#12 / 12)・品目名で絞り込み、チップの条件を掛ける */
export function filterRows(rows: HistoryRow[], f: HistoryFilter): HistoryRow[] {
  const q = norm(f.q ?? "");
  const num = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;
  return rows.filter((r) => {
    if (q) {
      const hit = (num != null && r.saleId === num) || norm(r.customer).includes(q) || r.items.some((i) => norm(i.name).includes(q));
      if (!hit) return false;
    }
    if (f.payment?.length && !f.payment.includes(r.paymentMethod)) return false;
    if (f.product && !r.items.some((i) => i.kind === "product")) return false;
    if (f.discount && !r.items.some((i) => i.kind === "discount")) return false;
    if (f.edited && r.edits === 0) return false;
    if (f.voided && !r.voided) return false;
    return true;
  });
}

export type HistorySummary = {
  count: number;
  total: number;
  average: number;
  discount: number; // 割引(セット割を含む)の合計。正の数
  productTotal: number;
  byPayment: Record<PaymentMethod, number>;
  voidedCount: number;
};

/** 一覧の集計。削除済みは件数だけ数え、金額には含めない */
export function summarizeRows(rows: HistoryRow[]): HistorySummary {
  const byPayment: Record<PaymentMethod, number> = { cash: 0, card: 0, qr: 0, other: 0 };
  let count = 0;
  let total = 0;
  let discount = 0;
  let productTotal = 0;
  let voidedCount = 0;
  for (const r of rows) {
    if (r.voided) {
      voidedCount++;
      continue;
    }
    count++;
    total += r.total;
    byPayment[r.paymentMethod] = (byPayment[r.paymentMethod] ?? 0) + r.total;
    for (const i of r.items) {
      if (i.kind === "discount") discount += -i.amount;
      if (i.kind === "product") productTotal += i.amount;
    }
  }
  return { count, total, average: count ? Math.round(total / count) : 0, discount, productTotal, byPayment, voidedCount };
}

/** 品目の要約: 「カット、カラー ほか1」(割引行は除く) */
export function itemSummary(items: HistoryRow["items"], max = 2): string {
  const names = items.filter((i) => i.kind !== "discount").map((i) => i.name);
  if (!names.length) return "—";
  const head = names.slice(0, max).join("、");
  return names.length > max ? `${head} ほか${names.length - max}` : head;
}

/** 会計を削除したあとの予約の状態 */
export const VOID_NEXT_STATUSES = ["in_service", "checked_in", "cancelled", "no_show"] as const;
export type VoidNextStatus = (typeof VOID_NEXT_STATUSES)[number];
export const VOID_NEXT_LABELS: Record<VoidNextStatus, string> = {
  in_service: "施術中に戻す（会計し直す）",
  checked_in: "来店済みに戻す",
  cancelled: "キャンセル扱いにする",
  no_show: "無断キャンセル扱いにする",
};
/** 履歴に出す短い表示 */
export const VOID_NEXT_DONE: Record<VoidNextStatus, string> = {
  in_service: "施術中に戻した",
  checked_in: "来店済みに戻した",
  cancelled: "キャンセル扱い",
  no_show: "無断キャンセル扱い",
};

/** 送られてきた値を検証する(不正・未指定は施術中) */
export function parseVoidNext(v: unknown): VoidNextStatus {
  return (VOID_NEXT_STATUSES as readonly unknown[]).includes(v) ? (v as VoidNextStatus) : "in_service";
}
