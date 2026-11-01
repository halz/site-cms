"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { staff } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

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
  if (id) await db.update(staff).set(values).where(eq(staff.id, id));
  else await db.insert(staff).values(values);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleStaff(id: number, active: boolean) {
  await requireAuth();
  await db.update(staff).set({ active }).where(eq(staff.id, id));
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
  revalidatePath("/", "layout");
}
