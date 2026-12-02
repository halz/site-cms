"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { customerSubscriptions, customers, reservationMenus, reservationPhotos, reservations } from "@/db/schema";
import { audit, logAudit } from "@/lib/data/audit";
import { bookingRules, getBlocks, getScheduledVisits } from "@/lib/data/booking";
import { bookableMenusFor } from "@/lib/data/book-public";
import { checkSubscriptionBooking } from "@/lib/data/subscriptions";
import { notifyBookingRequest, notifyBookingResult } from "@/lib/data/booking-notice";
import { discardPendingReminder } from "@/lib/data/messages";
import { deleteReservationPhoto, saveReservationPhoto } from "@/lib/data/reservation-photos";
import { availableStarts, canCancel, needsPhoneConfirm } from "@/lib/domain/booking";
import { parseAnswers } from "@/lib/domain/booking-form";
import { diffFields } from "@/lib/domain/audit";
import { MAX_PHOTOS_AT_BOOKING } from "@/lib/domain/reservation-photo";
import { stepsOf } from "@/lib/domain/steps";
import { isValidDate, jstDate, jstMinutes } from "@/lib/domain/time";
import { clearMemberCookie, getMember } from "@/lib/member";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { recordBookingSource } from "@/lib/social/booking-source";

export type BookState = { error?: string; slotTaken?: boolean } | null;

const MAX_OPEN_REQUESTS = 3; // 承認待ちは 1 人 3 件まで(いたずら対策)

const Profile = z.object({
  name: z.string().trim().min(1, "お名前を入力してください").max(50),
  kana: z
    .string()
    .trim()
    .max(50)
    .refine((v) => !v || /^[ぁ-ゖァ-ヺー\s　]+$/.test(v), "フリガナはひらがな・カタカナで入力してください"),
  phone: z
    .string()
    .trim()
    .transform((v) => v.normalize("NFKC").replace(/[^\d+-]/g, ""))
    .refine((v) => v.replace(/\D/g, "").length >= 10, "電話番号を入力してください"),
  // 誕生日は必須(誕生月の案内に使う)。メールアドレスは聞かない
  birthday: z
    .string()
    .trim()
    .refine((v) => isValidDate(v) && v >= "1900-01-01" && v <= jstDate(), "生年月日を入力してください"),
});

const PROFILE_KEYS = ["name", "kana", "phone", "birthday"] as const;

