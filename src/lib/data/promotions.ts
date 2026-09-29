import "server-only";
import { asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { promotions, saleItems } from "@/db/schema";
import type { PromoRule } from "@/lib/domain/promotions";

export async function getPromotions() {
  const [list, usage] = await Promise.all([
    db.query.promotions.findMany({
      orderBy: [desc(promotions.active), asc(promotions.id)],
      with: { items: { with: { menu: true } } },
    }),
    db
      .select({ promotionId: saleItems.promotionId, uses: sql<number>`count(*)`, saving: sql<number>`-sum(${saleItems.amount})` })
      .from(saleItems)
      .where(isNotNull(saleItems.promotionId))
      .groupBy(saleItems.promotionId),
  ]);
  const usageMap = new Map(usage.map((u) => [u.promotionId, u]));
  return list.map((p) => ({ ...p, uses: usageMap.get(p.id)?.uses ?? 0, totalSaving: usageMap.get(p.id)?.saving ?? 0 }));
}
export type PromotionWithItems = Awaited<ReturnType<typeof getPromotions>>[number];

export async function getPromotion(id: number) {
  return db.query.promotions.findFirst({ where: eq(promotions.id, id), with: { items: true } });
}

export function toRule(p: { id: number; name: string; setPrice: number; startDate: string | null; endDate: string | null; active: boolean; items: { slot: number; menuId: number }[] }): PromoRule {
  const slotCount = Math.max(0, ...p.items.map((i) => i.slot + 1));
  const slots = Array.from({ length: slotCount }, (_, s) => p.items.filter((i) => i.slot === s).map((i) => i.menuId));
  return { id: p.id, name: p.name, setPrice: p.setPrice, startDate: p.startDate, endDate: p.endDate, active: p.active, slots: slots.filter((s) => s.length) };
}

/** 会計・予約画面で使う、有効なプロモーションのルール */
export async function getPromoRules(): Promise<PromoRule[]> {
  const list = await db.query.promotions.findMany({ where: eq(promotions.active, true), with: { items: true } });
  return list.map(toRule);
}
