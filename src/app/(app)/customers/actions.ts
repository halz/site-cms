"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { customers } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { isValidDate } from "@/lib/domain/time";

export type CustomerFormState = { error?: string } | null;

const opt = z
  .string()
  .trim()
  .transform((v) => v || null);

const CustomerInput = z.object({
  name: z.string().trim().min(1, "お名前を入力してください"),
  kana: opt,
  phone: opt,
  email: opt.refine((v) => !v || z.email().safeParse(v).success, "メールアドレスの形式が正しくありません"),
  birthday: opt.refine((v) => !v || isValidDate(v), "誕生日の形式が正しくありません"),
  source: opt,
  notes: opt,
});

export async function saveCustomer(id: number | null, _: CustomerFormState, fd: FormData): Promise<CustomerFormState> {
  await requireAuth();
  const parsed = CustomerInput.safeParse({
    name: fd.get("name") ?? "",
    kana: fd.get("kana") ?? "",
    phone: fd.get("phone") ?? "",
    email: fd.get("email") ?? "",
    birthday: fd.get("birthday") ?? "",
    source: fd.get("source") ?? "",
    notes: fd.get("notes") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const values = { ...parsed.data, allowContact: fd.get("allowContact") === "on" };

  let customerId = id;
  if (customerId) {
    await db.update(customers).set(values).where(eq(customers.id, customerId));
  } else {
    const [c] = await db.insert(customers).values(values).returning({ id: customers.id });
    customerId = c.id;
  }
  revalidatePath("/customers");
  revalidatePath(`/customers/${customerId}`);
  redirect(`/customers/${customerId}`);
}