export async function submitBooking(_: BookState, fd: FormData): Promise<BookState> {
  const member = await getMember();
  if (!member) return { error: "ログインの有効期限が切れました。もう一度 LINE でログインしてください" };
  const b = await getBookingSettings();
  if (!b.enabled) return { error: "現在 Web 予約は受け付けていません" };

  const date = String(fd.get("date") ?? "");
  const startMin = Number(fd.get("start"));
  const menuIds = String(fd.get("menuIds") ?? "")
    .split(",")
    .map(Number);
  if (!isValidDate(date) || !Number.isInteger(startMin)) return { error: "日時が正しくありません" };
  const profile = Profile.safeParse(Object.fromEntries(PROFILE_KEYS.map((k) => [k, String(fd.get(k) ?? "")])));
  if (!profile.success) return { error: profile.error.issues[0].message };
  if (fd.get("agree") !== "on") return { error: "注意事項をご確認のうえ、同意にチェックしてください" };
  const request = String(fd.get("request") ?? "").trim().slice(0, 1000);

  // サブスクメニューは加入中のお客様だけ・0 円。その日にその期間の 1 回分が残っているかも確かめる
  const steps = (await bookableMenusFor(member.id)).filter((m) => menuIds.includes(m.id));
  if (!steps.length) return { error: "メニューを選び直してください" };
  const subError = await checkSubscriptionBooking(member.id, steps.map((m) => m.id), date);
  if (subError) return { error: subError };
  const endMin = startMin + steps.reduce((a, m) => a + m.durationMin, 0);

  const open = await db
    .select({ id: reservations.id })
    .from(reservations)
    .where(and(eq(reservations.customerId, member.id), eq(reservations.status, "requested")));
  if (open.length >= MAX_OPEN_REQUESTS) return { error: "承認待ちのご予約が多いため、サロンからの確認をお待ちください" };

  const visited = await db.query.reservations.findFirst({
    where: and(eq(reservations.customerId, member.id), eq(reservations.status, "done")),
    columns: { id: true },
  });
  const parsedAnswers = parseAnswers(fd, !visited, b.questions);
  if (parsedAnswers.error) return { error: parsedAnswers.error };
  const answers = parsedAnswers.answers;
  const shop = await getSettings();
  if (needsPhoneConfirm(date, jstDate(), b.sameDayByPhone)) return { error: "当日のご予約はお電話でお願いします" };

  // 空きの確認と登録を 1 つの書き込みトランザクションで行い、同じ枠の取り合いを防ぐ
  const id = await db.transaction(
    async (tx) => {
      const [visits, blocks] = await Promise.all([getScheduledVisits(date, tx), getBlocks(date, tx)]);
      const ok = availableStarts({
        date,
        steps,
        existing: visits,
        blocks,
        rules: bookingRules(shop, b),
        today: jstDate(),
        nowMin: jstMinutes(),
      }).includes(startMin);
      if (!ok) return null;
      const [r] = await tx
        .insert(reservations)
        .values({ customerId: member.id, date, startMin, endMin, status: "requested", channel: "web", note: request || null, request: answers })
        .returning({ id: reservations.id });
      await tx.insert(reservationMenus).values(
        steps.map((m) => ({
          reservationId: r.id,
          menuId: m.id,
          name: m.name,
          category: m.category,
          price: m.price,
          durationMin: m.durationMin,
          processStartMin: m.processStartMin,
          processMin: m.processMin,
          steps: stepsOf(m),
        })),
      );
      // お客様が入れた本名・連絡先で顧客情報を更新(LINE の表示名で仮登録されているため)
      const p = profile.data;
      await tx
        .update(customers)
        .set({ name: p.name, kana: p.kana || member.kana, phone: p.phone, birthday: p.birthday })
        .where(eq(customers.id, member.id));
      return r.id;
    },
    { behavior: "immediate" },
  );
  if (!id) return { slotTaken: true, error: "申し訳ありません。この時間はちょうど埋まってしまいました。別の時間をお選びください" };
  // Instagram・Google などの経路つきリンクから来た予約なら、経路を記録する(口コミ・集客の画面で数える)
  await recordBookingSource(id, member.id);
  await audit("booking.request", {
    actor: `customer:${member.id}`,
    targetType: "reservation",
    targetId: id,
    details: { date, start: startMin, menus: steps.map((m) => m.name), photos: fd.getAll("photos").filter((f) => f instanceof File && f.size > 0).length },
  });

  // 参考画像(保存に失敗しても予約は成立。マイページから送り直せる)
  const photos = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_PHOTOS_AT_BOOKING);
  let photoFailed = 0;
  for (const f of photos) {
    const r = await saveReservationPhoto(id, member.id, f);
    if (!r.ok) photoFailed++;
  }

  // LINE 内(LIFF)からの予約ならマイページでお客様側から一言送る。それ以外は設定に応じて店から受付のお知らせを Push
  const viaLiff = fd.get("liff") === "1";
  await notifyBookingRequest(id, { viaLiff });
  revalidatePath("/", "layout");
  redirect(`/book/mypage?sent=${id}${viaLiff ? "&liff=1" : ""}${photoFailed ? `&photoFailed=${photoFailed}` : ""}`);
}

export type PhotoState = { error?: string } | null;

/** マイページから参考画像を追加(本人の、これからの予約だけ) */
export async function addMyReservationPhoto(reservationId: number, _: PhotoState, fd: FormData): Promise<PhotoState> {
  const member = await getMember();
  if (!member) return { error: "ログインの有効期限が切れました" };
  const r = await db.query.reservations.findFirst({ where: and(eq(reservations.id, reservationId), eq(reservations.customerId, member.id)) });
  if (!r || !["requested", "proposed", "booked"].includes(r.status)) return { error: "このご予約には追加できません" };
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "写真を選んでください" };
  for (const f of files) {
    const res = await saveReservationPhoto(reservationId, member.id, f);
    if (!res.ok) return { error: res.error };
  }
  await audit("booking.photo_add", { actor: `customer:${member.id}`, targetType: "reservation", targetId: reservationId, details: { count: files.length } });
  revalidatePath("/book/mypage");
  revalidatePath(`/admin/reservations/${reservationId}`);
  return null;
}

export async function removeMyReservationPhoto(photoId: number) {
  const member = await getMember();
  if (!member) return;
  const photo = await db.query.reservationPhotos.findFirst({ where: and(eq(reservationPhotos.id, photoId), eq(reservationPhotos.customerId, member.id)) });
  if (!photo) return;
  await deleteReservationPhoto(photoId);
  await audit("booking.photo_remove", { actor: `customer:${member.id}`, targetType: "reservation", targetId: photo.reservationId, details: { photoId } });
  revalidatePath("/book/mypage");
  revalidatePath(`/admin/reservations/${photo.reservationId}`);
}

