"use server";

import { eq, inArray, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { customers, kartes, lineMessages, messageTasks, reservationPhotos, reservations, sales, smsMessages } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields, pickKeys } from "@/lib/domain/audit";
import { recordLineManual, sendLineToCustomer } from "@/lib/data/line-messages";
import { sendSmsToCustomer } from "@/lib/data/sms";
import { looksGarbled, mapCustomerRows, parseCsv } from "@/lib/domain/csv-import";
import { CustomerIndex, matchImportRow, nameFromProfile } from "@/lib/domain/customer-import";
import { fetchLineProfile, type LineProfileResult } from "@/lib/notify/line";
import { getBookingSettings } from "@/lib/settings";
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
    const before = await db.query.customers.findFirst({ where: eq(customers.id, customerId) });
    await db.update(customers).set(values).where(eq(customers.id, customerId));
    await audit("customer.update", { targetType: "customer", targetId: customerId, details: { name: values.name, changes: diffFields(before ? pickKeys(before, Object.keys(values)) : null, values) } });
  } else {
    const [c] = await db.insert(customers).values(values).returning({ id: customers.id });
    customerId = c.id;
    await audit("customer.create", { targetType: "customer", targetId: customerId, details: { name: values.name } });
  }
  revalidatePath("/admin/customers");
  revalidatePath(`/admin/customers/${customerId}`);
  redirect(`/admin/customers/${customerId}`);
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
    await tx.update(smsMessages).set({ customerId: intoId }).where(eq(smsMessages.customerId, fromId));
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
  await audit("customer.merge", { targetType: "customer", targetId: intoId, details: { from: { id: fromId, name: from.name }, into: { id: intoId, name: into.name } } });
  revalidatePath("/", "layout");
  redirect(`/admin/customers/${intoId}`);
}

export type LineSendState = { error?: string; ok?: boolean } | null;

/** 顧客詳細から公式 LINE で個別メッセージを送る */
export async function sendCustomLine(customerId: number, _: LineSendState, fd: FormData): Promise<LineSendState> {
  await requireAuth();
  const text = String(fd.get("text") ?? "").trim();
  if (!text) return { error: "メッセージを入力してください" };
  if (text.length > 5000) return { error: "メッセージは 5000 文字までです" };
  const r = await sendLineToCustomer(customerId, text, { kind: "custom" });
  await audit("customer.line_send", { targetType: "customer", targetId: customerId, details: { ok: r.ok, ...(r.ok ? {} : { error: r.error }), text: text.slice(0, 500) } });
  revalidatePath(`/admin/customers/${customerId}`);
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
  await audit("customer.line_chat", { targetType: "customer", targetId: customerId, details: { text: text.slice(0, 500) } });
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true };
}

/** 顧客詳細から SMSLINK で SMS を送る(SMS 機能がオン・接続設定済み・携帯番号ありのとき) */
export async function sendCustomSms(customerId: number, _: LineSendState, fd: FormData): Promise<LineSendState> {
  await requireAuth();
  const text = String(fd.get("text") ?? "").trim();
  if (!text) return { error: "メッセージを入力してください" };
  const r = await sendSmsToCustomer(customerId, text, { kind: "custom" });
  revalidatePath(`/admin/customers/${customerId}`);
  return r.ok ? { ok: true } : { error: r.error };
}

// ---- CSV インポート ----

export type CustomerImportState = {
  error?: string;
  created?: number;
  updated?: number;
  skipped?: number;
  /** LINE 公式アカウントの友だち情報の書き出しを取り込んだときの内訳 */
  line?: {
    linked: number; // 新しく LINE 連携した人数(新規 + 既存)
    already: number; // もともと連携済み
    conflicts: { line: number; name: string }[]; // 照合した顧客が別の LINE と連携済み
    rejected: { line: number; name: string }[]; // この公式アカウントの友だちとして確認できなかった
    unchecked: number; // LINE に確認できず、確認しないまま連携した
    checkError?: string;
  };
} | null;

