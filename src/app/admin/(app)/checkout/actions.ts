"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { inventoryItems, menus, PAYMENT_METHODS, reservations, saleItems, sales, SALE_ITEM_KINDS } from "@/db/schema";
import { auditActor, canEditSale, canVoidSale, requireAuth } from "@/lib/auth";
import { logAudit, type SaleSnapshot } from "@/lib/data/audit";
import { discardPendingReminder } from "@/lib/data/messages";
import { getPromoRules } from "@/lib/data/promotions";
import { resolveDiscounts } from "@/lib/domain/checkout";
import { applyPromotions } from "@/lib/domain/promotions";
import { parseVoidNext } from "@/lib/domain/sales-history";

export type CheckoutState = { error?: string } | null;

const Items = z
  .array(
    z.object({
      kind: z.enum(SALE_ITEM_KINDS),
      name: z.string().trim(),
      amount: z.number().int(),
      menuId: z.number().int().positive().nullable().optional(),
      mode: z.enum(["yen", "percent"]).optional(),
      rate: z.number().optional(),
      // 物販: 店販品から選んだときの品目 ID(割引対象外の判定に使う)
      productId: z.number().int().positive().nullable().optional(),
      // 割引対象外(画面からの値。サーバーでもメニュー・品目から判定して足し合わせる)
      exempt: z.boolean().optional(),
    }),
  )
  .min(1, "明細がありません");

type SaleRow = Omit<typeof saleItems.$inferInsert, "saleId" | "id">;

/**
 * 画面から送られた明細を確定する: 品目名チェック → セット割をサーバーで再計算 → 割引(円 / %)を計算。
 * 会計の作成と修正で共通
 */
async function buildSale(fd: FormData, date: string): Promise<{ error: string } | { rows: SaleRow[]; total: number; paymentMethod: (typeof PAYMENT_METHODS)[number] }> {
  const payment = z.enum(PAYMENT_METHODS).safeParse(fd.get("paymentMethod"));
  if (!payment.success) return { error: "支払方法を選んでください" };
  let rawItems: unknown;
  try {
    rawItems = JSON.parse(String(fd.get("items") ?? "[]"));
  } catch {
    return { error: "明細の形式が正しくありません" };
  }
  const parsed = Items.safeParse(rawItems);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data.some((i) => i.kind !== "discount" && !i.name)) return { error: "品目名を入力してください" };

  let excluded: number[] = [];
  try {
    excluded = z.array(z.number().int()).parse(JSON.parse(String(fd.get("excludedPromotions") ?? "[]")));
  } catch {
    excluded = [];
  }
  // 割引対象外: メニュー・店販品の設定から判定する(画面の値とは OR。対象外は割引を減らす方向にしか効かない)
  const menuIds = [...new Set(parsed.data.map((i) => (i.kind === "service" ? i.menuId : null)).filter((x): x is number => x != null))];
  const productIds = [...new Set(parsed.data.map((i) => (i.kind === "product" ? i.productId : null)).filter((x): x is number => x != null))];
  const [exemptMenus, exemptItems] = await Promise.all([
    menuIds.length ? db.select({ id: menus.id }).from(menus).where(and(inArray(menus.id, menuIds), eq(menus.discountExempt, true))) : [],
    productIds.length ? db.select({ id: inventoryItems.id }).from(inventoryItems).where(and(inArray(inventoryItems.id, productIds), eq(inventoryItems.discountExempt, true))) : [],
  ]);
  const exemptMenuIds = new Set(exemptMenus.map((m) => m.id));
  const exemptItemIds = new Set(exemptItems.map((m) => m.id));
  const draft = parsed.data.map((i) => ({
    ...i,
    exempt:
      i.kind !== "discount" &&
      (Boolean(i.exempt) || (i.kind === "service" && i.menuId != null && exemptMenuIds.has(i.menuId)) || (i.kind === "product" && i.productId != null && exemptItemIds.has(i.productId))),
  }));

  // セット割は施術・物販だけを見て計算(割引行は対象外)
  const base = draft.filter((i) => i.kind !== "discount");
  const applied = applyPromotions(
    base.map((i, key) => ({ key, menuId: i.kind === "service" ? (i.menuId ?? null) : null, amount: Math.abs(i.amount) })),
    await getPromoRules(),
    date,
    excluded,
  );
  const setSaving = applied.reduce((a, p) => a + p.saving, 0);
  const resolved = resolveDiscounts(draft, setSaving);
  if (resolved.error) return { error: resolved.error };

  const rows: SaleRow[] = resolved.items.map((i) => ({ ...i, promotionId: null }));
  for (const a of applied) rows.push({ kind: "discount", name: `セット割: ${a.name}`, amount: -a.saving, menuId: null, promotionId: a.promotionId, discountExempt: false });
  const total = rows.reduce((a, i) => a + i.amount, 0);
  if (total < 0) return { error: "合計がマイナスになっています" };
  return { rows, total, paymentMethod: payment.data };
}

