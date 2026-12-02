"use server";

import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { customers, kartes, LINE_MESSAGE_KINDS, type LineMessageKind, menus, messageTasks, RESERVATION_CHANNELS, reservationMenus, reservations, sales } from "@/db/schema";
import { audit, logAudit } from "@/lib/data/audit";
import { getCheckin, linkCheckin } from "@/lib/data/checkins";
import { saveConsent } from "@/lib/data/consents";
import { parseMenuLines, recalcLines } from "@/lib/domain/checkin";
import { lineSteps, moveBoundary, type ServiceStep, stepsDuration, stepsOf } from "@/lib/domain/steps";
import { isSignatureDataUrl } from "@/lib/domain/consent";
import { isInactiveStatus, normalizeColor } from "@/lib/labels";
import { auditActor, requireAuth } from "@/lib/auth";
import { discardPendingReminder } from "@/lib/data/messages";
import { checkSubscriptionBooking } from "@/lib/data/subscriptions";
import { bookingRules, getBlocks, getScheduledVisits, orderSteps } from "@/lib/data/booking";
import { notifyBookingResult } from "@/lib/data/booking-notice";
import { recordLineManual, sendLineToCustomer } from "@/lib/data/line-messages";
import { deleteReservationPhoto, listReservationPhotos } from "@/lib/data/reservation-photos";
import { availableStarts, checkSlot, handsBusy } from "@/lib/domain/booking";
import { findConflicts } from "@/lib/domain/schedule";
import { hmToMin, isValidDate, jstDate, jstMinutes, minToHm } from "@/lib/domain/time";
import { getBookingSettings, getConsentSettings, getSettings } from "@/lib/settings";

export type FormState = { error?: string; conflict?: boolean } | null;

const ReservationInput = z.object({
  id: z.coerce.number().int().positive().optional(),
  date: z.string().refine(isValidDate, "日付が正しくありません"),
  start: z.string().refine((v) => hmToMin(v) != null, "開始時刻が正しくありません"),
  durationMin: z.coerce.number().int().min(5, "所要時間を入力してください").max(12 * 60),
  customerId: z.coerce.number().int().positive().optional(),
  newName: z.string().trim().optional(),
  newKana: z.string().trim().optional(),
  newPhone: z.string().trim().optional(),
  channel: z.enum(RESERVATION_CHANNELS),
  note: z.string().trim().optional(),
  allowOverlap: z.literal("on").optional(),
  checkinId: z.coerce.number().int().positive().optional(), // 受付待ちから当日予約を作るとき
  staffId: z.coerce.number().int().positive().optional(), // 担当(スタッフ登録があるとき)
});

function emptyToUndefined(fd: FormData) {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && v !== "" && k !== "menuIds") obj[k] = v;
  return obj;
}

export async function saveReservation(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const result = await upsertReservation(fd);
  if (!("id" in result)) return result;
  revalidatePath("/", "layout");
  redirect(`/admin/reservations/${result.id}`);
}

/** 受付ページのカードから飛び込みを登録する(受付ページに留まる)。入力は saveReservation と同じ */
export async function quickWalkIn(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const result = await upsertReservation(fd);
  if (!("id" in result)) return result;
  revalidatePath("/", "layout");
  return null;
}

