import "server-only";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  inventoryItems,
  itemCategories,
  menuMaterials,
  purchaseLines,
  purchaseSlips,
  stockMovements,
  stocktakeCounts,
  stocktakes,
  suppliers,
  type MovementKind,
} from "@/db/schema";
import { isLowStock } from "@/lib/domain/inventory";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * 在庫を動かす唯一の入口。履歴を残して現在庫を更新する(呼び出し側のトランザクション内で使う)
 */
export async function moveStock(
  tx: Tx,
  m: { itemId: number; quantity: number; kind: MovementKind; date: string; refId?: number | null; note?: string | null },
) {
  if (Math.abs(m.quantity) < 1e-9) return;
  await tx.insert(stockMovements).values({ ...m, refId: m.refId ?? null, note: m.note ?? null });
  await tx
    .update(inventoryItems)
    .set({ stock: sql`round(${inventoryItems.stock} + ${m.quantity}, 4)` })
    .where(eq(inventoryItems.id, m.itemId));
}

// ---- マスタ ----

export async function listCategories() {
  return db.select().from(itemCategories).orderBy(asc(itemCategories.sortOrder), asc(itemCategories.id));
}

export async function listSuppliers() {
  const rows = await db
    .select({
      supplier: suppliers,
      itemCount: sql<number>`(select count(*) from ${inventoryItems} where ${inventoryItems.supplierId} = ${suppliers.id} and ${inventoryItems.active} = 1)`,
      lastPurchase: sql<string | null>`(select max(${purchaseSlips.purchaseDate}) from ${purchaseSlips} where ${purchaseSlips.supplierId} = ${suppliers.id})`,
    })
    .from(suppliers)
    .orderBy(desc(suppliers.active), asc(suppliers.name));
  return rows.map((r) => ({ ...r.supplier, itemCount: r.itemCount, lastPurchase: r.lastPurchase }));
}

export async function getSupplier(id: number) {
  return db.query.suppliers.findFirst({
    where: eq(suppliers.id, id),
    with: {
      items: { orderBy: asc(inventoryItems.name) },
      slips: { orderBy: desc(purchaseSlips.purchaseDate), limit: 20 },
    },
  });
}

export type ItemRow = Awaited<ReturnType<typeof listItems>>[number];

export async function listItems({ includeInactive = false } = {}) {
  const rows = await db
    .select({ item: inventoryItems, categoryName: itemCategories.name, supplierName: suppliers.name })
    .from(inventoryItems)
    .leftJoin(itemCategories, eq(itemCategories.id, inventoryItems.categoryId))
    .leftJoin(suppliers, eq(suppliers.id, inventoryItems.supplierId))
    .where(includeInactive ? undefined : eq(inventoryItems.active, true))
    .orderBy(asc(itemCategories.sortOrder), asc(inventoryItems.name));
  return rows.map((r) => ({ ...r.item, categoryName: r.categoryName, supplierName: r.supplierName }));
}

/** 棚卸し・伝票・原価の選択肢用(軽量) */
export async function listItemOptions() {
  return db
    .select({
      id: inventoryItems.id,
      name: inventoryItems.name,
      barcode: inventoryItems.barcode,
      unit: inventoryItems.unit,
      contentAmount: inventoryItems.contentAmount,
      contentUnit: inventoryItems.contentUnit,
      cost: inventoryItems.cost,
      stock: inventoryItems.stock,
      kind: inventoryItems.kind,
      supplierId: inventoryItems.supplierId,
    })
    .from(inventoryItems)
    .where(eq(inventoryItems.active, true))
    .orderBy(asc(inventoryItems.name));
}
export type ItemOption = Awaited<ReturnType<typeof listItemOptions>>[number];

/** 会計の物販の選択肢(有効な店販品) */
export async function listRetailItemsForCheckout() {
  return db
    .select({
      id: inventoryItems.id,
      name: inventoryItems.name,
      price: inventoryItems.price,
      barcode: inventoryItems.barcode,
      sku: inventoryItems.sku,
      stock: inventoryItems.stock,
      unit: inventoryItems.unit,
      categoryName: itemCategories.name,
      discountExempt: inventoryItems.discountExempt,
    })
    .from(inventoryItems)
    .leftJoin(itemCategories, eq(itemCategories.id, inventoryItems.categoryId))
    .where(and(eq(inventoryItems.active, true), eq(inventoryItems.kind, "retail")))
    .orderBy(asc(itemCategories.sortOrder), asc(inventoryItems.name));
}

