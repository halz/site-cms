import type { SaleItemKind } from "@/db/schema";
import { PAYMENT_LABELS, yen } from "./report";
import { formatDateJa } from "./time";

export type ReceiptItem = { kind: SaleItemKind; name: string; amount: number };

export type ReceiptData = {
  saleId: number;
  date: string; // YYYY-MM-DD
  at: string; // ISO(会計した時刻)
  customerName: string | null;
  staffName: string | null;
  paymentMethod: string;
  total: number;
  items: ReceiptItem[];
};

export type ShopInfo = { shopName: string; shopPhone: string; shopAddress: string; invoiceNumber: string; receiptFooter: string };

/** 税込金額に含まれる消費税(10%)。1 円未満は切り捨て */
export function includedTax(total: number, rate = 10): number {
  return Math.floor((Math.max(0, total) * rate) / (100 + rate));
}

const ORDER: SaleItemKind[] = ["service", "product", "discount"];

/** 明細を 施術 → 物販 → 割引 の順に並べ、小計・割引を出す */
export function receiptLines(items: ReceiptItem[]) {
  const sorted = ORDER.flatMap((k) => items.filter((i) => i.kind === k));
  const subtotal = items.filter((i) => i.kind !== "discount").reduce((a, i) => a + i.amount, 0);
  const discount = items.filter((i) => i.kind === "discount").reduce((a, i) => a + i.amount, 0);
  return { items: sorted, subtotal, discount };
}

/** 領収書に収入印紙が要るか(5 万円以上。クレジットカード払いは不要) */
export function needsRevenueStamp(total: number, paymentMethod: string): boolean {
  return total >= 50_000 && paymentMethod !== "card";
}

/** 登録番号(インボイス)の形式: T + 13 桁 */
export function isInvoiceNumber(s: string): boolean {
  return /^T\d{13}$/.test(s);
}

export const paymentLabel = (p: string) => PAYMENT_LABELS[p as keyof typeof PAYMENT_LABELS] ?? p;

/** LINE で送るレシートの文面 */
export function receiptText(r: ReceiptData, shop: Pick<ShopInfo, "shopName" | "receiptFooter">): string {
  const { items, discount } = receiptLines(r.items);
  const lines = [
    `${shop.shopName} です。${r.customerName ? `${r.customerName} 様、` : ""}本日はご来店ありがとうございました。`,
    "",
    `【ご利用明細】${formatDateJa(r.date)} 伝票 #${r.saleId}`,
    ...items.map((i) => `${i.name} ${yen(i.amount)}`),
    "────────",
    ...(discount ? [`割引 ${yen(discount)}`] : []),
    `合計 ${yen(r.total)}（${paymentLabel(r.paymentMethod)}）`,
    `（10%対象 内消費税 ${yen(includedTax(r.total))}）`,
  ];
  if (shop.receiptFooter.trim()) lines.push("", shop.receiptFooter.trim());
  return lines.join("\n");
}
