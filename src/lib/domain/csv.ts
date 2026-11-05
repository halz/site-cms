import type { CashEntryKind, PaymentMethod, SaleItemKind } from "@/db/schema";
import { type DailySummary, PAYMENT_LABELS } from "./report";

const KIND_LABELS: Record<SaleItemKind, string> = { service: "施術", product: "物販", discount: "割引" };

export type CsvSale = {
  date: string;
  saleId: number;
  customer: string;
  paymentMethod: PaymentMethod;
  items: { kind: SaleItemKind; name: string; amount: number }[];
};

function cell(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 明細1行=1レコードの売上CSV。Excel で文字化けしないよう BOM 付き */
export function toSalesCsv(sales: CsvSale[]): string {
  const lines = [["日付", "伝票番号", "顧客", "区分", "品目", "金額", "支払方法", "伝票合計"].join(",")];
  for (const s of sales) {
    const total = s.items.reduce((a, i) => a + i.amount, 0);
    for (const i of s.items) {
      lines.push(
        [s.date, s.saleId, s.customer, KIND_LABELS[i.kind], i.name, i.amount, PAYMENT_LABELS[s.paymentMethod], total]
          .map(cell)
          .join(","),
      );
    }
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

function toLines(rows: (string | number)[][]): string {
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const PAYMENT_METHODS = Object.keys(PAYMENT_LABELS) as PaymentMethod[];

export type CsvDay = { date: string; summary: DailySummary; closedAt: string | null };

/** 日報の CSV(1 日 1 行) */
export function toDailyCsv(days: CsvDay[]): string {
  const head = ["日付", "売上合計", "客数", "客単価", "施術", "物販", "割引", ...PAYMENT_METHODS.map((p) => PAYMENT_LABELS[p]), "新規", "再来", "予約", "キャンセル", "無断キャンセル", "収入", "支出", "差し引き", "現金の差し引き", "締め"];
  const rows = days.map(({ date, summary: s, closedAt }) => [
    date,
    s.total,
    s.salesCount,
    s.averagePerCustomer,
    s.serviceTotal,
    s.productTotal,
    s.discountTotal,
    ...PAYMENT_METHODS.map((p) => s.byPayment[p] ?? 0),
    s.newCustomers,
    s.repeatCustomers,
    s.reservations,
    s.cancelled,
    s.noShow,
    s.incomeTotal ?? 0,
    s.expenseTotal ?? 0,
    s.net ?? s.total,
    s.cashNet ?? s.byPayment.cash ?? 0,
    closedAt ? "締め済み" : "",
  ]);
  return toLines([head, ...rows]);
}

export type CsvCashEntry = { date: string; kind: CashEntryKind; category: string; amount: number; paymentMethod: PaymentMethod; note: string | null };

/** 収入・支出の CSV。支出はマイナスで出す(合計しやすいように) */
export function toCashCsv(entries: CsvCashEntry[]): string {
  const rows = entries.map((e) => [e.date, e.kind === "income" ? "収入" : "支出", e.category, e.kind === "income" ? e.amount : -e.amount, PAYMENT_LABELS[e.paymentMethod], e.note ?? ""]);
  return toLines([["日付", "区分", "項目", "金額", "支払方法", "メモ"], ...rows]);
}