/** 予約の登録・更新の本体。成功なら予約 ID、失敗ならエラー(重なりのときは conflict) */
async function upsertReservation(fd: FormData): Promise<{ id: number } | NonNullable<FormState>> {
  const parsed = ReservationInput.safeParse(emptyToUndefined(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const input = parsed.data;
  const menuIds = fd.getAll("menuIds").map(Number).filter(Boolean);
  if (!input.customerId && !input.newName) return { error: "お客様を選ぶか、新規のお名前を入力してください" };

  const startMin = hmToMin(input.start)!;
  const endMin = startMin + input.durationMin;
  if (endMin > 24 * 60) return { error: "終了時刻が日付をまたいでいます" };

  const selected = (await db.select().from(menus).where(inArray(menus.id, menuIds))).sort(
    (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
  );
  // 当日限りのカスタム行(メニュー変更で追加したもの)は、編集でも消さずに引き継ぐ
  const customLines = input.id
    ? (await db.select().from(reservationMenus).where(eq(reservationMenus.reservationId, input.id))).filter((m) => m.menuId == null)
    : [];
  if (!menuIds.length && !customLines.length) return { error: "メニューを1つ以上選んでください" };
  // サブスクメニュー: 加入中のお客様だけ、その日の期間に 1 回分が残っているときに 0 円で入れられる
  if (selected.some((m) => m.isSubscription)) {
    if (!input.customerId) return { error: "サブスクメニューは加入中のお客様だけが予約できます" };
    const subError = await checkSubscriptionBooking(input.customerId, selected.map((m) => m.id), input.date, input.id);
    if (subError) return { error: subError };
  }
  const before = input.id ? await db.query.reservations.findFirst({ where: eq(reservations.id, input.id), with: { menus: { columns: { name: true } } } }) : null;
  const checkinRow = input.checkinId && !input.id ? await getCheckin(input.checkinId) : null;
  if (input.checkinId && !input.id && (!checkinRow || checkinRow.status !== "waiting")) return { error: "この受付待ちはすでに処理されています" };
  if (checkinRow && input.customerId && checkinRow.customerId !== input.customerId) return { error: "受付待ちのお客様と予約のお客様が一致しません" };

  if (!input.allowOverlap) {
    // 手が埋まる時間の重なり(放置時間は除く)と、同時 maxParallel 名までの席数を確認する
    const [{ maxParallel }, visits, blocks] = await Promise.all([getSettings(), getScheduledVisits(input.date), getBlocks(input.date)]);
    const candidate = { startMin, endMin, staffId: input.staffId ?? null, busy: handsBusy(startMin, endMin, [...selected, ...customLines]) };
    const reason = checkSlot(candidate, visits, { maxParallel, openMin: 0, closeMin: 24 * 60, blocks, excludeId: input.id });
    if (reason) {
      const times = findConflicts(visits, candidate, input.id)
        .sort((a, b) => a.startMin - b.startMin)
        .map((c) => `${minToHm(c.startMin)}–${minToHm(c.endMin)}`)
        .join("、");
      const why = {
        hands: `施術の手が空いていない時間と重なります（${times}。放置時間以外）`,
        seats: `この時間帯はすでに${maxParallel}名が重なっています（${times}）`,
        blocked: "予約不可にしている時間帯と重なります",
        hours: "営業時間外です",
      }[reason];
      return { conflict: true, error: `${why}。それでも入れる場合は「上限を超えて登録」にチェックしてください。` };
    }
  }


  const id = await db.transaction(async (tx) => {
    let customerId = input.customerId;
    if (!customerId) {
      const [c] = await tx
        .insert(customers)
        .values({ name: input.newName!, kana: input.newKana, phone: input.newPhone })
        .returning({ id: customers.id });
      customerId = c.id;
    }
    const values = {
      customerId,
      date: input.date,
      startMin,
      endMin,
      channel: input.channel,
      note: input.note ?? null,
      staffId: input.staffId ?? null,
    };
    let reservationId = input.id;
    if (reservationId) {
      await tx.update(reservations).set(values).where(eq(reservations.id, reservationId));
      await tx.delete(reservationMenus).where(and(eq(reservationMenus.reservationId, reservationId), isNotNull(reservationMenus.menuId)));
    } else {
      // 受付待ちから作る当日予約は、登録と同時に来店済みにする
      const arrived = checkinRow ? { status: "checked_in" as const, checkedInAt: new Date().toISOString(), checkinMethod: checkinRow.method } : {};
      const [r] = await tx.insert(reservations).values({ ...values, ...arrived }).returning({ id: reservations.id });
      reservationId = r.id;
      if (checkinRow) {
        await linkCheckin(checkinRow.id, r.id, tx);
        await logAudit({ actor: await auditActor(), action: "reservation.walk_in", targetType: "reservation", targetId: r.id, details: { checkinId: checkinRow.id } }, tx);
      }
    }
    if (selected.length)
      await tx.insert(reservationMenus).values(
      selected.map((m) => ({
        reservationId: reservationId!,
        menuId: m.id,
        name: m.name,
        category: m.category,
        price: m.isSubscription ? 0 : m.price,
        durationMin: m.durationMin,
        processStartMin: m.processStartMin,
        processMin: m.processMin,
        steps: stepsOf(m),
      })),
    );
    return reservationId;
  });

  // 日時やメニューが変わったら古い文面のリマインドは作り直す
  if (input.id) await discardPendingReminder(id);
  await audit(input.id ? "reservation.update" : "reservation.create", {
    targetType: "reservation",
    targetId: id,
    details: {
      date: input.date,
      start: input.start,
      durationMin: input.durationMin,
      channel: input.channel,
      menus: selected.map((m) => m.name),
      ...(input.customerId ? { customerId: input.customerId } : { newCustomer: input.newName }),
      ...(input.staffId ? { staffId: input.staffId } : {}),
      ...(input.id && before ? { before: { date: before.date, start: minToHm(before.startMin), customerId: before.customerId, menus: before.menus.map((m) => m.name) } } : {}),
    },
  });
  return { id };
}

const TRANSITIONS: Record<string, string[]> = {
  requested: ["booked"],
  proposed: ["booked", "cancelled"],
  booked: ["in_service", "cancelled", "no_show"],
  checked_in: ["in_service", "booked", "cancelled", "no_show"],
  in_service: ["booked", "checked_in"],
  cancelled: ["booked"],
  no_show: ["booked"],
  declined: ["booked"],
  done: [],
};

export async function setReservationStatus(id: number, status: "booked" | "checked_in" | "in_service" | "cancelled" | "no_show") {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, id) });
  if (!r || !TRANSITIONS[r.status]?.includes(status)) return;
  // 来店済みから予約状態に戻すときはチェックインの記録も消す
  const undoCheckin = r.status === "checked_in" && status === "booked";
  await db
    .update(reservations)
    .set({ status, ...(status === "booked" ? { statusNote: null } : {}), ...(undoCheckin ? { checkedInAt: null, checkinMethod: null } : {}) })
    .where(eq(reservations.id, id));
  if (undoCheckin) await logAudit({ actor: await auditActor(), action: "checkin.undo", targetType: "reservation", targetId: id });
  else await audit("reservation.status", { targetType: "reservation", targetId: id, details: { from: r.status, to: status } });
  if (status === "cancelled" || status === "no_show") await discardPendingReminder(id);
  // Web 予約を承認したら、LINE 連携済みのお客様に確定を知らせる
  if ((r.status === "requested" || r.status === "proposed") && status === "booked") await notifyBookingResult(id, "confirmed");
  revalidatePath("/", "layout");
}

