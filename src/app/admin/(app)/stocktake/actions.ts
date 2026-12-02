"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { inventoryItems, stocktakeCounts, stocktakes } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { moveStock } from "@/lib/data/inventory";
import { jstDate } from "@/lib/domain/time";

function revalidate(id?: number) {
  revalidatePath("/admin/stocktake");
  if (id) revalidatePath(`/admin/stocktake/${id}`);
  revalidatePath("/admin/inventory", "layout");
  revalidatePath("/admin/reports/inventory");
}

/** 作業中の棚卸しがあれば再開、なければ新規に始める */
export async function startStocktake() {
  await requireAuth();
  const open = await db.query.stocktakes.findFirst({ where: eq(stocktakes.status, "open") });
  const id = open?.id ?? (await db.insert(stocktakes).values({ date: jstDate() }).returning({ id: stocktakes.id }))[0].id;
  if (!open) await audit("stocktake.start", { targetType: "stocktake", targetId: id, details: { date: jstDate() } });
  revalidate();
  redirect(`/admin/stocktake/${id}`);
}

async function assertOpen(stocktakeId: number) {
  const st = await db.query.stocktakes.findFirst({ where: eq(stocktakes.id, stocktakeId), columns: { status: true } });
  return st?.status === "open";
}

/** 実数を記録する。mode=add は既存のカウントに足す(同じ品が別の棚にある場合) */
export async function recordCount(
  stocktakeId: number,
  itemId: number,
  value: number,
  mode: "set" | "add" = "set",
): Promise<{ error: string } | { counted: number; expected: number }> {
  await requireAuth();
  if (!Number.isFinite(value) || value < 0) return { error: "0以上の数を入力してください" };
  if (!(await assertOpen(stocktakeId))) return { error: "この棚卸しは確定済みです" };
  const item = await db.query.inventoryItems.findFirst({ where: eq(inventoryItems.id, itemId), columns: { stock: true, name: true } });
  if (!item) return { error: "品目が見つかりません" };
  const prev = await db.query.stocktakeCounts.findFirst({
    where: and(eq(stocktakeCounts.stocktakeId, stocktakeId), eq(stocktakeCounts.itemId, itemId)),
  });
  const counted = Math.round(((mode === "add" ? (prev?.counted ?? 0) : 0) + value) * 100) / 100;
  const updatedAt = new Date().toISOString();
  await db
    .insert(stocktakeCounts)
    .values({ stocktakeId, itemId, expected: item.stock, counted, updatedAt })
    .onConflictDoUpdate({
      target: [stocktakeCounts.stocktakeId, stocktakeCounts.itemId],
      set: { counted, expected: item.stock, updatedAt },
    });
  await audit("stocktake.count", { targetType: "stocktake", targetId: stocktakeId, details: { itemId, name: item.name, mode, value, before: prev?.counted ?? null, counted, expected: item.stock } });
  revalidatePath(`/admin/stocktake/${stocktakeId}`);
  return { counted, expected: item.stock };
}

export async function removeCount(stocktakeId: number, itemId: number) {
  await requireAuth();
  if (!(await assertOpen(stocktakeId))) return;
  await db
    .delete(stocktakeCounts)
    .where(and(eq(stocktakeCounts.stocktakeId, stocktakeId), eq(stocktakeCounts.itemId, itemId)));
  await audit("stocktake.remove", { targetType: "stocktake", targetId: stocktakeId, details: { itemId } });
  revalidatePath(`/admin/stocktake/${stocktakeId}`);
}

/** 確定: 実数との差を「棚卸調整」として在庫に反映する */
export async function closeStocktake(id: number, zeroUncounted: boolean): Promise<{ error: string } | void> {
  await requireAuth();
  if (!(await assertOpen(id))) return { error: "この棚卸しは確定済みです" };
  const date = jstDate();
  const summary = { counted: 0, zeroed: 0, diffs: [] as { itemId: number; before: number; after: number }[] };
  await db.transaction(async (tx) => {
    const st = await tx.query.stocktakes.findFirst({ where: eq(stocktakes.id, id), with: { counts: true } });
    if (!st) return;
    if (zeroUncounted) {
      const counted = new Set(st.counts.map((c) => c.itemId));
      const items = await tx
        .select({ id: inventoryItems.id })
        .from(inventoryItems)
        .where(eq(inventoryItems.active, true));
      const missing = items.filter((i) => !counted.has(i.id));
      const now = new Date().toISOString();
      summary.zeroed = missing.length;
      for (const i of missing) {
        await tx.insert(stocktakeCounts).values({ stocktakeId: id, itemId: i.id, expected: 0, counted: 0, updatedAt: now });
        st.counts.push({ id: 0, stocktakeId: id, itemId: i.id, expected: 0, counted: 0, updatedAt: now });
      }
    }
    for (const c of st.counts) {
      // 数え終わってから確定までに仕入があっても正しくなるよう、確定時点の帳簿数と比べる
      const item = await tx.query.inventoryItems.findFirst({ where: eq(inventoryItems.id, c.itemId), columns: { stock: true } });
      if (!item) continue;
      await tx
        .update(stocktakeCounts)
        .set({ expected: item.stock })
        .where(and(eq(stocktakeCounts.stocktakeId, id), eq(stocktakeCounts.itemId, c.itemId)));
      await moveStock(tx, { itemId: c.itemId, quantity: c.counted - item.stock, kind: "stocktake", date, refId: id });
      summary.counted++;
      if (Math.abs(c.counted - item.stock) > 1e-9) summary.diffs.push({ itemId: c.itemId, before: item.stock, after: c.counted });
    }
    await tx.update(stocktakes).set({ status: "closed", date, closedAt: new Date().toISOString() }).where(eq(stocktakes.id, id));
  });
  await audit("stocktake.close", { targetType: "stocktake", targetId: id, details: { date, items: summary.counted, zeroUncounted, zeroed: summary.zeroed, changed: summary.diffs.length, diffs: summary.diffs.slice(0, 200) } });
  revalidate(id);
}

export async function deleteStocktake(id: number) {
  await requireAuth();
  if (!(await assertOpen(id))) return;
  await db.delete(stocktakes).where(eq(stocktakes.id, id));
  await audit("stocktake.delete", { targetType: "stocktake", targetId: id });
  revalidate();
  redirect("/admin/stocktake");
}
