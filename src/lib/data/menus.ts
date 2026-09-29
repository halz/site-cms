import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { menus } from "@/db/schema";

export async function getActiveMenus() {
  return db.select().from(menus).where(eq(menus.active, true)).orderBy(asc(menus.sortOrder), asc(menus.id));
}

export async function getAllMenus() {
  return db.select().from(menus).orderBy(asc(menus.sortOrder), asc(menus.id));
}