/** Web 予約のリクエストをお断りする(理由はお客様のマイページに表示) */
export async function declineRequest(id: number, fd: FormData) {
  await requireAuth();
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 300);
  const updated = await db
    .update(reservations)
    .set({ status: "declined", statusNote: reason || null })
    .where(and(eq(reservations.id, id), inArray(reservations.status, ["requested", "proposed"])))
    .returning({ id: reservations.id });
  if (updated.length) await audit("reservation.decline", { targetType: "reservation", targetId: id, details: { reason: reason || null } });
  if (updated.length) await notifyBookingResult(id, "declined");
  revalidatePath("/", "layout");
}

export type ProposeState = { error?: string } | null;

/**
 * Web 予約のリクエストに別の日時を提案する。提案した枠を押さえ(status: proposed)、元の希望は proposedFrom に残す。
 * お客様はマイページで承諾(→ 予約確定)か辞退(→ キャンセル)を選ぶ
 */
export async function proposeReschedule(id: number, _: ProposeState, fd: FormData): Promise<ProposeState> {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, id), with: { menus: true } });
  if (!r || r.status !== "requested") return { error: "承認待ちの予約ではありません" };
  const date = String(fd.get("date") ?? "");
  const startMin = hmToMin(String(fd.get("start") ?? ""));
  const message = String(fd.get("message") ?? "").trim().slice(0, 300);
  if (!isValidDate(date) || startMin == null) return { error: "日付と時刻を入力してください" };
  if (date === r.date && startMin === r.startMin) return { error: "元の希望と同じ日時です" };

  const [shop, b, visits, blocks] = await Promise.all([getSettings(), getBookingSettings(), getScheduledVisits(date), getBlocks(date)]);
  const sortOf = new Map((await db.select({ id: menus.id, sortOrder: menus.sortOrder }).from(menus)).map((m) => [m.id, m.sortOrder]));
  const steps = orderSteps(r.menus, sortOf);
  const starts = availableStarts({
    date,
    steps,
    existing: visits.filter((v) => v.id !== id), // 自分の今の枠は空きとして扱う
    blocks,
    rules: { ...bookingRules(shop, b), leadMin: 0 },
    today: jstDate(),
    nowMin: jstMinutes(),
  });
  if (!starts.includes(startMin)) {
    const hint = starts.length ? `この日の空き: ${starts.slice(0, 12).map(minToHm).join("、")}${starts.length > 12 ? " …" : ""}` : "この日は空きがありません";
    return { error: `${minToHm(startMin)} は入れられません（${hint}）` };
  }
  const duration = r.endMin - r.startMin;
  await db
    .update(reservations)
    .set({
      status: "proposed",
      date,
      startMin,
      endMin: startMin + duration,
      statusNote: message || null,
      proposedFrom: r.proposedFrom ?? { date: r.date, startMin: r.startMin, endMin: r.endMin },
    })
    .where(eq(reservations.id, id));
  await audit("reservation.propose", { targetType: "reservation", targetId: id, details: { from: { date: r.date, start: minToHm(r.startMin) }, to: { date, start: minToHm(startMin) }, message: message || null } });
  await notifyBookingResult(id, "proposed", await mypageUrl());
  revalidatePath("/", "layout");
  return null;
}

