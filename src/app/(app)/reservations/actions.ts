"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { customers, kartes, menus, messageTasks, RESERVATION_CHANNELS, reservationMenus, reservations, sales } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { discardPendingReminder } from "@/lib/data/messages";
import { getBlocks, getScheduledVisits } from "@/lib/data/booking";
import { notifyBookingResult } from "@/lib/data/booking-notice";
import { checkSlot, handsBusy } from "@/lib/domain/booking";
import { findConflicts } from "@/lib/domain/schedule";
import { hmToMin, isValidDate, minToHm } from "@/lib/domain/time";
import { getSettings } from "@/lib/settings";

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
});

function emptyToUndefined(fd: FormData) {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && v !== "" && k !== "menuIds") obj[k] = v;
  return obj;
}

export async function saveReservation(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const parsed = ReservationInput.safeParse(emptyToUndefined(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const input = parsed.data;
  const menuIds = fd.getAll("menuIds").map(Number).filter(Boolean);
  if (!menuIds.length) return { error: "メニューを1つ以上選んでください" };
  if (!input.customerId && !input.newName) return { error: "お客様を選ぶか、新規のお名前を入力してください" };

  const startMin = hmToMin(input.start)!;
  const endMin = startMin + input.durationMin;
  if (endMin > 24 * 60) return { error: "終了時刻が日付をまたいでいます" };

  const selected = (await db.select().from(menus).where(inArray(menus.id, menuIds))).sort(
    (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
  );

  if (!input.allowOverlap) {
    // 手が埋まる時間の重なり(放置時間は除く)と、同時 maxParallel 名までの席数を確認する
    const [{ maxParallel }, visits, blocks] = await Promise.all([getSettings(), getScheduledVisits(input.date), getBlocks(input.date)]);
    const candidate = { startMin, endMin, busy: handsBusy(startMin, endMin, selected) };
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
    };
    let reservationId = input.id;
    if (reservationId) {
      await tx.update(reservations).set(values).where(eq(reservations.id, reservationId));
      await tx.delete(reservationMenus).where(eq(reservationMenus.reservationId, reservationId));
    } else {
      const [r] = await tx.insert(reservations).values(values).returning({ id: reservations.id });
      reservationId = r.id;
    }
    await tx.insert(reservationMenus).values(
      selected.map((m) => ({
        reservationId: reservationId!,
        menuId: m.id,
        name: m.name,
        category: m.category,
        price: m.price,
        durationMin: m.durationMin,
        processStartMin: m.processStartMin,
        processMin: m.processMin,
      })),
    );
    return reservationId;
  });

  // 日時やメニューが変わったら古い文面のリマインドは作り直す
  if (input.id) await discardPendingReminder(id);
  revalidatePath("/", "layout");
  redirect(`/reservations/${id}`);
}

const TRANSITIONS: Record<string, string[]> = {
  requested: ["booked"],
  booked: ["in_service", "cancelled", "no_show"],
  in_service: ["booked"],
  cancelled: ["booked"],
  no_show: ["booked"],
  declined: ["booked"],
  done: [],
};

export async function setReservationStatus(id: number, status: "booked" | "in_service" | "cancelled" | "no_show") {
  await requireAuth();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, id) });
  if (!r || !TRANSITIONS[r.status]?.includes(status)) return;
  await db
    .update(reservations)
    .set({ status, ...(status === "booked" ? { statusNote: null } : {}) })
    .where(eq(reservations.id, id));
  if (status === "cancelled" || status === "no_show") await discardPendingReminder(id);
  // Web 予約を承認したら、LINE 連携済みのお客様に確定を知らせる
  if (r.status === "requested" && status === "booked") await notifyBookingResult(id, "confirmed");
  revalidatePath("/", "layout");
}

/** Web 予約のリクエストをお断りする(理由はお客様のマイページに表示) */
export async function declineRequest(id: number, fd: FormData) {
  await requireAuth();
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 300);
  const updated = await db
    .update(reservations)
    .set({ status: "declined", statusNote: reason || null })
    .where(and(eq(reservations.id, id), eq(reservations.status, "requested")))
    .returning({ id: reservations.id });
  if (updated.length) await notifyBookingResult(id, "declined");
  revalidatePath("/", "layout");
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
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath(`/customers/${r.customerId}`);
  return { error: undefined };
}

export async function deleteReservation(id: number) {
  await requireAuth();
  const sale = await db.query.sales.findFirst({ where: eq(sales.reservationId, id) });
  if (sale) return; // 会計済みは削除しない(売上の整合性のため)
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, id) });
  await discardPendingReminder(id);
  await db.transaction(async (tx) => {
    await tx.update(messageTasks).set({ reservationId: null }).where(eq(messageTasks.reservationId, id));
    await tx.delete(kartes).where(eq(kartes.reservationId, id));
    await tx.delete(reservationMenus).where(eq(reservationMenus.reservationId, id));
    await tx.delete(reservations).where(eq(reservations.id, id));
  });
  revalidatePath("/", "layout");
  redirect(r ? `/reservations?date=${r.date}` : "/reservations");
}
