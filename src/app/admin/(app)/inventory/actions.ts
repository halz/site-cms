"use server";

import { and, asc, eq, gt, lt, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { inventoryItems, itemCategories, ITEM_KINDS, suppliers } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields, pickKeys } from "@/lib/domain/audit";
import { moveStock } from "@/lib/data/inventory";
import { mapItemRows, mapSupplierRows, parseCsv } from "@/lib/domain/csv-import";
import { normalizeName } from "@/lib/domain/inventory";
import { jstDate } from "@/lib/domain/time";

export type FormState = { error?: string; ok?: boolean; message?: string } | null;

const opt = z
  .string()
  .trim()
  .transform((v) => v || null);
const optNum = z.preprocess(
  (v) => (typeof v === "string" ? v.normalize("NFKC").replace(/[,¥円\s]/g, "") : v),
  z.union([z.literal("").transform(() => null), z.coerce.number().min(0, "0以上で入力してください")]).nullable(),
);
const optId = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().positive().nullable());

const ItemInput = z.object({
  name: z.string().trim().min(1, "品名を入力してください"),
  kind: z.enum(ITEM_KINDS),
  categoryId: optId,
  supplierId: optId,
  barcode: opt.transform((v) => (v ? v.normalize("NFKC").replace(/\s/g, "") : null)),
  sku: opt,
  unit: z.string().trim().min(1, "単位を入力してください"),
  contentAmount: optNum,
  contentUnit: opt,
  cost: optNum.transform((v) => Math.round(v ?? 0)),
  price: optNum.transform((v) => (v == null ? null : Math.round(v))),
  reorderPoint: optNum.transform((v) => v ?? 0),
  notes: opt,
  // 会計の割引(合計に対する % / 円)の対象金額に含めない(店販品)
  discountExempt: z.preprocess((v) => v === "on" || v === true, z.boolean()).optional().default(false),
});
export type ItemInputValue = z.input<typeof ItemInput>;

function itemFromForm(fd: FormData) {
  const get = (k: string) => String(fd.get(k) ?? "");
  return ItemInput.safeParse({
    name: get("name"),
    kind: get("kind") || "material",
    categoryId: get("categoryId"),
    supplierId: get("supplierId"),
    barcode: get("barcode"),
    sku: get("sku"),
    unit: get("unit") || "個",
    contentAmount: get("contentAmount"),
    contentUnit: get("contentUnit"),
    cost: get("cost"),
    price: get("price"),
    reorderPoint: get("reorderPoint"),
    notes: get("notes"),
    discountExempt: get("discountExempt"),
  });
}

async function barcodeTaken(barcode: string | null, exceptId: number | null) {
  if (!barcode) return null;
  const hit = await db.query.inventoryItems.findFirst({
    where: and(eq(inventoryItems.barcode, barcode), exceptId ? ne(inventoryItems.id, exceptId) : undefined),
    columns: { name: true },
  });
  return hit ? `このバーコードは「${hit.name}」に登録済みです` : null;
}

function revalidateInventory() {
  revalidatePath("/admin/inventory", "layout");
  revalidatePath("/admin/stocktake", "layout");
  revalidatePath("/admin/reports/inventory");
  revalidatePath("/admin/settings/menus");
}