export async function cancelMyReservation(id: number) {
  const member = await getMember();
  if (!member) redirect("/book/login?next=/book/mypage");
  const r = await db.query.reservations.findFirst({ where: and(eq(reservations.id, id), eq(reservations.customerId, member.id)) });
  if (!r) return;
  const { cancelHours } = await getBookingSettings();
  // 承認待ちはいつでも取り下げられる。確定済みは締切まで
  if (r.status === "booked" && !canCancel(r.date, r.startMin, jstDate(), jstMinutes(), cancelHours * 60)) return;
  await db
    .update(reservations)
    .set({ status: "cancelled", statusNote: "お客様が Web でキャンセル" })
    .where(and(eq(reservations.id, id), inArray(reservations.status, ["requested", "proposed", "booked"])));
  await audit("booking.cancel", { actor: `customer:${member.id}`, targetType: "reservation", targetId: id, details: { from: r.status, date: r.date, start: r.startMin } });
  await discardPendingReminder(id);
  revalidatePath("/", "layout");
}

/**
 * お客様がマイページでサブスクを解約する。システム上は解約済み(いまの期間の最後の日まで使える)にして、
 * 引き落としを止める解除用 URL を返す(画面でそのまま開く)
 */
export async function cancelMySubscription(id: number): Promise<{ cancelUrl: string | null } | { error: string }> {
  const member = await getMember();
  if (!member) return { error: "ログインの有効期限が切れました。もう一度ログインしてください" };
  const s = await db.query.customerSubscriptions.findFirst({
    where: and(eq(customerSubscriptions.id, id), eq(customerSubscriptions.customerId, member.id)),
    with: { menu: { columns: { name: true, cancelUrl: true } } },
  });
  if (!s) return { error: "サブスクが見つかりません" };
  if (s.status !== "cancelled") {
    await db
      .update(customerSubscriptions)
      .set({ status: "cancelled", cancelledOn: jstDate(), cancelledBy: "customer" })
      .where(and(eq(customerSubscriptions.id, id), eq(customerSubscriptions.customerId, member.id)));
    await logAudit({
      actor: `customer:${member.id}`,
      action: "subscription.cancel_by_customer",
      targetType: "customer",
      targetId: member.id,
      details: { subscriptionId: id, from: s.status, to: "cancelled", menu: s.menu.name },
    });
  }
  revalidatePath("/", "layout");
  return { cancelUrl: s.menu.cancelUrl };
}

/** サロンからの日時提案に答える: 承諾 → 予約確定 / 辞退 → キャンセル */
export async function answerProposal(id: number, accept: boolean) {
  const member = await getMember();
  if (!member) redirect("/book/login?next=/book/mypage");
  const updated = await db
    .update(reservations)
    .set(accept ? { status: "booked", statusNote: null } : { status: "cancelled", statusNote: "お客様が提案を辞退" })
    .where(and(eq(reservations.id, id), eq(reservations.customerId, member.id), eq(reservations.status, "proposed")))
    .returning({ id: reservations.id });
  if (updated.length) await audit(accept ? "booking.proposal_accept" : "booking.proposal_decline", { actor: `customer:${member.id}`, targetType: "reservation", targetId: id });
  if (updated.length && accept) await notifyBookingResult(id, "confirmed");
  revalidatePath("/", "layout");
}

export type ProfileState = { error?: string; ok?: boolean } | null;

export async function updateMyProfile(_: ProfileState, fd: FormData): Promise<ProfileState> {
  const member = await getMember();
  if (!member) return { error: "ログインの有効期限が切れました" };
  const parsed = Profile.safeParse(Object.fromEntries(PROFILE_KEYS.map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  await db
    .update(customers)
    .set({
      name: p.name,
      kana: p.kana || null,
      phone: p.phone,
      birthday: p.birthday,
      allowContact: fd.get("allowContact") === "on",
    })
    .where(eq(customers.id, member.id));
  await audit("booking.profile", {
    actor: `customer:${member.id}`,
    targetType: "customer",
    targetId: member.id,
    details: { changes: diffFields({ name: member.name, kana: member.kana, phone: member.phone, birthday: member.birthday, allowContact: member.allowContact }, { name: p.name, kana: p.kana || null, phone: p.phone, birthday: p.birthday, allowContact: fd.get("allowContact") === "on" }) },
  });
  revalidatePath("/book", "layout");
  return { ok: true };
}

export async function logoutMember() {
  const member = await getMember();
  if (member) await audit("member.logout", { actor: `customer:${member.id}`, targetType: "customer", targetId: member.id });
  await clearMemberCookie();
  redirect("/book");
}
