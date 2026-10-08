"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { customers, kartes, lineMessages, messageTasks, reservations, sales } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { sendLineToCustomer } from "@/lib/data/line-messages";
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

/**
 * LINE ログインで新しく登録された顧客を、以前から登録していた同じ方(intoId)にまとめる。
 * 予約・カルテ・会計・連絡はすべて intoId に移し、LINE のつながりも移す。顧客情報は空欄だけ補う
 */
export async function mergeCustomer(fromId: number, fd: FormData) {
  await requireAuth();
  const intoId = Number(fd.get("intoId"));
  if (!intoId || intoId === fromId) return;
  const [from, into] = await Promise.all([
    db.query.customers.findFirst({ where: eq(customers.id, fromId) }),
    db.query.customers.findFirst({ where: eq(customers.id, intoId) }),
  ]);
  if (!from || !into || (from.lineUserId && into.lineUserId)) return;
  await db.transaction(async (tx) => {
    await tx.update(reservations).set({ customerId: intoId }).where(eq(reservations.customerId, fromId));
    await tx.update(kartes).set({ customerId: intoId }).where(eq(kartes.customerId, fromId));
    await tx.update(sales).set({ customerId: intoId }).where(eq(sales.customerId, fromId));
    await tx.update(messageTasks).set({ customerId: intoId }).where(eq(messageTasks.customerId, fromId));
    await tx.update(lineMessages).set({ customerId: intoId }).where(eq(lineMessages.customerId, fromId));
    // unique 制約があるので、先に元の顧客から LINE を外す
    await tx.update(customers).set({ lineUserId: null }).where(eq(customers.id, fromId));
    await tx
      .update(customers)
      .set({
        lineUserId: into.lineUserId ?? from.lineUserId,
        lineName: into.lineName ?? from.lineName,
        linePictureUrl: into.linePictureUrl ?? from.linePictureUrl,
        kana: into.kana ?? from.kana,
        phone: into.phone ?? from.phone,
        email: into.email ?? from.email,
        birthday: into.birthday ?? from.birthday,
      })
      .where(eq(customers.id, intoId));
    await tx.delete(customers).where(eq(customers.id, fromId));
  });
  revalidatePath("/", "layout");
  redirect(`/customers/${intoId}`);
}

export type LineSendState = { error?: string; ok?: boolean } | null;

/** 顧客詳細から公式 LINE で個別メッセージを送る */
export async function sendCustomLine(customerId: number, _: LineSendState, fd: FormData): Promise<LineSendState> {
  await requireAuth();
  const text = String(fd.get("text") ?? "").trim();
  if (!text) return { error: "メッセージを入力してください" };
  if (text.length > 5000) return { error: "メッセージは 5000 文字までです" };
  const r = await sendLineToCustomer(customerId, text, { kind: "custom" });
  revalidatePath(`/customers/${customerId}`);
  return r.ok ? { ok: true } : { error: r.error };
}