/** お客様のマイページ URL(LINE の文面用) */
async function mypageUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "rota-hairsalon.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/book/mypage`;
}

export async function saveKarte(reservationId: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId) });
  if (!r) return { error: "予約が見つかりません" };
  const values = {
    treatment: String(fd.get("treatment") ?? "").trim() || null,
    recipe: String(fd.get("recipe") ?? "").trim() || null,
    memo: String(fd.get("memo") ?? "").trim() || null,
  };
  await db
    .insert(kartes)
    .values({ reservationId, customerId: r.customerId, ...values })
    .onConflictDoUpdate({ target: kartes.reservationId, set: values });
  await audit("reservation.karte", { targetType: "reservation", targetId: reservationId, details: { customerId: r.customerId, ...values } });
  revalidatePath(`/admin/reservations/${reservationId}`);
  revalidatePath(`/admin/customers/${r.customerId}`);
  return { error: undefined };
}

export async function deleteReservation(id: number) {
  await requireAuth();
  const sale = await db.query.sales.findFirst({ where: eq(sales.reservationId, id) });
  if (sale) return; // 会計済みは削除しない(売上の整合性のため)
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, id), with: { customer: { columns: { name: true } }, menus: { columns: { name: true } } } });
  await discardPendingReminder(id);
  // 参考画像の Blob も消す(行は予約の削除で消える)
  for (const p of await listReservationPhotos(id)) await deleteReservationPhoto(p.id);
  await db.transaction(async (tx) => {
    await tx.update(messageTasks).set({ reservationId: null }).where(eq(messageTasks.reservationId, id));
    await tx.delete(kartes).where(eq(kartes.reservationId, id));
    await tx.delete(reservationMenus).where(eq(reservationMenus.reservationId, id));
    await tx.delete(reservations).where(eq(reservations.id, id));
  });
  if (r) await audit("reservation.delete", { targetType: "reservation", targetId: id, details: { date: r.date, start: minToHm(r.startMin), end: minToHm(r.endMin), status: r.status, customerId: r.customerId, customerName: r.customer?.name ?? null, menus: r.menus.map((m) => m.name) } });
  revalidatePath("/", "layout");
  redirect(r ? `/admin/reservations?date=${r.date}` : "/admin/reservations");
}

