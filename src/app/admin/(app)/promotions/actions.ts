"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { promotionItems, promotions, saleItems } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { isValidDate } from "@/lib/domain/time";
import { invalidateLpInAction } from "@/lp/public";

export type PromotionFormState = { error?: string } | null;

const optDate = z
  .string()
  .trim()
  .transform((v) => v || null)
  .refine((v) => v == null || isValidDate(v), "日付の形式が正しくありません");

const PromotionInput = z.object({
  name: z.string().trim().min(1, "プロモーション名を入力してください"),
  setPrice: z.coerce.number().int().min(0, "セット価格を入力してください"),
  startDate: optDate,
  endDate: optDate,
  note: z
    .string()
    .trim()
    .transform((v) => v || null),
});

export async function savePromotion(id: number | null, _: PromotionFormState, fd: FormData): Promise<PromotionFormState> {
  await requireAuth();
  const parsed = PromotionInput.safeParse({
    name: fd.get("name") ?? "",
    setPrice: fd.get("setPrice") ?? "",
    startDate: fd.get("startDate") ?? "",
    endDate: fd.get("endDate") ?? "",
    note: fd.get("note") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const input = parsed.data;
  if (input.startDate && input.endDate && input.startDate > input.endDate) return { error: "期間の開始日が終了日より後になっています" };

  // slots: "slot_0" = [menuId, ...], "slot_1" = [...]
  const slotCount = Number(fd.get("slotCount") ?? 0);
  const slots = Array.from({ length: slotCount }, (_, i) => fd.getAll(`slot_${i}`).map(Number).filter(Boolean)).filter(
    (s) => s.length > 0,
  );
  if (slots.length < 2) return { error: "2つ以上の枠で対象メニューを選んでください（例: カット と カラー）" };

  const values = { ...input, active: fd.get("active") === "on" };
  const savedId = await db.transaction(async (tx) => {
    let promotionId = id;
    if (promotionId) {
      await tx.update(promotions).set(values).where(eq(promotions.id, promotionId));
      await tx.delete(promotionItems).where(eq(promotionItems.promotionId, promotionId));
    } else {
      const [p] = await tx.insert(promotions).values(values).returning({ id: promotions.id });
      promotionId = p.id;
    }
    await tx.insert(promotionItems).values(
      slots.flatMap((menuIds, slot) => [...new Set(menuIds)].map((menuId) => ({ promotionId: promotionId!, slot, menuId }))),
    );
    return promotionId;
  });
  await audit(id ? "promotion.update" : "promotion.create", { targetType: "promotion", targetId: savedId, details: { ...values, slots } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
  redirect("/admin/promotions");
}

export async function setPromotionActive(id: number, active: boolean) {
  await requireAuth();
  await db.update(promotions).set({ active }).where(eq(promotions.id, id));
  await audit("promotion.active", { targetType: "promotion", targetId: id, details: { active } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
}

/** 利用実績のあるプロモーションは売上の記録に残るため削除せず停止のみ */
export async function deletePromotion(id: number) {
  await requireAuth();
  const p = await db.query.promotions.findFirst({ where: eq(promotions.id, id), columns: { name: true } });
  const used = await db.query.saleItems.findFirst({ where: eq(saleItems.promotionId, id) });
  if (used) {
    await db.update(promotions).set({ active: false }).where(eq(promotions.id, id));
  } else {
    await db.transaction(async (tx) => {
      await tx.delete(promotionItems).where(eq(promotionItems.promotionId, id));
      await tx.delete(promotions).where(eq(promotions.id, id));
    });
  }
  await audit(used ? "promotion.active" : "promotion.delete", { targetType: "promotion", targetId: id, details: { name: p?.name, ...(used ? { active: false, reason: "利用実績があるため削除せず停止" } : {}) } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
  redirect("/admin/promotions");
}
