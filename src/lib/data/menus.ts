import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { menus } from "@/db/schema";

/**
 * 有効なメニュー(並び順)。サブスクメニューは加入中のお客様の予約でだけ使うので、既定では除く
 */
export async function getActiveMenus({ includeSubscription = false }: { includeSubscription?: boolean } = {}) {
  return db
    .select()
    .from(menus)
    .where(includeSubscription ? eq(menus.active, true) : and(eq(menus.active, true), eq(menus.isSubscription, false)))
    .orderBy(asc(menus.sortOrder), asc(menus.id));
}

export async function getAllMenus() {
  return db.select().from(menus).orderBy(asc(menus.sortOrder), asc(menus.id));
}