const snapshot = (s: { paymentMethod: string; total: number; items: { kind: string; name: string; amount: number }[] }): SaleSnapshot => ({
  paymentMethod: s.paymentMethod,
  total: s.total,
  items: s.items.map((i) => ({ kind: i.kind, name: i.name, amount: i.amount })),
});

/** 戻り先は会計履歴の画面だけ許す(外部 URL へのリダイレクトを防ぐ) */
const isSalesPath = (p: string) => /^\/sales(\?|$)/.test(p);

const reasonOf = (fd: FormData) => String(fd.get("reason") ?? "").trim().slice(0, 200) || null;

export async function checkout(reservationId: number, _: CheckoutState, fd: FormData): Promise<CheckoutState> {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), with: { sale: true } });
  if (!r) return { error: "予約が見つかりません" };
  if (r.sale) return { error: "この予約はすでに会計済みです" };
  const built = await buildSale(fd, r.date);
  if ("error" in built) return { error: built.error };

  const actor = await auditActor();
  await db.transaction(async (tx) => {
    const [sale] = await tx
      .insert(sales)
      .values({ reservationId, customerId: r.customerId, date: r.date, paymentMethod: built.paymentMethod, total: built.total })
      .returning({ id: sales.id });
    await tx.insert(saleItems).values(built.rows.map((i) => ({ ...i, saleId: sale.id })));
    await tx.update(reservations).set({ status: "done" }).where(eq(reservations.id, reservationId));
    await logAudit(
      { actor, action: "sale.create", targetType: "reservation", targetId: reservationId, details: { after: snapshot({ ...built, items: built.rows }) } },
      tx,
    );
  });

  revalidatePath("/", "layout");
  redirect(`/admin/reservations/${reservationId}?paid=1`);
}

/** 会計後の修正: 明細・支払方法・合計を差し替え、変更前後を履歴に残す */
export async function updateSale(reservationId: number, _: CheckoutState, fd: FormData): Promise<CheckoutState> {
  await requireAuth();
  // 会計の修正は Godmode か、設定 → 権限でスタッフに許可したときだけ
  if (!(await canEditSale())) return { error: "会計の修正は許可されていません（オーナーが設定 → 権限で許可できます）" };
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), with: { sale: { with: { items: true } } } });
  if (!r?.sale) return { error: "この予約の会計が見つかりません" };
  const built = await buildSale(fd, r.date);
  if ("error" in built) return { error: built.error };
  const sale = r.sale;
  const before = snapshot(sale);
  const after = snapshot({ ...built, items: built.rows });
  if (JSON.stringify(before) === JSON.stringify(after)) return { error: "変更がありません" };

  const actor = await auditActor();
  await db.transaction(async (tx) => {
    await tx.update(sales).set({ paymentMethod: built.paymentMethod, total: built.total }).where(eq(sales.id, sale.id));
    await tx.delete(saleItems).where(eq(saleItems.saleId, sale.id));
    await tx.insert(saleItems).values(built.rows.map((i) => ({ ...i, saleId: sale.id })));
    await logAudit({ actor, action: "sale.update", targetType: "reservation", targetId: reservationId, details: { before, after, reason: reasonOf(fd) } }, tx);
  });
  revalidatePath("/", "layout");
  // 会計履歴から開いたときは会計履歴(のモーダル)へ戻る
  const back = String(fd.get("returnTo") ?? "");
  redirect(isSalesPath(back) ? back : `/admin/reservations/${reservationId}?saleUpdated=1`);
}

/**
 * 会計の削除(打ち間違いなど)。削除した明細は履歴に残る。
 * 予約は選んだ状態にする: 施術中(会計し直す・既定) / 来店済み / キャンセル / 無断キャンセル
 */
export async function voidCheckout(reservationId: number, fd?: FormData) {
  // 会計の削除は Godmode か、設定 → 権限でスタッフに許可したときだけ
  await requireAuth();
  if (!(await canVoidSale())) throw new Error("会計の削除は許可されていません（オーナーが設定 → 権限で許可できます）");
  const sale = await db.query.sales.findFirst({ where: eq(sales.reservationId, reservationId), with: { items: true } });
  if (!sale) return;
  const nextStatus = parseVoidNext(fd?.get("nextStatus"));
  const actor = await auditActor();
  await db.transaction(async (tx) => {
    await tx.delete(saleItems).where(eq(saleItems.saleId, sale.id));
    await tx.delete(sales).where(eq(sales.id, sale.id));
    await tx.update(reservations).set({ status: nextStatus }).where(eq(reservations.id, reservationId));
    await logAudit(
      {
        actor,
        action: "sale.void",
        targetType: "reservation",
        targetId: reservationId,
        details: { before: snapshot(sale), reason: fd ? reasonOf(fd) : null, nextStatus },
      },
      tx,
    );
  });
  // キャンセル扱いにしたら、送信待ちのリマインドも取り下げる
  if (nextStatus === "cancelled" || nextStatus === "no_show") await discardPendingReminder(reservationId);
  revalidatePath("/", "layout");
}
