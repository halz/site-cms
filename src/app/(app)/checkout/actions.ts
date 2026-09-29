"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { PAYMENT_METHODS, reservations, saleItems, sales, SALE_ITEM_KINDS } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { getPromoRules } from "@/lib/data/promotions";
import { applyPromotions } from "@/lib/domain/promotions";

export type CheckoutState = { error?: string } | null;

const Items = z
  .array(
    z.object({
      kind: z.enum(SALE_ITEM_KINDS),
      name: z.string().trim().min(1, "品目名を入力してください"),
      amount: z.number().int(),
      menuId: z.number().int().positive().nullable().optional(),
    }),
  )
  .min(1, "明細がありません");

export async function checkout(reservationId: number, _: CheckoutState, fd: FormData): Promise<CheckoutState> {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), with: { sale: true } });
  if (!r) return { error: "予約が見つかりません" };
  if (r.sale) return { error: "この予約はすでに会計済みです" };

  const payment = z.enum(PAYMENT_METHODS).safeParse(fd.get("paymentMethod"));
  if (!payment.success) return { error: "支払方法を選んでください" };

  let rawItems: unknown;
  try {
    rawItems = JSON.parse(String(fd.get("items") ?? "[]"));
  } catch {
    return { error: "明細の形式が正しくありません" };
  }
  const items = Items.safeParse(rawItems);
  if (!items.success) return { error: items.error.issues[0].message };

  // 割引は必ずマイナス、施術・物販はプラスで保存
  const normalized: Omit<typeof saleItems.$inferInsert, "saleId" | "id">[] = items.data.map((i) => ({
    kind: i.kind,
    name: i.name,
    amount: i.kind === "discount" ? -Math.abs(i.amount) : Math.abs(i.amount),
    menuId: i.kind === "service" ? (i.menuId ?? null) : null,
  }));

  // セット割はサーバー側で再計算して割引行を追加する(画面の表示と同じロジック)
  let excluded: number[] = [];
  try {
    excluded = z.array(z.number().int()).parse(JSON.parse(String(fd.get("excludedPromotions") ?? "[]")));
  } catch {
    excluded = [];
  }
  const applied = applyPromotions(
    normalized.map((i, key) => ({ key, menuId: i.kind === "service" ? (i.menuId ?? null) : null, amount: i.amount })),
    await getPromoRules(),
    r.date,
    excluded,
  );
  for (const a of applied) {
    normalized.push({ kind: "discount", name: `セット割: ${a.name}`, amount: -a.saving, menuId: null, promotionId: a.promotionId });
  }
  const total = normalized.reduce((a, i) => a + i.amount, 0);
  if (total < 0) return { error: "合計がマイナスになっています" };

  await db.transaction(async (tx) => {
    const [sale] = await tx
      .insert(sales)
      .values({ reservationId, customerId: r.customerId, date: r.date, paymentMethod: payment.data, total })
      .returning({ id: sales.id });
    await tx.insert(saleItems).values(normalized.map((i) => ({ ...i, saleId: sale.id })));
    await tx.update(reservations).set({ status: "done" }).where(eq(reservations.id, reservationId));
  });

  revalidatePath("/", "layout");
  redirect(`/reservations/${reservationId}?paid=1`);
}

/** 会計の取り消し(打ち間違いの修正用)。予約は「施術中」に戻る */
export async function voidCheckout(reservationId: number) {
  await requireAuth();
  const sale = await db.query.sales.findFirst({ where: eq(sales.reservationId, reservationId) });
  if (!sale) return;
  await db.transaction(async (tx) => {
    await tx.delete(saleItems).where(eq(saleItems.saleId, sale.id));
    await tx.delete(sales).where(eq(sales.id, sale.id));
    await tx.update(reservations).set({ status: "in_service" }).where(eq(reservations.id, reservationId));
  });
  revalidatePath("/", "layout");
}
