"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { scheduleBlocks } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields } from "@/lib/domain/audit";
import { fetchBotInfo } from "@/lib/notify/line";
import { isAllowedChatUrl, isLiffId } from "@/lib/domain/line-chat";
import { DEFAULT_QUESTIONS, MAX_QUESTIONS, normalizeQuestions, type Question } from "@/lib/domain/booking-form";
import { addDays, hmToMin, isValidDate } from "@/lib/domain/time";
import { type BookingSettings, getBookingSettings, saveBookingSettings } from "@/lib/settings";
import { invalidateLpInAction } from "@/lp/public";

/** Web 予約・LINE の設定を保存し、変わった項目を監査ログに残す(トークン・シークレットの値は残さない) */
async function saveBookingWithAudit(action: string, before: BookingSettings, after: BookingSettings) {
  await saveBookingSettings(after);
  await audit(action, { targetType: "settings", details: { changes: diffFields(before, after) } });
}

export type BookingFormState = { error?: string; ok?: string } | null;

const RulesInput = z.object({
  leadHours: z.coerce.number().int().min(0, "受付締切は0時間以上").max(24 * 14),
  horizonDays: z.coerce.number().int().min(1, "受付期間は1日以上").max(365),
  cancelHours: z.coerce.number().int().min(0).max(24 * 14),
  intro: z.string().trim().max(1000),
  policy: z.string().trim().max(2000),
  pendingNote: z.string().trim().max(2000),
  subscriptionCancelNotice: z.string().trim().min(1, "サブスクのキャンセル時の文言を入力してください").max(2000),
});

export async function saveBookingRules(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const parsed = RulesInput.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const s = await getBookingSettings();
  await saveBookingWithAudit("settings.booking", s, { ...s, ...parsed.data, enabled: fd.get("enabled") === "on", sameDayByPhone: fd.get("sameDayByPhone") === "on" });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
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
  await saveBookingWithAudit("settings.line_login", s, { ...s, lineChannelId: id || s.lineChannelId, lineChannelSecret: secret || s.lineChannelSecret });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
  return { ok: "保存しました" };
}

export async function clearLineLogin() {
  await requireAuth();
  const s = await getBookingSettings();
  await saveBookingWithAudit("settings.line_login_clear", s, { ...s, lineChannelId: null, lineChannelSecret: null });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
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
  await audit("settings.block_add", { targetType: "settings", details: { from: date, to: endDate, days: days.length, start: startMin, end: endMin, note } });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
  revalidatePath("/admin/reservations");
  return { ok: `${days.length}日分を追加しました` };
}

export async function deleteScheduleBlock(id: number) {
  await requireAuth();
  const b = await db.query.scheduleBlocks.findFirst({ where: eq(scheduleBlocks.id, id) });
  await db.delete(scheduleBlocks).where(eq(scheduleBlocks.id, id));
  if (b) await audit("settings.block_delete", { targetType: "settings", targetId: id, details: { date: b.date, start: b.startMin, end: b.endMin, note: b.note } });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
  revalidatePath("/admin/reservations");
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
  await saveBookingWithAudit("settings.messaging_token", s, { ...s, messagingToken: token, lineBasicId: test.basicId ?? s.lineBasicId, lineBotName: test.name || s.lineBotName });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
  revalidatePath("/admin/messages");
  return { ok: `保存しました（${test.name}）` };
}

export async function clearMessagingToken() {
  await requireAuth();
  const s = await getBookingSettings();
  await saveBookingWithAudit("settings.messaging_token_clear", s, { ...s, messagingToken: null });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
  revalidatePath("/admin/messages");
}

