import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { renderTemplate } from "@/lib/domain/template";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { getSettings } from "@/lib/settings";
import { sendLineToCustomer } from "./line-messages";
import { menuLabel } from "./reservations";

/**
 * Web 予約の確定・お断りを、LINE 連携済みのお客様に公式 LINE で知らせる。
 * 送れなくても承認・お断りそのものは成功させる(結果は履歴に残り、予約詳細に表示)
 */
export async function notifyBookingResult(reservationId: number, kind: "confirmed" | "declined" | "proposed", mypageUrl = "") {
  const r = await db.query.reservations.findFirst({
    where: eq(reservations.id, reservationId),
    with: { customer: true, menus: true },
  });
  if (!r?.customer.lineUserId) return;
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
  try {
    await sendLineToCustomer(r.customerId, body, { kind, reservationId });
  } catch (e) {
    console.error("LINE の予約通知に失敗", e);
  }
}
