import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { renderTemplate, type TemplateVars } from "@/lib/domain/template";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { shouldPushRequest } from "@/lib/domain/line-chat";
import { getBookingSettings, getSettings, getSmsSettings } from "@/lib/settings";
import { recordLineDraft, sendLineToCustomer } from "./line-messages";
import { sendSmsToCustomer } from "./sms";
import { menuLabel } from "./reservations";

export type NoticeKind = "requested" | "confirmed" | "declined" | "proposed";

/** 空の理由などで残る空行をつめる */
export const squeezeBlankLines = (text: string) => text.replace(/\n{3,}/g, "\n\n");

/**
 * 予約の確定・お断り・日時提案の文面を、設定の文面テンプレートから作る。
 * overrides で差し込み値を差し替えられる(例: お断りの理由を入力前に "{reason}" のまま残し、画面側で差し込む)
 */
export async function buildBookingNotice(
  reservationId: number,
  kind: NoticeKind,
  mypageUrl = "",
  overrides: TemplateVars = {},
): Promise<{ customerId: number; body: string; lineLinked: boolean } | null> {
  const r = await db.query.reservations.findFirst({
    where: eq(reservations.id, reservationId),
    with: { customer: true, menus: true },
  });
  if (!r) return null;
  const s = await getSettings();
  const template = {
    requested: s.templates.bookingRequested,
    confirmed: s.templates.bookingConfirmed,
    declined: s.templates.bookingDeclined,
    proposed: s.templates.bookingProposed,
  }[kind];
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
    ...overrides,
  });
  return { customerId: r.customerId, body: squeezeBlankLines(body), lineLinked: Boolean(r.customer.lineUserId) };
}

/**
 * Web 予約の確定・お断り・日時提案を LINE 連携済みのお客様に知らせる。
 * 設定が「チャットで手動返信」(既定)なら Push せず、文面を返信待ちとして残す(予約詳細の「LINE で返信」に出る)。
 * 「自動送信」なら公式 LINE から Push する。送れなくても承認・お断りそのものは成功させる
 */
export async function notifyBookingResult(reservationId: number, kind: NoticeKind, mypageUrl = "") {
  try {
    const n = await buildBookingNotice(reservationId, kind, mypageUrl);
    if (!n) return;
    if (!n.lineLinked) {
      // LINE 未連携のお客様: 設定でオンなら SMS(SMSLINK)で送る。携帯番号が無い・送れない状態なら何もしない
      const sms = await getSmsSettings();
      if (sms.enabled && sms.autoBookingNotice) {
        const r = await sendSmsToCustomer(n.customerId, n.body, { kind, reservationId });
        if (!r.ok) console.warn("予約のお知らせを SMS で送れませんでした", { reservationId, kind, error: r.error });
      }
      return;
    }
    const b = await getBookingSettings();
    if (b.noticeMode === "push" && b.messagingToken) {
      await sendLineToCustomer(n.customerId, n.body, { kind, reservationId });
    } else if (b.chatReply) {
      await recordLineDraft(n.customerId, n.body, { kind, reservationId });
    } else {
      // チャット返信がオフでトークンも無い: 送る手段がないので何もしない(設定画面で注意を出している)
      console.warn("LINE のお知らせを送れません(アクセストークン未設定)", { reservationId, kind });
    }
  } catch (e) {
    console.error("LINE の予約通知に失敗", e);
  }
}

/**
 * Web 予約のリクエスト受付を、店から公式 LINE で知らせる(チャットの会話を店側から始めるため)。
 * 設定でオンのときだけ Push し、LINE 内(LIFF)からの予約はお客様側から自動で一言送るので送らない。失敗しても予約は成立
 */
export async function notifyBookingRequest(reservationId: number, opts: { viaLiff: boolean }) {
  try {
    const b = await getBookingSettings();
    if (!b.chatReply) return; // 受付の Push はチャットの会話を始めるためのもの
    const n = await buildBookingNotice(reservationId, "requested");
    if (!n) return;
    if (!shouldPushRequest({ requestNotice: b.requestNotice, hasToken: Boolean(b.messagingToken), lineLinked: n.lineLinked, viaLiff: opts.viaLiff })) return;
    await sendLineToCustomer(n.customerId, n.body, { kind: "requested", reservationId });
  } catch (e) {
    console.error("LINE の受付通知に失敗", e);
  }
}