// ---- LINE で返信(管理画面のチャット / Push) ----

export type LineReplyState = { error?: string; ok?: string } | null;

const LineReplyInput = z.object({
  kind: z.enum(LINE_MESSAGE_KINDS).default("custom"),
  draftId: z.coerce.number().int().optional(),
  text: z.string().trim().min(1, "文面を入力してください").max(5000, "文面は 5000 文字までです"),
});

async function lineReplyTarget(reservationId: number) {
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), with: { customer: { columns: { id: true, lineUserId: true } } } });
  if (!r) return null;
  return r;
}

/** 管理画面のチャットで返信した、と記録する(送信そのものはオーナーがチャット画面で行う) */
export async function markLineReplied(reservationId: number, _: LineReplyState, fd: FormData): Promise<LineReplyState> {
  await requireAuth();
  const parsed = LineReplyInput.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = await lineReplyTarget(reservationId);
  if (!r) return { error: "予約が見つかりません" };
  await recordLineManual(r.customerId, parsed.data.text, { kind: parsed.data.kind as LineMessageKind, reservationId, draftId: parsed.data.draftId ?? null });
  await audit("reservation.line_replied", { targetType: "reservation", targetId: reservationId, details: { kind: parsed.data.kind, text: parsed.data.text.slice(0, 500) } });
  revalidatePath("/", "layout");
  return { ok: "チャットで返信済みとして記録しました" };
}

/** 文面を Messaging API(Push)で送る。通数を使うので、オーナーが明示的に押したときだけ */
export async function pushLineReply(reservationId: number, _: LineReplyState, fd: FormData): Promise<LineReplyState> {
  await requireAuth();
  const parsed = LineReplyInput.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = await lineReplyTarget(reservationId);
  if (!r) return { error: "予約が見つかりません" };
  const res = await sendLineToCustomer(r.customerId, parsed.data.text, { kind: parsed.data.kind as LineMessageKind, reservationId });
  await audit("reservation.line_push", { targetType: "reservation", targetId: reservationId, details: { kind: parsed.data.kind, ok: res.ok, ...(res.ok ? {} : { error: res.error }), text: parsed.data.text.slice(0, 500) } });
  revalidatePath("/", "layout");
  return res.ok ? { ok: "LINE で送信しました" } : { error: res.error };
}

// ---- 同意書 ----

/** お客様の署名を保存し、その予約のカルテに同意書として添付する。文面は署名時点のものを一緒に保存 */
export async function signConsent(reservationId: number, typeId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), columns: { id: true, customerId: true } });
  if (!r) return { error: "予約が見つかりません" };
  const type = (await getConsentSettings()).types.find((t) => t.id === typeId);
  if (!type) return { error: "同意書の種類が見つかりません（設定で削除された可能性があります）" };
  const signedName = String(fd.get("signedName") ?? "").trim().slice(0, 50);
  if (!signedName) return { error: "お名前を入力してください" };
  if (fd.get("agree") !== "on") return { error: "内容に同意する にチェックしてください" };
  const signature = fd.get("signature");
  if (!isSignatureDataUrl(signature)) return { error: "署名を書いてください" };
  const saved = await saveConsent({ reservationId, customerId: r.customerId, typeId: type.id, title: type.title, body: type.body, signedName, signature });
  if (!saved) return { error: "この予約のこの同意書はすでに保存されています" };
  await audit("consent.sign", { targetType: "reservation", targetId: reservationId, details: { consentId: saved.id, title: type.title, signedName } });
  revalidatePath(`/admin/reservations/${reservationId}`, "layout");
  revalidatePath(`/admin/checkout/${reservationId}`);
  revalidatePath(`/admin/customers/${r.customerId}`);
  redirect(`/admin/reservations/${reservationId}/consent?view=${saved.id}&signed=1`);
}

// ---- 当日のメニュー変更(追加・削除・カスタム行) ----

