"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { suppliers } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields, pickKeys } from "@/lib/domain/audit";

export type SupplierFormState = { error?: string } | null;

const opt = z
  .string()
  .trim()
  .transform((v) => v || null);

const SupplierInput = z.object({
  name: z.string().trim().min(1, "仕入先名を入力してください"),
  contactName: opt,
  phone: opt,
  email: opt.refine((v) => !v || z.email().safeParse(v).success, "メールアドレスの形式が正しくありません"),
  website: opt,
  address: opt,
  terms: opt,
  notes: opt,
});

export async function saveSupplier(id: number | null, _: SupplierFormState, fd: FormData): Promise<SupplierFormState> {
  await requireAuth();
  const parsed = SupplierInput.safeParse(
    Object.fromEntries(Object.keys(SupplierInput.shape).map((k) => [k, String(fd.get(k) ?? "")])),
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  let supplierId = id;
  if (supplierId) {
    const before = await db.query.suppliers.findFirst({ where: eq(suppliers.id, supplierId) });
    await db.update(suppliers).set(parsed.data).where(eq(suppliers.id, supplierId));
    await audit("supplier.update", { targetType: "supplier", targetId: supplierId, details: { name: parsed.data.name, changes: diffFields(pickKeys(before, Object.keys(parsed.data)), parsed.data) } });
  } else {
    [{ id: supplierId }] = await db.insert(suppliers).values(parsed.data).returning({ id: suppliers.id });
    await audit("supplier.create", { targetType: "supplier", targetId: supplierId, details: { name: parsed.data.name } });
  }
  revalidatePath("/admin/suppliers", "layout");
  revalidatePath("/admin/inventory", "layout");
  redirect(`/admin/suppliers/${supplierId}`);
}

/** 伝票画面から仕入先だけ先に作る */
export async function createSupplierQuick(name: string): Promise<{ id: number; name: string } | { error: string }> {
  await requireAuth();
  const v = name.trim();
  if (!v) return { error: "仕入先名を入力してください" };
  const [row] = await db.insert(suppliers).values({ name: v }).returning({ id: suppliers.id, name: suppliers.name });
  await audit("supplier.create", { targetType: "supplier", targetId: row.id, details: { name: v, quick: true } });
  revalidatePath("/admin/suppliers", "layout");
  return row;
}

export async function toggleSupplier(id: number, active: boolean) {
  await requireAuth();
  await db.update(suppliers).set({ active }).where(eq(suppliers.id, id));
  await audit("supplier.active", { targetType: "supplier", targetId: id, details: { active } });
  revalidatePath("/admin/suppliers", "layout");
}