export async function getItem(id: number) {
  return db.query.inventoryItems.findFirst({
    where: eq(inventoryItems.id, id),
    with: {
      category: true,
      supplier: true,
      movements: { orderBy: [desc(stockMovements.date), desc(stockMovements.id)], limit: 50 },
    },
  });
}

export async function countLowStock() {
  const rows = await db
    .select({ stock: inventoryItems.stock, reorderPoint: inventoryItems.reorderPoint })
    .from(inventoryItems)
    .where(and(eq(inventoryItems.active, true), sql`${inventoryItems.reorderPoint} > 0`));
  return rows.filter(isLowStock).length;
}

// ---- 仕入伝票 ----

export async function listSlips(from?: string, to?: string) {
  return db.query.purchaseSlips.findMany({
    where: and(
      from ? gte(purchaseSlips.purchaseDate, from) : undefined,
      to ? lte(purchaseSlips.purchaseDate, to) : undefined,
    ),
    with: { supplier: { columns: { name: true } }, lines: { columns: { id: true } } },
    orderBy: [desc(purchaseSlips.purchaseDate), desc(purchaseSlips.id)],
    limit: 200,
  });
}

export async function getSlip(id: number) {
  return db.query.purchaseSlips.findFirst({
    where: eq(purchaseSlips.id, id),
    with: { supplier: true, lines: { with: { item: { columns: { id: true, name: true, unit: true } } }, orderBy: asc(purchaseLines.id) } },
  });
}

/** 期間内の明細(CSV 出力・レポート用) */
export async function getPurchaseLines(from: string, to: string) {
  return db
    .select({
      slipId: purchaseSlips.id,
      date: purchaseSlips.purchaseDate,
      slipNo: purchaseSlips.slipNo,
      supplierName: suppliers.name,
      name: purchaseLines.name,
      quantity: purchaseLines.quantity,
      unitCost: purchaseLines.unitCost,
      amount: purchaseLines.amount,
      itemKind: inventoryItems.kind,
      categoryName: itemCategories.name,
    })
    .from(purchaseLines)
    .innerJoin(purchaseSlips, eq(purchaseSlips.id, purchaseLines.slipId))
    .leftJoin(suppliers, eq(suppliers.id, purchaseSlips.supplierId))
    .leftJoin(inventoryItems, eq(inventoryItems.id, purchaseLines.itemId))
    .leftJoin(itemCategories, eq(itemCategories.id, inventoryItems.categoryId))
    .where(and(gte(purchaseSlips.purchaseDate, from), lte(purchaseSlips.purchaseDate, to)))
    .orderBy(asc(purchaseSlips.purchaseDate), asc(purchaseSlips.id), asc(purchaseLines.id));
}

// ---- 棚卸し ----

export async function listStocktakes() {
  const rows = await db
    .select({
      st: stocktakes,
      counted: sql<number>`(select count(*) from ${stocktakeCounts} where ${stocktakeCounts.stocktakeId} = ${stocktakes.id})`,
    })
    .from(stocktakes)
    .orderBy(desc(stocktakes.date), desc(stocktakes.id));
  return rows.map((r) => ({ ...r.st, counted: r.counted }));
}

export async function getStocktake(id: number) {
  return db.query.stocktakes.findFirst({
    where: eq(stocktakes.id, id),
    with: {
      counts: {
        with: { item: { columns: { id: true, name: true, unit: true, cost: true, stock: true, barcode: true } } },
        orderBy: desc(stocktakeCounts.updatedAt),
      },
    },
  });
}

export async function getLatestClosedStocktake() {
  const st = await db.query.stocktakes.findFirst({
    where: eq(stocktakes.status, "closed"),
    orderBy: [desc(stocktakes.date), desc(stocktakes.id)],
  });
  return st ? getStocktake(st.id) : null;
}

// ---- メニュー原価 ----

export async function getMenuMaterialMap() {
  const rows = await db
    .select({ menuId: menuMaterials.menuId, itemId: menuMaterials.itemId, amount: menuMaterials.amount })
    .from(menuMaterials)
    .orderBy(asc(menuMaterials.id));
  const map = new Map<number, { itemId: number; amount: number }[]>();
  for (const r of rows) map.set(r.menuId, [...(map.get(r.menuId) ?? []), { itemId: r.itemId, amount: r.amount }]);
  return map;
}
