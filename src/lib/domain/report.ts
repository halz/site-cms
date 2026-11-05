import type { PaymentMethod, ReservationStatus } from "@/db/schema";

export type ReportSale = {
  total: number;
  paymentMethod: PaymentMethod;
  customerId: number | null;
  items: { kind: "service" | "product" | "discount"; amount: number }[];
};

export type ReportReservation = { status: ReservationStatus };

/** 収入・支出の調整(売上以外のお金の出入り) */
export type ReportCashEntry = { kind: "income" | "expense"; amount: number; paymentMethod: PaymentMethod };

export type DailySummary = {
  salesCount: number;
  total: number;
  serviceTotal: number;
  productTotal: number;
  discountTotal: number;
  averagePerCustomer: number;
  byPayment: Record<PaymentMethod, number>;
  newCustomers: number;
  repeatCustomers: number;
  reservations: number;
  cancelled: number;
  noShow: number;
  /** 収入・支出の調整 */
  incomeTotal: number;
  expenseTotal: number;
  /** 売上 + 収入 − 支出 */
  net: number;
  /** 現金の差し引き(現金の売上 + 現金の収入 − 現金の支出)。レジの残高確認用 */
  cashNet: number;
};

/**
 * 日報の集計。
 * @param firstVisitCustomerIds その日が初来店(=過去に会計がない)の顧客ID
 */
export function summarizeDay(
  sales: ReportSale[],
  reservations: ReportReservation[],
  firstVisitCustomerIds: Set<number>,
  cashEntries: ReportCashEntry[] = [],
): DailySummary {
  const byPayment: Record<PaymentMethod, number> = { cash: 0, card: 0, qr: 0, other: 0 };
  let serviceTotal = 0;
  let productTotal = 0;
  let discountTotal = 0;
  let total = 0;
  const customers = new Set<number>();

  for (const s of sales) {
    total += s.total;
    byPayment[s.paymentMethod] += s.total;
    for (const i of s.items) {
      if (i.kind === "service") serviceTotal += i.amount;
      else if (i.kind === "product") productTotal += i.amount;
      else discountTotal += i.amount;
    }
    if (s.customerId != null) customers.add(s.customerId);
  }

  let newCustomers = 0;
  for (const id of customers) if (firstVisitCustomerIds.has(id)) newCustomers++;

  let incomeTotal = 0;
  let expenseTotal = 0;
  let cashNet = byPayment.cash;
  for (const e of cashEntries) {
    const a = Math.abs(e.amount);
    if (e.kind === "income") incomeTotal += a;
    else expenseTotal += a;
    if (e.paymentMethod === "cash") cashNet += e.kind === "income" ? a : -a;
  }

  return {
    salesCount: sales.length,
    total,
    serviceTotal,
    productTotal,
    discountTotal,
    averagePerCustomer: sales.length ? Math.round(total / sales.length) : 0,
    byPayment,
    newCustomers,
    repeatCustomers: customers.size - newCustomers,
    // 承認されなかった Web 予約(お断り・承認待ちのまま)は数えない
    reservations: reservations.filter((r) => r.status !== "cancelled" && r.status !== "declined" && r.status !== "requested" && r.status !== "proposed").length,
    cancelled: reservations.filter((r) => r.status === "cancelled").length,
    noShow: reservations.filter((r) => r.status === "no_show").length,
    incomeTotal,
    expenseTotal,
    net: total + incomeTotal - expenseTotal,
    cashNet,
  };
}

export type MonthDay = { date: string; total: number; salesCount: number };

export function summarizeMonth(days: MonthDay[]) {
  const total = days.reduce((a, d) => a + d.total, 0);
  const salesCount = days.reduce((a, d) => a + d.salesCount, 0);
  const openDays = days.filter((d) => d.salesCount > 0).length;
  return {
    total,
    salesCount,
    openDays,
    averagePerCustomer: salesCount ? Math.round(total / salesCount) : 0,
    averagePerDay: openDays ? Math.round(total / openDays) : 0,
  };
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: "現金",
  card: "カード",
  qr: "QR決済",
  other: "その他",
};

export function yen(n: number): string {
  return `${n < 0 ? "-" : ""}¥${Math.abs(n).toLocaleString("ja-JP")}`;
}