const LINE_IMPORT_SOURCE = "LINE友だち(取り込み)";
const PROFILE_CONCURRENCY = 10;

/** ユーザーID をこの公式アカウントの友だちか確認する(同時に数件ずつ)。トークンが無ければ確認しない */
async function checkLineIds(ids: string[]): Promise<{ results: Map<string, LineProfileResult>; checked: boolean }> {
  const results = new Map<string, LineProfileResult>();
  const { messagingToken } = await getBookingSettings();
  if (!messagingToken || !ids.length) return { results, checked: false };
  const queue = [...new Set(ids)];
  await Promise.all(
    Array.from({ length: Math.min(PROFILE_CONCURRENCY, queue.length) }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) results.set(id, await fetchLineProfile(messagingToken, id));
    }),
  );
  return { results, checked: true };
}

/**
 * CSV から顧客を取り込む。LINE のユーザーID → 電話 → 名前の順に既存の顧客と照合し、同じ方なら空欄だけ補う。
 * LINE 公式アカウントの友だち情報の書き出しなら、ユーザーID で LINE 連携まで行う
 */
export async function importCustomersCsv(csvText: string): Promise<CustomerImportState> {
  await requireAuth();
  const { rows, errors } = mapCustomerRows(parseCsv(csvText));
  if (!rows.length) return { error: errors[0]?.message ?? "取り込める行がありません" };
  const existing = await db.select().from(customers);
  const idx = new CustomerIndex(existing);

  // まだ連携していないユーザーID だけ、この公式アカウントの友だちか確認する
  const lineRows = rows.filter((r) => r.value.lineUserId);
  const toCheck = lineRows.map((r) => r.value.lineUserId!).filter((id) => !idx.line(id));
  const { results: profiles, checked } = await checkLineIds(toCheck);
  const line: NonNullable<NonNullable<CustomerImportState>["line"]> = { linked: 0, already: 0, conflicts: [], rejected: [], unchecked: 0 };
  const failures = [...profiles.values()].filter((p) => !p.ok && !p.notFriend);
  if (failures.length) line.checkError = (failures[0] as { error: string }).error;

  let created = 0;
  let updated = 0;
  await db.transaction(async (tx) => {
    for (const { line: lineNo, value } of rows) {
      const r = { ...value };
      let displayName: string | null = null;
      if (r.lineUserId && !idx.line(r.lineUserId)) {
        const prof = profiles.get(r.lineUserId);
        if (prof && !prof.ok && prof.notFriend) {
          line.rejected.push({ line: lineNo, name: r.name });
          // お店が付けた名前が無い(LINE の表示名だけの)行は、確認できないので顧客も作らない
          if (r.name === r.lineName) continue;
          r.lineUserId = null;
          r.lineName = null;
        } else if (prof?.ok) {
          // 絵文字などは書き出しで「?」になっているので、LINE の正しい表示名を使う(お名前が表示名から作られたものなら、お名前も)
          displayName = prof.name;
          r.name = nameFromProfile(r.name, value.lineName, prof.name);
          r.lineName = prof.name ?? r.lineName;
        } else {
          line.unchecked += checked ? 1 : 0;
        }
      }
      const picture = r.lineUserId ? (profiles.get(r.lineUserId) as { picture?: string | null } | undefined)?.picture ?? null : null;
      const { hit, link } = matchImportRow(r, idx);
      if (link === "conflict") {
        line.conflicts.push({ line: lineNo, name: r.name });
        continue;
      }
      if (hit) {
        const patch: Partial<typeof customers.$inferInsert> = {};
        if (r.kana && !hit.kana) patch.kana = r.kana;
        if (r.phone && !hit.phone) patch.phone = r.phone;
        if (r.email && !hit.email) patch.email = r.email;
        if (r.birthday && !hit.birthday) patch.birthday = r.birthday;
        if (r.source && !hit.source) patch.source = r.source;
        if (r.notes && !hit.notes) patch.notes = r.notes;
        // 既存の顧客の名前が化けていれば、LINE の表示名で直す
        if (displayName) {
          const fixed = nameFromProfile(hit.name, hit.lineName, displayName);
          if (fixed !== hit.name && looksGarbled(hit.name)) patch.name = fixed;
        }
        if (link === "link") {
          patch.lineUserId = r.lineUserId;
          if (r.lineName) patch.lineName = r.lineName;
          if (picture) patch.linePictureUrl = picture;
          line.linked++;
        }
        if (link === "already") line.already++;
        if (Object.keys(patch).length) {
          await tx.update(customers).set(patch).where(eq(customers.id, hit.id));
          Object.assign(hit, patch);
          idx.add(hit);
          updated++;
        }
      } else {
        const [c] = await tx
          .insert(customers)
          .values({
            name: r.name,
            kana: r.kana,
            phone: r.phone,
            email: r.email,
            birthday: r.birthday,
            source: r.source ?? (r.lineUserId ? LINE_IMPORT_SOURCE : null),
            notes: r.notes,
            lineUserId: r.lineUserId,
            lineName: r.lineName,
            linePictureUrl: picture,
          })
          .returning();
        // 同じ CSV に同じ人が 2 行あっても 2 人にしない
        idx.add(c);
        if (c.lineUserId) line.linked++;
        created++;
      }
    }
  });
  await audit("customer.import", { targetType: "customer", details: { created, updated, skipped: errors.length } });
  revalidatePath("/admin/customers");
  return { created, updated, skipped: errors.length, ...(lineRows.length ? { line } : {}) };
}