export async function saveItem(id: number | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const parsed = itemFromForm(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const taken = await barcodeTaken(parsed.data.barcode, id);
  if (taken) return { error: taken };

  let itemId = id;
  if (itemId) {
    const before = await db.query.inventoryItems.findFirst({ where: eq(inventoryItems.id, itemId) });
    await db.update(inventoryItems).set(parsed.data).where(eq(inventoryItems.id, itemId));
    await audit("inventory.update", { targetType: "inventory", targetId: itemId, details: { name: parsed.data.name, changes: diffFields(pickKeys(before, Object.keys(parsed.data)), parsed.data) } });
  } else {
    const initial = optNum.safeParse(fd.get("stock") ?? "");
    itemId = await db.transaction(async (tx) => {
      const [row] = await tx.insert(inventoryItems).values(parsed.data).returning({ id: inventoryItems.id });
      if (initial.success && initial.data)
        await moveStock(tx, { itemId: row.id, quantity: initial.data, kind: "adjust", date: jstDate(), note: "初期在庫" });
      return row.id;
    });
    await audit("inventory.create", { targetType: "inventory", targetId: itemId, details: { name: parsed.data.name, kind: parsed.data.kind, ...(initial.success && initial.data ? { stock: initial.data } : {}) } });
  }
  revalidateInventory();
  redirect(`/admin/inventory/${itemId}`);
}

/** 棚卸し・伝票の画面からその場で品目を作る(画面遷移しない) */
export async function createItemQuick(input: ItemInputValue): Promise<{ error: string } | { id: number; name: string; unit: string; cost: number }> {
  await requireAuth();
  const parsed = ItemInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const taken = await barcodeTaken(parsed.data.barcode, null);
  if (taken) return { error: taken };
  const [row] = await db.insert(inventoryItems).values(parsed.data).returning();
  await audit("inventory.create", { targetType: "inventory", targetId: row.id, details: { name: row.name, kind: row.kind, quick: true } });
  revalidateInventory();
  return { id: row.id, name: row.name, unit: row.unit, cost: row.cost };
}

export async function toggleItem(id: number, active: boolean) {
  await requireAuth();
  await db.update(inventoryItems).set({ active }).where(eq(inventoryItems.id, id));
  await audit("inventory.active", { targetType: "inventory", targetId: id, details: { active } });
  revalidateInventory();
}

/** 在庫数の手動調整(使用・破損・持ち帰りなど)。mode=set は実数に合わせる */
export async function adjustStock(itemId: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const n = Number(String(fd.get("quantity") ?? "").normalize("NFKC"));
  if (!Number.isFinite(n)) return { error: "数量を入力してください" };
  const mode = String(fd.get("mode") ?? "use");
  const note = String(fd.get("note") ?? "").trim() || null;
  const item = await db.query.inventoryItems.findFirst({ where: eq(inventoryItems.id, itemId), columns: { stock: true, name: true, unit: true } });
  if (!item) return { error: "品目が見つかりません" };
  const delta = mode === "set" ? n - item.stock : mode === "add" ? n : -n;
  if (Math.abs(delta) < 1e-9) return { ok: true, message: "変更はありません" };
  await db.transaction((tx) =>
    moveStock(tx, { itemId, quantity: delta, kind: mode === "use" ? "use" : "adjust", date: jstDate(), note }),
  );
  await audit("inventory.adjust", { targetType: "inventory", targetId: itemId, details: { name: item.name, mode, before: item.stock, after: item.stock + delta, delta, unit: item.unit, note } });
  revalidateInventory();
  return { ok: true, message: "在庫を更新しました" };
}

// ---- カテゴリ ----

export async function addCategory(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return { error: "カテゴリ名を入力してください" };
  const exists = await db.query.itemCategories.findFirst({ where: eq(itemCategories.name, name) });
  if (exists) return { error: "同じ名前のカテゴリがあります" };
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${itemCategories.sortOrder}), -1)` }).from(itemCategories);
  const [cat] = await db.insert(itemCategories).values({ name, sortOrder: max + 1 }).returning({ id: itemCategories.id });
  await audit("inventory.category_add", { targetType: "inventory", targetId: cat.id, details: { name } });
  revalidateInventory();
  return { ok: true };
}

export async function renameCategory(id: number, name: string) {
  await requireAuth();
  const v = name.trim();
  if (!v) return;
  const exists = await db.query.itemCategories.findFirst({ where: and(eq(itemCategories.name, v), ne(itemCategories.id, id)) });
  if (exists) return;
  const old = await db.query.itemCategories.findFirst({ where: eq(itemCategories.id, id), columns: { name: true } });
  await db.update(itemCategories).set({ name: v }).where(eq(itemCategories.id, id));
  await audit("inventory.category_rename", { targetType: "inventory", targetId: id, details: { before: old?.name, after: v } });
  revalidateInventory();
}

export async function moveCategory(id: number, dir: -1 | 1) {
  await requireAuth();
  const me = await db.query.itemCategories.findFirst({ where: eq(itemCategories.id, id) });
  if (!me) return;
  const other = await db.query.itemCategories.findFirst({
    where: dir < 0 ? lt(itemCategories.sortOrder, me.sortOrder) : gt(itemCategories.sortOrder, me.sortOrder),
    orderBy: (c, o) => (dir < 0 ? o.desc(c.sortOrder) : o.asc(c.sortOrder)),
  });
  if (!other) return;
  await db.batch([
    db.update(itemCategories).set({ sortOrder: other.sortOrder }).where(eq(itemCategories.id, me.id)),
    db.update(itemCategories).set({ sortOrder: me.sortOrder }).where(eq(itemCategories.id, other.id)),
  ]);
  await audit("inventory.category_move", { targetType: "inventory", targetId: id, details: { name: me.name, direction: dir < 0 ? "上へ" : "下へ" } });
  revalidateInventory();
}

export async function deleteCategory(id: number) {
  await requireAuth();
  // 品目は「未分類」になる(FK は on delete set null)
  const cat = await db.query.itemCategories.findFirst({ where: eq(itemCategories.id, id), columns: { name: true } });
  await db.update(inventoryItems).set({ categoryId: null }).where(eq(inventoryItems.categoryId, id));
  await db.delete(itemCategories).where(eq(itemCategories.id, id));
  await audit("inventory.category_delete", { targetType: "inventory", targetId: id, details: { name: cat?.name } });
  revalidateInventory();
}

// ---- CSV インポート ----

export type ImportState = { error?: string; created?: number; updated?: number; skipped?: number } | null;

export async function importItemsCsv(csvText: string): Promise<ImportState> {
  await requireAuth();
  const { rows, errors } = mapItemRows(parseCsv(csvText));
  if (!rows.length) return { error: errors[0]?.message ?? "取り込める行がありません" };

  const [cats, sups, items] = await Promise.all([
    db.select().from(itemCategories).orderBy(asc(itemCategories.sortOrder)),
    db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers),
    db.select().from(inventoryItems),
  ]);
  const catByName = new Map(cats.map((c) => [normalizeName(c.name), c.id]));
  const supByName = new Map(sups.map((s) => [normalizeName(s.name), s.id]));
  const byBarcode = new Map(items.filter((i) => i.barcode).map((i) => [i.barcode!, i]));
  const byName = new Map(items.map((i) => [normalizeName(i.name), i]));
  let nextSort = cats.reduce((a, c) => Math.max(a, c.sortOrder), -1) + 1;
  const today = jstDate();
  let created = 0;
  let updated = 0;

  await db.transaction(async (tx) => {
    for (const { value: r } of rows) {
      let categoryId: number | null = null;
      if (r.category) {
        categoryId = catByName.get(normalizeName(r.category)) ?? null;
        if (!categoryId) {
          const [c] = await tx.insert(itemCategories).values({ name: r.category, sortOrder: nextSort++ }).returning();
          categoryId = c.id;
          catByName.set(normalizeName(r.category), c.id);
        }
      }
      let supplierId: number | null = null;
      if (r.supplier) {
        supplierId = supByName.get(normalizeName(r.supplier)) ?? null;
        if (!supplierId) {
          const [s] = await tx.insert(suppliers).values({ name: r.supplier }).returning({ id: suppliers.id });
          supplierId = s.id;
          supByName.set(normalizeName(r.supplier), s.id);
        }
      }
      const values = {
        name: r.name,
        kind: r.kind,
        categoryId,
        supplierId,
        barcode: r.barcode,
        sku: r.sku,
        unit: r.unit,
        contentAmount: r.contentAmount,
        contentUnit: r.contentUnit,
        cost: r.cost,
        price: r.price,
        reorderPoint: r.reorderPoint,
        notes: r.notes,
        active: true,
      };
      const existing = (r.barcode && byBarcode.get(r.barcode)) || byName.get(normalizeName(r.name));
      let itemId: number;
      let current = 0;
      if (existing) {
        // 空欄の項目は既存の値を残す
        const patch = Object.fromEntries(Object.entries(values).filter(([, v]) => v != null && v !== ""));
        await tx.update(inventoryItems).set(patch).where(eq(inventoryItems.id, existing.id));
        itemId = existing.id;
        current = existing.stock;
        updated++;
      } else {
        const [row] = await tx.insert(inventoryItems).values(values).returning();
        itemId = row.id;
        if (row.barcode) byBarcode.set(row.barcode, row);
        byName.set(normalizeName(row.name), row);
        created++;
      }
      if (r.stock != null)
        await moveStock(tx, { itemId, quantity: r.stock - current, kind: "adjust", date: today, note: "CSV 取り込み" });
    }
  });
  await audit("inventory.import", { targetType: "inventory", details: { created, updated, skipped: errors.length } });
  revalidateInventory();
  return { created, updated, skipped: errors.length };
}

export async function importSuppliersCsv(csvText: string): Promise<ImportState> {
  await requireAuth();
  const { rows, errors } = mapSupplierRows(parseCsv(csvText));
  if (!rows.length) return { error: errors[0]?.message ?? "取り込める行がありません" };
  const existing = await db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers);
  const byName = new Map(existing.map((s) => [normalizeName(s.name), s.id]));
  let created = 0;
  let updated = 0;
  await db.transaction(async (tx) => {
    for (const { value } of rows) {
      const id = byName.get(normalizeName(value.name));
      if (id) {
        const patch = Object.fromEntries(Object.entries(value).filter(([, v]) => v != null));
        await tx.update(suppliers).set(patch).where(eq(suppliers.id, id));
        updated++;
      } else {
        const [s] = await tx.insert(suppliers).values(value).returning({ id: suppliers.id });
        byName.set(normalizeName(value.name), s.id);
        created++;
      }
    }
  });
  await audit("supplier.import", { targetType: "supplier", details: { created, updated, skipped: errors.length } });
  revalidatePath("/admin/suppliers", "layout");
  revalidateInventory();
  return { created, updated, skipped: errors.length };
}
