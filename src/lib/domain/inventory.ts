import type { ItemKind, MovementKind } from "@/db/schema";

export const ITEM_KIND_LABELS: Record<ItemKind, string> = {
  material: "施術材料",
  retail: "店販品",
  supply: "備品・消耗品",
};

export const MOVEMENT_KIND_LABELS: Record<MovementKind, string> = {
  purchase: "仕入",
  stocktake: "棚卸調整",
  adjust: "手動調整",
  use: "使用",
};

/** 小数の在庫数を表示用に(1.50 → 1.5) */
export function qty(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export type CostItem = { cost: number; contentAmount: number | null };

/**
 * 使用量あたりの原価(円)。
 * 内容量があれば amount は内容量単位(80g 入り ¥1,600 を 40g 使う → ¥800)、なければ在庫単位の数量
 */
export function materialCost(item: CostItem, amount: number): number {
  const perUnit = item.contentAmount && item.contentAmount > 0 ? item.cost / item.contentAmount : item.cost;
  return perUnit * amount;
}

/** メニュー1回の材料原価(円・四捨五入) */
export function menuCost(lines: { item: CostItem; amount: number }[]): number {
  return Math.round(lines.reduce((a, l) => a + materialCost(l.item, l.amount), 0));
}

/** 粗利と原価率(%) */
export function margin(price: number, cost: number): { profit: number; costRate: number | null } {
  return { profit: price - cost, costRate: price > 0 ? Math.round((cost / price) * 1000) / 10 : null };
}

/** 在庫金額 = 現在庫 × 仕入単価(マイナス在庫は 0 として扱う) */
export function stockValue(item: { stock: number; cost: number }): number {
  return Math.round(Math.max(0, item.stock) * item.cost);
}

export function isLowStock(item: { stock: number; reorderPoint: number }): boolean {
  return item.reorderPoint > 0 && item.stock <= item.reorderPoint;
}

export type CountLine = { expected: number; counted: number; cost: number };

/** 棚卸しの差異。差異数(実数 - 帳簿)と差異金額 */
export function stocktakeVariance(lines: CountLine[]) {
  let diffItems = 0;
  let diffValue = 0;
  for (const l of lines) {
    const d = l.counted - l.expected;
    if (Math.abs(d) > 1e-9) diffItems++;
    diffValue += d * l.cost;
  }
  return { counted: lines.length, diffItems, diffValue: Math.round(diffValue) };
}

/** 伝票明細の合計 */
export function slipTotal(lines: { quantity: number; unitCost: number }[]): number {
  return lines.reduce((a, l) => a + Math.round(l.quantity * l.unitCost), 0);
}

/** 品名のゆるい比較用(全角/半角・空白・大小を無視) */
export function normalizeName(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/** 伝票の品名から既存の品目を推定(完全一致 → 部分一致) */
export function matchItem<T extends { name: string }>(name: string, items: T[]): T | null {
  const n = normalizeName(name);
  if (!n) return null;
  const exact = items.find((i) => normalizeName(i.name) === n);
  if (exact) return exact;
  const partial = items.filter((i) => {
    const m = normalizeName(i.name);
    return m.length >= 2 && (n.includes(m) || m.includes(n));
  });
  return partial.length === 1 ? partial[0] : null;
}
