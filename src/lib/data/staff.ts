import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staff } from "@/db/schema";

export async function listStaff(onlyActive = true) {
  return db.query.staff.findMany({ where: onlyActive ? eq(staff.active, true) : undefined, orderBy: [asc(staff.sortOrder), asc(staff.id)] });
}
export type Staff = Awaited<ReturnType<typeof listStaff>>[number];

/** 担当ごとのレーン表示や担当選択を出すのは、有効なスタッフが 2 人以上のとき */
export function staffLanesEnabled(list: { id: number }[]): boolean {
  return list.length >= 2;
}