export type MenuLinesState = { error?: string; conflict?: boolean } | null;

/**
 * 予約のメニュー行を置き換える。既存行は送られてきたスナップショットのまま保ち(マスター価格は再取得しない)、
 * マスターから追加した行は現在の値で記録する。合計時間から終了時刻を更新し、後続の予約との重なりを確認する
 */
export async function saveReservationMenus(reservationId: number, _: MenuLinesState, fd: FormData): Promise<MenuLinesState> {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), with: { menus: { with: { menu: true } } } });
  if (!r) return { error: "予約が見つかりません" };
  if (r.status === "done" || isInactiveStatus(r.status)) return { error: "この予約のメニューは変更できません" };
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("lines") ?? "[]"));
  } catch {
    return { error: "形式が正しくありません" };
  }
  const parsed = parseMenuLines(raw);
  if (parsed.error !== undefined) return { error: parsed.error };
  const lines = parsed.lines;
  // マスターの行は、名前・区分・放置時間をマスターから補う(料金・時間は画面の値を使う)
  const ids = lines.map((l) => l.menuId).filter((x): x is number => x != null);
  const master = new Map((ids.length ? await db.select().from(menus).where(inArray(menus.id, ids)) : []).map((m) => [m.id, m]));
  for (const l of lines) {
    const m = l.menuId != null ? master.get(l.menuId) : undefined;
    if (l.menuId != null && !m) return { error: "存在しないメニューが含まれています" };
    if (m) l.category = m.category;
    // サブスクメニューは 0 円
    if (m?.isSubscription) l.price = 0;
    // 工程: 個別に調整した行はその値、それ以外はメニューの現在の工程(メニューが無い行は所要時間から)を控えとして保存し、表示はメニューに追従
    if (!l.stepsCustom || !l.steps?.length) {
      l.steps = m ? stepsOf(m) : stepsOf({ durationMin: l.durationMin });
      l.stepsCustom = false;
    }
    l.durationMin = stepsDuration(l.steps);
  }
  const manual = Number(fd.get("durationMin"));
  const durationMin = Number.isInteger(manual) && manual >= 5 ? manual : recalcLines(lines).durationMin;
  if (durationMin < 5) return { error: "所要時間を入力してください" };
  const endMin = r.startMin + durationMin;
  if (endMin > 24 * 60) return { error: "終了時刻が日付をまたいでいます" };

  if (fd.get("allowOverlap") !== "on") {
    const [{ maxParallel }, visits, blocks] = await Promise.all([getSettings(), getScheduledVisits(r.date), getBlocks(r.date)]);
    const candidate = { startMin: r.startMin, endMin, staffId: r.staffId, busy: handsBusy(r.startMin, endMin, lines) };
    const reason = checkSlot(candidate, visits, { maxParallel, openMin: 0, closeMin: 24 * 60, blocks, excludeId: r.id });
    if (reason) {
      const times = findConflicts(visits, candidate, r.id)
        .sort((a, b) => a.startMin - b.startMin)
        .map((c) => `${minToHm(c.startMin)}–${minToHm(c.endMin)}`)
        .join("、");
      const why = {
        hands: `後の予約と手が重なります（${times}）`,
        seats: `この時間帯はすでに${maxParallel}名が重なっています（${times}）`,
        blocked: "予約不可にしている時間帯と重なります",
        hours: "営業時間外です",
      }[reason];
      return { conflict: true, error: `${why}。それでも変更する場合は「重なりを承知で保存」にチェックしてください。` };
    }
  }

  const before = r.menus.map((m) => ({ menuId: m.menuId, name: m.name, price: m.price, durationMin: m.durationMin }));
  await db.transaction(async (tx) => {
    await tx.update(reservations).set({ endMin }).where(eq(reservations.id, r.id));
    await tx.delete(reservationMenus).where(eq(reservationMenus.reservationId, r.id));
    await tx.insert(reservationMenus).values(lines.map((l) => ({ reservationId: r.id, ...l })));
    await logAudit(
      {
        actor: await auditActor(),
        action: "reservation.menus",
        targetType: "reservation",
        targetId: r.id,
        details: { before, after: lines.map((l) => ({ menuId: l.menuId, name: l.name, price: l.price, durationMin: l.durationMin })), endMin: { before: r.endMin, after: endMin } },
      },
      tx,
    );
  });
  await discardPendingReminder(r.id);
  revalidatePath("/", "layout");
  redirect(`/admin/reservations/${r.id}`);
}

