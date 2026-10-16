"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { customers, kartes, lineMessages, messageTasks, reservationPhotos, reservations, sales } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { recordLineManual, sendLineToCustomer } from "@/lib/data/line-messages";
import { mapCustomerRows, parseCsv } from "@/lib/domain/csv-import";
import { normalizeName } from "@/lib/domain/inventory";
import { renderTemplate } from "@/lib/domain/template";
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
    await tx.update(reservationPhotos).set({ customerId: intoId }).where(eq(reservationPhotos.customerId, fromId));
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

/** 顧客詳細から、公式アカウントのチャットで送ったメッセージを記録する(送信はオーナーがチャット画面で行う) */
export async function recordCustomLineChat(customerId: number, _: LineSendState, fd: FormData): Promise<LineSendState> {
  await requireAuth();
  const text = String(fd.get("text") ?? "").trim();
  if (!text) return { error: "メッセージを入力してください" };
  if (text.length > 5000) return { error: "メッセージは 5000 文字までです" };
  const c = await db.query.customers.findFirst({ where: eq(customers.id, customerId), columns: { id: true, lineUserId: true } });
  if (!c?.lineUserId) return { error: "このお客様は LINE と連携していません" };
  await recordLineManual(customerId, text, { kind: "custom" });
  revalidatePath(`/customers/${customerId}`);
  return { ok: true };
}

// ---- CSV インポート ----

export type CustomerImportState = { error?: string; created?: number; updated?: number; skipped?: number } | null;

const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

/**
 * 顧客 CSV を取り込む。電話番号(数字だけで比較)→ 名前がちょうど 1 人一致 の順で既存の顧客を探し、
 * 一致したら空欄だけ補完、いなければ新規登録する
 */
export async function importCustomersCsv(csvText: string): Promise<CustomerImportState> {
  await requireAuth();
  const { rows, errors } = mapCustomerRows(parseCsv(csvText));
  if (!rows.length) return { error: errors[0]?.message ?? "取り込める行がありません" };
  const existing = await db.select().from(customers);
  const byPhone = new Map(existing.filter((c) => digits(c.phone)).map((c) => [digits(c.phone), c]));
  const byName = new Map<string, (typeof existing)[number][]>();
  for (const c of existing) {
    const k = normalizeName(c.name);
    byName.set(k, [...(byName.get(k) ?? []), c]);
  }
  let created = 0;
  let updated = 0;
  await db.transaction(async (tx) => {
    for (const { value: r } of rows) {
      const phone = digits(r.phone);
      const sameName = byName.get(normalizeName(r.name)) ?? [];
      const hit = (phone && byPhone.get(phone)) || (sameName.length === 1 ? sameName[0] : undefined);
      if (hit) {
        const patch: Partial<typeof customers.$inferInsert> = {};
        if (r.kana && !hit.kana) patch.kana = r.kana;
        if (r.phone && !hit.phone) patch.phone = r.phone;
        if (r.email && !hit.email) patch.email = r.email;
        if (r.birthday && !hit.birthday) patch.birthday = r.birthday;
        if (r.source && !hit.source) patch.source = r.source;
        if (r.notes && !hit.notes) patch.notes = r.notes;
        if (Object.keys(patch).length) {
          await tx.update(customers).set(patch).where(eq(customers.id, hit.id));
          Object.assign(hit, patch);
          updated++;
        }
      } else {
        const [c] = await tx.insert(customers).values(r).returning();
        // 同じ CSV に同じ人が 2 行あっても 2 人にしない
        if (digits(c.phone)) byPhone.set(digits(c.phone), c);
        byName.set(normalizeName(c.name), [...(byName.get(normalizeName(c.name)) ?? []), c]);
        created++;
      }
    }
  });
  revalidatePath("/customers");
  return { created, updated, skipped: errors.length };
}

export type BulkLineState = { error?: string; sent?: number; failed?: { name: string; error: string }[] } | null;

const MAX_BULK = 200;

/** 顧客一覧で選んだお客様に、同じ文面を公式 LINE で送る({name} はお客様の名前に置き換え) */
export async function sendBulkLine(_: BulkLineState, fd: FormData): Promise<BulkLineState> {
  await requireAuth();
  const ids = [...new Set(fd.getAll("ids").map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const text = String(fd.get("text") ?? "").trim();
  if (!ids.length) return { error: "送る相手を選んでください" };
  if (!text) return { error: "文面を入力してください" };
  if (text.length > 5000) return { error: "文面は 5000 文字までです" };
  if (ids.length > MAX_BULK) return { error: `一度に送れるのは ${MAX_BULK} 人までです` };
  const list = await db.select({ id: customers.id, name: customers.name }).from(customers).where(inArray(customers.id, ids));
  let sent = 0;
  const failed: { name: string; error: string }[] = [];
  for (const c of list) {
    const r = await sendLineToCustomer(c.id, renderTemplate(text, { name: c.name }), { kind: "custom" });
    if (r.ok) sent++;
    else failed.push({ name: c.name, error: r.error ?? "送信に失敗しました" });
  }
  revalidatePath("/customers", "layout");
  return { sent, failed };
}
