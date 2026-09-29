import type { PaymentMethod, SaleItemKind } from "@/db/schema";
import { PAYMENT_LABELS } from "./report";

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
  const lines = [["日付", "伝票番号", "顧客", "区分", "品目", "金額", "支払方法"].join(",")];
  for (const s of sales) {
    for (const i of s.items) {
      lines.push(
        [s.date, s.saleId, s.customer, KIND_LABELS[i.kind], i.name, i.amount, PAYMENT_LABELS[s.paymentMethod]]
          .map(cell)
          .join(","),
      );
    }
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}