/**
 * タイムライン上で工程の境界をドラッグしたとき: i 番目の境界(予約全体の工程を通しで数える)を delta 分動かす。
 * 全体の長さは変えない(終了時刻はそのまま)。手が空く時間が変わって他の予約と手が重なる場合は動かさない
 */
export async function moveReservationBoundary(reservationId: number, i: number, delta: number): Promise<{ error?: string }> {
  await requireAuth();
  if (!Number.isInteger(i) || !Number.isInteger(delta)) return { error: "形式が正しくありません" };
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), with: { menus: { with: { menu: true } } } });
  if (!r) return { error: "予約が見つかりません" };
  if (r.status === "done" || isInactiveStatus(r.status)) return { error: "この予約の工程は変更できません" };
  // メニューをまたいで工程を 1 列に並べる(タイムラインの表示順と同じ)
  const flat: { line: number; step: ServiceStep }[] = [];
  r.menus.forEach((m, line) => lineSteps(m).forEach((step) => flat.push({ line, step })));
  if (i < 0 || i >= flat.length - 1) return { error: "工程の境界が見つかりません" };
  const moved = moveBoundary(
    flat.map((f) => f.step),
    i,
    delta,
  );
  const lines = r.menus.map((m, line) => {
    const steps = moved.filter((_, k) => flat[k].line === line);
    // ドラッグで調整した行は、以後メニュー設定ではなくこの値を使う
    return { ...m, steps, stepsCustom: true, durationMin: stepsDuration(steps) };
  });
  const [{ maxParallel }, visits, blocks] = await Promise.all([getSettings(), getScheduledVisits(r.date), getBlocks(r.date)]);
  // 動かした結果、新たに他の予約と手が重なるなら拒否(もともと重なっていた予約はそのまま調整できる)
  const rules = { maxParallel, openMin: 0, closeMin: 24 * 60, blocks, excludeId: r.id };
  const handsNow = checkSlot({ startMin: r.startMin, endMin: r.endMin, staffId: r.staffId, busy: handsBusy(r.startMin, r.endMin, r.menus) }, visits, rules) === "hands";
  const handsAfter = checkSlot({ startMin: r.startMin, endMin: r.endMin, staffId: r.staffId, busy: handsBusy(r.startMin, r.endMin, lines) }, visits, rules) === "hands";
  if (handsAfter && !handsNow) return { error: "他の予約と手が重なるため、この位置には動かせません" };
  await db.transaction(async (tx) => {
    for (const l of lines) {
      await tx.update(reservationMenus).set({ steps: l.steps, stepsCustom: true, durationMin: l.durationMin }).where(eq(reservationMenus.id, l.id));
    }
    await logAudit(
      {
        actor: await auditActor(),
        action: "reservation.steps",
        targetType: "reservation",
        targetId: r.id,
        details: { boundary: i, delta, after: lines.map((l) => ({ name: l.name, steps: l.steps })) },
      },
      tx,
    );
  });
  revalidatePath("/", "layout");
  return {};
}

/** タイムラインでの色をこの予約だけ変える(null でカテゴリ色に戻す) */
export async function setReservationColor(id: number, color: string | null): Promise<{ error?: string }> {
  await requireAuth();
  const hex = color == null ? null : normalizeColor(color);
  if (color != null && !hex) return { error: "色が正しくありません" };
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, id), columns: { id: true } });
  if (!r) return { error: "予約が見つかりません" };
  await db.update(reservations).set({ color: hex }).where(eq(reservations.id, id));
  await audit("reservation.color", { targetType: "reservation", targetId: id, details: { color: hex } });
  revalidatePath("/", "layout");
  return {};
}
