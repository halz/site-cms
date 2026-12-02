"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { staff } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields, pickKeys } from "@/lib/domain/audit";
import { invalidateLpInAction } from "@/lp/public";

export type StaffState = { error?: string; ok?: boolean } | null;

const StaffInput = z.object({
  name: z.string().trim().min(1, "お名前を入力してください").max(30),
  role: z.string().trim().max(30).optional(),
  sortOrder: z.coerce.number().int().default(0),
});

export async function saveStaff(id: number | null, _: StaffState, fd: FormData): Promise<StaffState> {
  await requireAuth();
  const parsed = StaffInput.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const values = { name: parsed.data.name, role: parsed.data.role || null, sortOrder: parsed.data.sortOrder };
  if (id) {
    const before = await db.query.staff.findFirst({ where: eq(staff.id, id) });
    await db.update(staff).set(values).where(eq(staff.id, id));
    await audit("staff.update", { targetType: "staff", targetId: id, details: { name: values.name, changes: diffFields(pickKeys(before, Object.keys(values)), values) } });
  } else {
    const [row] = await db.insert(staff).values(values).returning({ id: staff.id });
    await audit("staff.create", { targetType: "staff", targetId: row.id, details: { name: values.name, role: values.role } });
  }
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleStaff(id: number, active: boolean) {
  await requireAuth();
  await db.update(staff).set({ active }).where(eq(staff.id, id));
  await audit("staff.active", { targetType: "staff", targetId: id, details: { active } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
}

export async function moveStaff(id: number, dir: -1 | 1) {
  await requireAuth();
  const list = await db.query.staff.findMany({ orderBy: (s, { asc }) => [asc(s.sortOrder), asc(s.id)] });
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  await db.transaction(async (tx) => {
    for (const [k, s] of list.entries()) {
      const order = k === i ? j : k === j ? i : k;
      await tx.update(staff).set({ sortOrder: order }).where(eq(staff.id, s.id));
    }
  });
  await audit("staff.move", { targetType: "staff", targetId: id, details: { name: list[i].name, direction: dir < 0 ? "上へ" : "下へ" } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
}
