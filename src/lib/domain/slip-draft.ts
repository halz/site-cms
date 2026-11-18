// 伝票写真の読み取り結果(AI)を、登録画面の下書きにする。読めなかった項目は埋めずに null のまま返し、どこが空かを数える
import { isValidDate } from "./time";
import { matchItem } from "./inventory";

/** AI の読み取り結果(src/lib/ocr.ts の SlipSchema と同じ形) */
export type SlipOcrResult = {
  supplierName: string | null;
  purchaseDate: string | null;
  slipNo: string | null;
  total: number | null;
  lines: { name: string; janCode: string | null; quantity: number | null; unitCost: number | null; amount: number | null }[];
};

export type SlipDraftLine = { itemId: number | null; name: string | null; quantity: number | null; unitCost: number | null };

export type SlipDraft = {
  supplierId: number | null;
  supplierName: string | null;
  purchaseDate: string | null;
  slipNo: string | null;
  total: number | null;
  lines: SlipDraftLine[];
  /** 読み取れなかった必須の項目の数(購入日・仕入先・各行の品名・数量・単価) */
  missingCount: number;
};

export function toSlipDraft(
  o: SlipOcrResult,
  suppliers: { id: number; name: string }[],
  items: { id: number; name: string; barcode: string | null }[],
): SlipDraft {
  const sup = o.supplierName ? matchItem(o.supplierName, suppliers) : null;
  const purchaseDate = o.purchaseDate && isValidDate(o.purchaseDate) ? o.purchaseDate : null;
  const lines: SlipDraftLine[] = o.lines.map((l) => {
    const name = l.name?.trim() || null;
    const jan = l.janCode?.replace(/\D/g, "");
    const item = (jan && items.find((i) => i.barcode === jan)) || (name ? matchItem(name, items) : null);
    const quantity = l.quantity != null && l.quantity > 0 ? l.quantity : null;
    // 単価は、書かれていればその値。無ければ金額と数量の両方が読めたときだけ計算する(推測で埋めない)
    const unitCost = l.unitCost != null && l.unitCost >= 0 ? Math.round(l.unitCost) : l.amount != null && quantity ? Math.round(l.amount / quantity) : null;
    return { itemId: item?.id ?? null, name, quantity, unitCost };
  });
  const missingCount =
    (purchaseDate ? 0 : 1) +
    (sup ? 0 : 1) +
    lines.reduce((a, l) => a + (l.name || l.itemId ? 0 : 1) + (l.quantity == null ? 1 : 0) + (l.unitCost == null ? 1 : 0), 0);
  return { supplierId: sup?.id ?? null, supplierName: o.supplierName, purchaseDate, slipNo: o.slipNo, total: o.total, lines, missingCount };
}

/** 保存前の確認: 空の必須欄がある行(1 始まり)と、購入日が空か */
export function slipMissing(form: { purchaseDate: string; lines: { name: string; itemId: number | null; quantity: string; unitCost: string }[] }): { date: boolean; rows: number[] } {
  const rows: number[] = [];
  form.lines.forEach((l, i) => {
    const used = l.name.trim() || l.itemId || l.quantity.trim() || l.unitCost.trim();
    if (!used) return; // 何も入っていない行は保存しない(無視)
    if (!(l.name.trim() || l.itemId) || !l.quantity.trim() || !l.unitCost.trim()) rows.push(i + 1);
  });
  return { date: !form.purchaseDate, rows };
}
