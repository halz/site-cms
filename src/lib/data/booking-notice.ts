import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { renderTemplate } from "@/lib/domain/template";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { recordLineDraft, sendLineToCustomer } from "./line-messages";
import { menuLabel } from "./reservations";

export type NoticeKind = "confirmed" | "declined" | "proposed";

/** 予約の確定・お断り・日時提案の文面を、設定の文面テンプレートから作る */
export async function buildBookingNotice(reservationId: number, kind: NoticeKind, mypageUrl = ""): Promise<{ customerId: number; body: string; lineLinked: boolean } | null> {
  const r = await db.query.reservations.findFirst({
    where: eq(reservations.id, reservationId),
    with: { customer: true, menus: true },
  });
  if (!r) return null;
  const s = await getSettings();
  const template = { confirmed: s.templates.bookingConfirmed, declined: s.templates.bookingDeclined, proposed: s.templates.bookingProposed }[kind];
  const from = r.proposedFrom;
  const body = renderTemplate(template, {
    name: r.customer.name,
    shop: s.shopName,
    shopPhone: s.shopPhone,
    date: formatDateJa(r.date),
    time: minToHm(r.startMin),
    menu: menuLabel(r.menus),
    reason: r.statusNote ?? "",
    origDate: from ? formatDateJa(from.date) : "",
    origTime: from ? minToHm(from.startMin) : "",
    url: mypageUrl,
  })
    // 理由が空のときに残る空行をつめる
    .replace(/\n{3,}/g, "\n\n");
  return { customerId: r.customerId, body, lineLinked: Boolean(r.customer.lineUserId) };
}

/**
 * Web 予約の確定・お断り・日時提案を LINE 連携済みのお客様に知らせる。
 * 設定が「チャットで手動返信」(既定)なら Push せず、文面を返信待ちとして残す(予約詳細の「LINE で返信」に出る)。
 * 「自動送信」なら公式 LINE から Push する。送れなくても承認・お断りそのものは成功させる
 */
export async function notifyBookingResult(reservationId: number, kind: NoticeKind, mypageUrl = "") {
  try {
    const n = await buildBookingNotice(reservationId, kind, mypageUrl);
    if (!n?.lineLinked) return;
    const b = await getBookingSettings();
    if (b.noticeMode === "push" && b.messagingToken) {
      await sendLineToCustomer(n.customerId, n.body, { kind, reservationId });
    } else {
      await recordLineDraft(n.customerId, n.body, { kind, reservationId });
    }
  } catch (e) {
    console.error("LINE の予約通知に失敗", e);
  }
}