/** お知らせの送り方(チャットで手動返信 / Push で自動送信)と、チャット画面 URL の上書き */
export async function saveNoticeMode(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const noticeMode = fd.get("noticeMode") === "push" ? "push" : "manual";
  const url = String(fd.get("lineChatUrl") ?? "").trim();
  if (url && !isAllowedChatUrl(url)) return { error: "チャット画面の URL は https://chat.line.biz/ または https://manager.line.biz/ で始まるものを入れてください" };
  const basicId = String(fd.get("lineBasicId") ?? "").trim();
  if (basicId && !/^@?[\w.-]{1,40}$/.test(basicId)) return { error: "ベーシック ID は @ から始まる英数字です（例: @abc1234）" };
  const s = await getBookingSettings();
  if (noticeMode === "push" && !s.messagingToken) return { error: "自動送信にはアクセストークンの設定が必要です" };
  const requestNotice = fd.get("requestNotice") === "on";
  if (requestNotice && !s.messagingToken) return { error: "受付のお知らせの Push にはアクセストークンの設定が必要です" };
  await saveBookingWithAudit("settings.notice_mode", s, { ...s, noticeMode, requestNotice, lineChatUrl: url || null, lineBasicId: basicId ? (basicId.startsWith("@") ? basicId : `@${basicId}`) : s.lineBasicId });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
  revalidatePath("/", "layout");
  return { ok: "保存しました" };
}

/** 事前アンケート(カウンセリングシート)の質問を保存する。画面側で組み立てた JSON を検証して正規化 */
export async function saveQuestions(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("questions") ?? "[]"));
  } catch {
    return { error: "質問の形式が正しくありません" };
  }
  if (!Array.isArray(raw)) return { error: "質問の形式が正しくありません" };
  if (raw.length > MAX_QUESTIONS) return { error: `質問は ${MAX_QUESTIONS} 個までです` };
  // 正規化で落ちた質問があれば、どれが問題かを伝える(質問文が空、選択式なのに選択肢が無い)
  for (const [i, q] of (raw as Partial<Question>[]).entries()) {
    const label = typeof q?.label === "string" ? q.label.trim() : "";
    if (!label) return { error: `${i + 1} 番目の質問文を入力してください` };
    if (q.type !== "text" && !(Array.isArray(q.options) && q.options.some((o) => typeof o === "string" && o.trim()))) return { error: `「${label}」に選択肢を入れてください` };
  }
  const questions = normalizeQuestions(raw);
  const s = await getBookingSettings();
  await saveBookingWithAudit("settings.questions", s, { ...s, questions });
  revalidatePath("/admin/settings/booking", "layout");
  revalidatePath("/book", "layout");
  return { ok: "保存しました" };
}

export async function resetQuestions() {
  await requireAuth();
  const s = await getBookingSettings();
  await saveBookingWithAudit("settings.questions_reset", s, { ...s, questions: DEFAULT_QUESTIONS });
  revalidatePath("/admin/settings/booking", "layout");
  revalidatePath("/book", "layout");
}

/** LINE の中で予約ページを開く LIFF アプリの ID(LINE ログインチャネルに作る)。空で保存すると解除 */
export async function saveLiff(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const liffId = String(fd.get("liffId") ?? "").trim();
  if (liffId && !isLiffId(liffId)) return { error: "LIFF ID は「数字-英数字」の形式です（例: 1234567890-AbCdEfGh）" };
  const s = await getBookingSettings();
  await saveBookingWithAudit("settings.liff", s, { ...s, liffId: liffId || null });
  revalidatePath("/admin/settings/booking");
  revalidatePath("/admin/settings/line");
  revalidatePath("/book", "layout");
  return { ok: liffId ? "保存しました" : "LIFF を解除しました" };
}

/** チャットで手動返信する機能のオン・オフ。オフにするとお知らせは Push に戻る */
export async function saveChatModule(_: BookingFormState, fd: FormData): Promise<BookingFormState> {
  await requireAuth();
  const chatReply = fd.get("chatReply") === "on";
  const s = await getBookingSettings();
  await saveBookingWithAudit("settings.chat_module", s, { ...s, chatReply, noticeMode: chatReply ? s.noticeMode : "push" });
  revalidatePath("/admin/settings/line");
  revalidatePath("/", "layout");
  return { ok: chatReply ? "チャット返信をオンにしました" : "チャット返信をオフにしました（お知らせは Push で送ります）" };
}
