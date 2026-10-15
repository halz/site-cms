"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { scheduleBlocks } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { fetchBotInfo } from "@/lib/notify/line";
import { addDays, hmToMin, isValidDate } from "@/lib/domain/time";
import { getBookingSettings, saveBookingSettings } from "@/lib/settings";

export type BookingFormState = { error?: string; ok?: string } | null;

const RulesInput = z.object({
  leadHours: z.coerce.number().int().min(0, "受付締切は0時間以上").max(24 * 14),
  horizonDays: z.coerce.number().int().min(1, "受付期間は1日以上").max(365),
  cancelHours: z.coerce.number().int().min(0).max(24 * 14),
  intro: z.string().trim().max(1000),
  policy: z.string().trim().max(2000),
  pendingNote: z.string().trim().max(2000),
});

export async function saveBookingRules(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const parsed = RulesInput.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const s = await getBookingSettings();
  await saveBookingSettings({ ...s, ...parsed.data, enabled: fd.get("enabled") === "on" });
  revalidatePath("/settings/booking");
  revalidatePath("/book", "layout");
  return { ok: "保存しました" };
}

/** LINE ログインのチャネル情報。空欄の項目は変更しない(値は画面に返さない) */
export async function saveLineLogin(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const id = String(fd.get("lineChannelId") ?? "").trim();
  const secret = String(fd.get("lineChannelSecret") ?? "").trim();
  if (!id && !secret) return { error: "変更する項目を入力してください" };
  if (id && !/^\d{6,16}$/.test(id)) return { error: "チャネル ID は数字です（LINE Developers の「チャネル基本設定」）" };
  if (secret && !/^[0-9a-f]{32}$/i.test(secret)) return { error: "チャネルシークレットは 32 文字の英数字です" };
  const s = await getBookingSettings();
  await saveBookingSettings({ ...s, lineChannelId: id || s.lineChannelId, lineChannelSecret: secret || s.lineChannelSecret });
  revalidatePath("/settings/booking");
  return { ok: "保存しました" };
}

export async function clearLineLogin() {
  await requireAuth();
  const s = await getBookingSettings();
  await saveBookingSettings({ ...s, lineChannelId: null, lineChannelSecret: null });
  revalidatePath("/settings/booking");
}

export async function addScheduleBlock(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const date = String(fd.get("date") ?? "");
  const endDate = String(fd.get("endDate") ?? "") || date;
  if (!isValidDate(date) || !isValidDate(endDate) || endDate < date) return { error: "日付を正しく入力してください" };
  // 終日は 0:00〜24:00(後で営業時間を変えても終日のまま)
  let startMin = 0;
  let endMin = 24 * 60;
  if (fd.get("allDay") !== "on") {
    const s = hmToMin(String(fd.get("start") ?? ""));
    const e = hmToMin(String(fd.get("end") ?? ""));
    if (s == null || e == null || s >= e) return { error: "時間を正しく入力してください" };
    [startMin, endMin] = [s, e];
  }
  const note = String(fd.get("note") ?? "").trim().slice(0, 100) || null;
  const days: string[] = [];
  for (let d = date; d <= endDate && days.length < 62; d = addDays(d, 1)) days.push(d);
  await db.insert(scheduleBlocks).values(days.map((d) => ({ date: d, startMin, endMin, note })));
  revalidatePath("/settings/booking");
  revalidatePath("/reservations");
  return { ok: `${days.length}日分を追加しました` };
}

export async function deleteScheduleBlock(id: number) {
  await requireAuth();
  await db.delete(scheduleBlocks).where(eq(scheduleBlocks.id, id));
  revalidatePath("/settings/booking");
  revalidatePath("/reservations");
}

/** 公式アカウント(Messaging API)のチャネルアクセストークン。値は画面に返さない */
export async function saveMessagingToken(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const token = String(fd.get("messagingToken") ?? "").trim();
  if (!token) return { error: "アクセストークンを入力してください" };
  if (token.length < 100 || /\s/.test(token)) return { error: "チャネルアクセストークン（長期）を貼り付けてください" };
  const test = await fetchBotInfo(token);
  if (!test.ok) return { error: `保存できませんでした: ${test.error}` };
  const s = await getBookingSettings();
  await saveBookingSettings({ ...s, messagingToken: token });
  revalidatePath("/settings/booking");
  revalidatePath("/messages");
  return { ok: `保存しました（${test.name}）` };
}

export async function clearMessagingToken() {
  await requireAuth();
  const s = await getBookingSettings();
  await saveBookingSettings({ ...s, messagingToken: null });
  revalidatePath("/settings/booking");
  revalidatePath("/messages");
}