export type RefreshLineState = { error?: string; updated?: number; renamed?: number; failed?: number; total?: number } | null;

const MAX_REFRESH = 3000;

/**
 * LINE 連携済みのお客様の表示名・アイコンを LINE から取り直す。
 * お名前が以前の LINE 表示名のまま、または化けている(絵文字が「?」になった等)なら、お名前も新しい表示名にする
 */
export async function refreshLineProfiles(): Promise<RefreshLineState> {
  await requireAuth();
  const { messagingToken } = await getBookingSettings();
  if (!messagingToken) return { error: "公式アカウントのアクセストークンが未設定です（設定 → LINE 連携）" };
  const list = (
    await db
      .select({ id: customers.id, name: customers.name, lineUserId: customers.lineUserId, lineName: customers.lineName, linePictureUrl: customers.linePictureUrl })
      .from(customers)
      .where(isNotNull(customers.lineUserId))
  ).slice(0, MAX_REFRESH);
  if (!list.length) return { updated: 0, renamed: 0, failed: 0, total: 0 };
  const { results } = await checkLineIds(list.map((c) => c.lineUserId!));
  let updated = 0;
  let renamed = 0;
  let failed = 0;
  for (const c of list) {
    const p = results.get(c.lineUserId!);
    if (!p?.ok) {
      failed++;
      continue;
    }
    const name = nameFromProfile(c.name, c.lineName, p.name);
    const patch: Partial<typeof customers.$inferInsert> = {};
    if (p.name && p.name !== c.lineName) patch.lineName = p.name;
    if (p.picture && p.picture !== c.linePictureUrl) patch.linePictureUrl = p.picture;
    if (name !== c.name) {
      patch.name = name;
      renamed++;
    }
    if (Object.keys(patch).length) {
      await db.update(customers).set(patch).where(eq(customers.id, c.id));
      updated++;
    }
  }
  await audit("customer.line_refresh", { targetType: "customer", details: { updated, renamed, failed, total: list.length } });
  revalidatePath("/admin/customers");
  return { updated, renamed, failed, total: list.length };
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
  await audit("customer.line_bulk", { targetType: "customer", details: { targets: ids.length, sent, failed: failed.length, text: text.slice(0, 500) } });
  revalidatePath("/admin/customers", "layout");
  return { sent, failed };
}
