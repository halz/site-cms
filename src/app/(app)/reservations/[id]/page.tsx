import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarIcon,
  ClockIcon,
  ScissorsIcon,
  YenIcon,
} from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import {
  InfoRow,
  Monogram,
  Panel,
  PanelSection,
  Stat,
  Tag,
} from "@/components/ui";
import { getLastVisit } from "@/lib/data/customers";
import { buildBookingNotice } from "@/lib/data/booking-notice";
import { lastLineForReservation } from "@/lib/data/line-messages";
import { chatManagerUrl } from "@/lib/domain/line-chat";
import {
  getBookingSettings,
  getCheckinSettings,
  getConsentSettings,
  getSettings,
} from "@/lib/settings";
import { CHECKIN_METHOD_LABELS } from "@/lib/domain/checkin";
import { staffCheckInReservation } from "../../reception/actions";
import { listConsentsForReservation } from "@/lib/data/consents";
import {
  missingConsentTypes,
  requiredConsentTypes,
} from "@/lib/domain/consent";
import { getReservation, menuLabel } from "@/lib/data/reservations";
import { PAYMENT_LABELS, yen } from "@/lib/domain/report";
import { describeAnswers } from "@/lib/domain/booking-form";
import { reservationSegments } from "@/lib/domain/steps";
import { formatDateJa, jstDate, minToHm } from "@/lib/domain/time";
import { categoryColor, CHANNEL_LABELS, STATUS_LABELS, statusStyle } from "@/lib/labels";
import { ACTION_LABELS, listSaleHistory } from "@/lib/data/audit";
import { VoidSaleButton } from "./sale-history";
import {
  declineRequest,
  deleteReservation,
  setReservationStatus,
} from "../actions";
import { ColorPicker } from "./color-picker";
import { DecideButtons } from "./decide-buttons";
import { KarteForm } from "./karte-form";
import { LineReplyPanel } from "./line-reply";
import { ProposeForm } from "./propose-form";

export const metadata: Metadata = { title: "予約詳細" };

export default async function ReservationPage({
  params,
}: PageProps<"/reservations/[id]">) {
  const { id } = await params;
  const r = await getReservation(Number(id));
  if (!r) notFound();
  const [last, lineNotice, b, consentSettings, consent, checkin, shop, saleHistory] =
    await Promise.all([
      getLastVisit(r.customerId, r.date),
      lastLineForReservation(r.id),
      getBookingSettings(),
      getConsentSettings(),
      listConsentsForReservation(r.id),
      getCheckinSettings(),
      getSettings(),
      listSaleHistory(r.id),
    ]);
  const consentRequired = requiredConsentTypes(r.menus, consentSettings.types);
  const consentMissing = missingConsentTypes(
    r.menus,
    consentSettings.types,
    consent.map((c) => c.typeId),
  );
  const lineDraft =
    lineNotice?.status === "draft"
      ? { id: lineNotice.id, kind: lineNotice.kind, body: lineNotice.body }
      : null;
  const chatUrl = chatManagerUrl({
    override: b.lineChatUrl,
    basicId: b.lineBasicId,
  });
  // 承認・お断りのボタンで、押した瞬間にコピーしてチャットを開くための文面(手動返信のときだけ)
  const decideChat =
    r.customer.lineUserId &&
    b.chatReply &&
    b.noticeMode !== "push" &&
    (r.status === "requested" || r.status === "proposed")
      ? {
          url: chatUrl,
          confirmedText:
            (await buildBookingNotice(r.id, "confirmed"))?.body ?? "",
          declinedTemplate:
            (
              await buildBookingNotice(r.id, "declined", "", {
                reason: "{reason}",
              })
            )?.body ?? "",
        }
      : null;
  const menuTotal = r.menus.reduce((a, m) => a + m.price, 0);
  const status = (s: Parameters<typeof setReservationStatus>[1]) =>
    setReservationStatus.bind(null, r.id, s);

  return (
    <div>
      <PageHeader
        title="予約詳細"
        back={`/reservations?date=${r.date}`}
        action={
          r.status !== "done" && (
            <Link href={`/reservations/${r.id}/edit`} className="btn-secondary">
              変更
            </Link>
          )
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel>
          {/* お客様と状態 */}
          <PanelSection>
            <div className="flex items-start gap-3.5">
              <Monogram name={r.customer.name} size="lg" src={r.customer.linePictureUrl} />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/customers/${r.customerId}`}
                  className="block truncate text-[17px] leading-tight font-semibold hover:underline"
                >
                  {r.customer.name} 様
                </Link>
                <div className="mt-2 flex flex-wrap gap-[3px]">
                  <span className="chip border" style={statusStyle(r.status)}>
                    {STATUS_LABELS[r.status]}
                  </span>
                  <Tag>{CHANNEL_LABELS[r.channel]}</Tag>
                  {!last && <Tag tone="purple">新規</Tag>}
                </div>
              </div>
            </div>
            {/* 状態に応じた操作 */}
            <div className="mt-4 flex flex-wrap gap-1.5 empty:hidden">
              {r.status === "requested" && (
                <div className="w-full space-y-2">
                  <p className="text-[13px] text-soft">
                    Web
                    予約のリクエストです。承認すると予約が確定し、お客様のマイページにも「確定」と表示されます
                    {r.customer.lineUserId
                      ? b.noticeMode === "push"
                        ? "（公式 LINE でもお知らせします）"
                        : "（LINE の返信文を用意します）"
                      : ""}
                    。
                  </p>
                  <DecideButtons
                    approve={status("booked")}
                    decline={declineRequest.bind(null, r.id)}
                    approveLabel="承認して確定"
                    showDecline
                    chat={decideChat}
                  >
                    <ProposeForm
                      id={r.id}
                      date={r.date}
                      start={minToHm(r.startMin)}
                      today={jstDate()}
                    />
                  </DecideButtons>
                </div>
              )}
              {r.status === "proposed" && (
                <div className="w-full space-y-2">
                  <p className="text-[13px] leading-relaxed text-soft">
                    別の日時を提案中です（ご希望:{" "}
                    {r.proposedFrom
                      ? `${formatDateJa(r.proposedFrom.date)} ${minToHm(r.proposedFrom.startMin)}`
                      : "—"}{" "}
                    → 提案: {formatDateJa(r.date)} {minToHm(r.startMin)}
                    ）。お客様がマイページで承諾すると確定します。
                    電話などで承諾をもらった場合は「予約として確定」を押してください。
                  </p>
                  <DecideButtons
                    approve={status("booked")}
                    decline={declineRequest.bind(null, r.id)}
                    approveLabel="予約として確定"
                    showDecline={false}
                    chat={decideChat}
                  >
                    <form action={status("cancelled")}>
                      <button className="btn-secondary">
                        提案を取り下げ（キャンセル）
                      </button>
                    </form>
                  </DecideButtons>
                </div>
              )}
              {r.status === "booked" && (
                <>
                  {checkin.enabled && (
                    <form action={staffCheckInReservation.bind(null, r.id)}>
                      <button className="btn-primary">
                        来店（チェックイン）
                      </button>
                    </form>
                  )}
                  <form action={status("in_service")}>
                    <button
                      className={
                        checkin.enabled ? "btn-secondary" : "btn-primary"
                      }
                    >
                      {checkin.enabled ? "施術開始" : "来店・施術開始"}
                    </button>
                  </form>
                  <Link href={`/checkout/${r.id}`} className="btn-secondary">
                    会計へ
                  </Link>
                  <form action={status("cancelled")}>
                    <button className="btn-secondary">キャンセル</button>
                  </form>
                  <form action={status("no_show")}>
                    <button className="btn-danger">無断キャンセル</button>
                  </form>
                </>
              )}
              {r.status === "checked_in" && (
                <>
                  <form action={status("in_service")}>
                    <button className="btn-primary">施術開始</button>
                  </form>
                  <Link href={`/checkout/${r.id}`} className="btn-secondary">
                    会計へ
                  </Link>
                  <Link
                    href={`/reservations/${r.id}/menus`}
                    className="btn-secondary"
                  >
                    メニュー変更
                  </Link>
                  <form action={status("booked")}>
                    <button className="btn-ghost">予約状態に戻す</button>
                  </form>
                  <form action={status("no_show")}>
                    <button className="btn-danger">無断キャンセル</button>
                  </form>
                </>
              )}
              {r.status === "in_service" && (
                <>
                  <Link href={`/checkout/${r.id}`} className="btn-primary">
                    会計する
                  </Link>
                  <Link
                    href={`/reservations/${r.id}/menus`}
                    className="btn-secondary"
                  >
                    メニュー変更
                  </Link>
                  <form
                    action={status(r.checkedInAt ? "checked_in" : "booked")}
                  >
                    <button className="btn-secondary">
                      {r.checkedInAt ? "来店済に戻す" : "予約状態に戻す"}
                    </button>
                  </form>
                </>
              )}
              {(r.status === "cancelled" ||
                r.status === "no_show" ||
                r.status === "declined") && (
                <>
                  <form action={status("booked")}>
                    <button className="btn-secondary">予約に戻す</button>
                  </form>
                  <form action={deleteReservation.bind(null, r.id)}>
                    <button className="btn-danger">予約を削除</button>
                  </form>
                </>
              )}
            </div>
          </PanelSection>

          {/* LINE: 状態操作の直後。既定では閉じたアコーディオンで、見出しに最新のお知らせの状態を出す */}
          {r.customer.lineUserId && (
            <PanelSection>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-medium">
                  <span>LINE</span>
                  {lineNotice && (
                    <span
                      className={`chip border ${lineNotice.status === "draft" ? "text-warning" : lineNotice.status === "failed" ? "text-danger" : "text-success"}`}
                    >
                      {lineNotice.status === "draft"
                        ? "返信待ち"
                        : lineNotice.status === "failed"
                          ? "送信失敗"
                          : lineNotice.status === "sent"
                            ? "Push 送信済"
                            : "チャット返信済"}
                    </span>
                  )}
                  <span className="ml-auto text-[12px] text-subtle group-open:hidden">
                    開く
                  </span>
                  <span className="ml-auto hidden text-[12px] text-subtle group-open:inline">
                    閉じる
                  </span>
                </summary>
                <div className="mt-3">
                  <LineReplyPanel
                    reservationId={r.id}
                    customerName={r.customer.name}
                    lineName={r.customer.lineName}
                    draft={lineDraft}
                    chatUrl={chatUrl}
                    botName={b.lineBotName}
                    canPush={Boolean(b.messagingToken)}
                    chatReply={b.chatReply}
                  />
                </div>
              </details>
            </PanelSection>
          )}

          <PanelSection>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat
                label="日付"
                icon={<CalendarIcon className="size-3" />}
                value={formatDateJa(r.date)}
              />
              <Stat
                label="時間"
                icon={<ClockIcon className="size-3" />}
                value={`${minToHm(r.startMin)}–${minToHm(r.endMin)}`}
              />
              <Stat
                label="所要"
                icon={<ScissorsIcon className="size-3" />}
                value={`${r.endMin - r.startMin}分`}
              />
              <Stat
                label="メニュー料金"
                icon={<YenIcon className="size-3" />}
                value={yen(menuTotal)}
              />
            </div>
          </PanelSection>

          <PanelSection title="内容">
            <InfoRow label="メニュー">{menuLabel(r.menus)}</InfoRow>
            <InfoRow label="工程">
              <span className="flex flex-wrap gap-1">
                {reservationSegments(r.menus, r.startMin, r.endMin).map((s, i) => (
                  <span key={i} className={`chip border ${s.free ? "step-free text-success" : ""}`}>
                    {minToHm(s.startMin)} {s.name} {s.endMin - s.startMin}分{s.free ? "（手が空く）" : ""}
                  </span>
                ))}
              </span>
            </InfoRow>
            {r.staff && <InfoRow label="担当">{r.staff.name}</InfoRow>}
            <InfoRow label="色">
              <ColorPicker reservationId={r.id} color={r.color} categoryColor={categoryColor(r.menus[0]?.category, shop.categoryColors)} />
            </InfoRow>
            {r.customer.phone && (
              <InfoRow label="電話">
                <a
                  href={`tel:${r.customer.phone}`}
                  className="text-accent tabular-nums hover:underline"
                >
                  {r.customer.phone}
                </a>
              </InfoRow>
            )}
            {r.checkedInAt && r.checkinMethod && (
              <InfoRow label="来店">
                {new Intl.DateTimeFormat("ja-JP", {
                  timeZone: "Asia/Tokyo",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(r.checkedInAt))}{" "}
                チェックイン（
                {CHECKIN_METHOD_LABELS[r.checkinMethod]}）
              </InfoRow>
            )}
            {r.note && (
              <InfoRow label={r.channel === "web" ? "ご要望" : "予約メモ"}>
                {r.note}
              </InfoRow>
            )}
            {r.photos.length > 0 && (
              <InfoRow label="参考画像">
                <span className="flex flex-wrap gap-2">
                  {r.photos.map((p) => (
                    <a
                      key={p.id}
                      href={`/api/book/photos/${p.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- お客様の参考画像(認可付き API) */}
                      <img
                        src={`/api/book/photos/${p.id}`}
                        alt=""
                        className="size-24 rounded-lg border border-border object-cover"
                      />
                    </a>
                  ))}
                </span>
              </InfoRow>
            )}
            {describeAnswers(r.request).map((a) => (
              <InfoRow key={a.label} label={a.label}>
                {a.value}
              </InfoRow>
            ))}
            {lineNotice && (
              <InfoRow label="LINE">
                {(() => {
                  const what = {
                    requested: "受付",
                    declined: "お断り",
                    confirmed: "確定",
                    proposed: "日時提案",
                    task: "連絡",
                    custom: "メッセージ",
                  }[lineNotice.kind];
                  if (lineNotice.status === "sent")
                    return (
                      <span className="text-success">
                        {what}のお知らせを Push で送りました
                      </span>
                    );
                  if (lineNotice.status === "manual")
                    return (
                      <span className="text-success">
                        {what}のお知らせをチャットで返信しました
                      </span>
                    );
                  if (lineNotice.status === "draft")
                    return (
                      <span className="text-warning">
                        {what}のお知らせが返信待ちです（上の「LINE」）
                      </span>
                    );
                  return (
                    <span className="text-danger">
                      送れませんでした（{lineNotice.error}）
                    </span>
                  );
                })()}
              </InfoRow>
            )}
            {r.statusNote && (
              <InfoRow
                label={
                  r.status === "declined"
                    ? "お断りの理由"
                    : r.status === "proposed"
                      ? "提案のひとこと"
                      : "状態のメモ"
                }
              >
                {r.statusNote}
              </InfoRow>
            )}
            {r.customer.notes && (
              <InfoRow label="顧客メモ">{r.customer.notes}</InfoRow>
            )}
          </PanelSection>

          {r.sale && (
            <PanelSection
              title="会計"
              action={
                <span className="flex items-center gap-1">
                  <Link href={`/checkout/${r.id}?edit=1`} className="btn-ghost h-7 px-2.5 sm:h-6">
                    会計を修正
                  </Link>
                  <VoidSaleButton reservationId={r.id} />
                </span>
              }
            >
              <ul className="divide-y divide-border rounded-lg border border-border">
                {r.sale.items.map((i) => (
                  <li
                    key={i.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-[14px]"
                  >
                    <span className={i.kind === "discount" ? "text-soft" : ""}>
                      {i.name}
                    </span>
                    <span
                      className={`tabular-nums ${i.amount < 0 ? "text-success" : ""}`}
                    >
                      {yen(i.amount)}
                    </span>
                  </li>
                ))}
                <li className="flex items-center justify-between gap-3 bg-hover px-3 py-2.5 text-[14px]">
                  <span className="text-soft">
                    合計（{PAYMENT_LABELS[r.sale.paymentMethod]}）
                  </span>
                  <span className="font-semibold tabular-nums">
                    {yen(r.sale.total)}
                  </span>
                </li>
              </ul>
            </PanelSection>
          )}

          {/* 会計の履歴(作成・修正・削除)。削除しても残る */}
          {saleHistory.length > 0 && (
            <PanelSection title="会計の履歴">
              <ul className="space-y-2.5 text-[13px]">
                {saleHistory.map((h) => (
                  <li key={h.id} className="rounded-lg border border-border px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={`font-medium ${h.action === "sale.void" ? "text-danger" : h.action === "sale.update" ? "text-warning" : ""}`}>
                        {ACTION_LABELS[h.action] ?? h.action}
                      </span>
                      <span className="text-[12px] text-subtle tabular-nums">
                        {new Date(h.createdAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <span className="ml-auto tabular-nums">
                        {h.before && h.after ? (
                          <>
                            {yen(h.before.total)} → <b>{yen(h.after.total)}</b>
                          </>
                        ) : h.after ? (
                          <b>{yen(h.after.total)}</b>
                        ) : h.before ? (
                          <s className="text-subtle">{yen(h.before.total)}</s>
                        ) : null}
                      </span>
                    </div>
                    {h.reason && <p className="mt-1 text-[12px] text-soft">理由: {h.reason}</p>}
                    {(h.after ?? h.before) && (
                      <p className="mt-1 text-[12px] text-subtle">
                        {(h.after ?? h.before)!.items.map((i) => `${i.name} ${yen(i.amount)}`).join("、")}
                        {h.before && h.after && h.before.paymentMethod !== h.after.paymentMethod && (
                          <>
                            {" "}・ 支払方法 {PAYMENT_LABELS[h.before.paymentMethod as keyof typeof PAYMENT_LABELS] ?? h.before.paymentMethod} → {PAYMENT_LABELS[h.after.paymentMethod as keyof typeof PAYMENT_LABELS] ?? h.after.paymentMethod}
                          </>
                        )}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </PanelSection>
          )}
        </Panel>

        <div className="space-y-5">
          <Panel>
            <PanelSection title="カルテ（今回）">
              {/* 同意書: 紐付いたメニューがあれば署名を促し、署名済みなら添付として表示 */}
              {(consentRequired.length > 0 || consent.length > 0) && (
                <div
                  className={`mb-4 rounded-xl border px-3 py-2.5 text-[13px] ${consentMissing.length ? "border-[var(--tag-amber-border)] bg-[var(--tag-amber-bg)]" : "border-border bg-hover"}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-medium"
                      style={
                        consentMissing.length
                          ? { color: "var(--tag-amber-text)" }
                          : undefined
                      }
                    >
                      {consentMissing.length
                        ? `同意書が未署名です（${consentMissing.map((t) => t.title).join("・")}）`
                        : "同意書"}
                    </span>
                    {consentMissing.length > 0 && (
                      <span className="text-soft">
                        施術前にお客様に端末を渡して署名してもらってください
                      </span>
                    )}
                    <Link
                      href={`/reservations/${r.id}/consent`}
                      className={`ml-auto ${consentMissing.length ? "btn-primary" : "btn-secondary"}`}
                    >
                      {consentMissing.length
                        ? "同意書に署名してもらう"
                        : "同意書を見る"}
                    </Link>
                  </div>
                  {consent.length > 0 && (
                    <ul className="mt-2 space-y-1 text-[12px] text-soft">
                      {consent.map((c) => (
                        <li
                          key={c.id}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span className="text-success">署名済み</span>
                          <span>{c.title}</span>
                          <span className="text-subtle tabular-nums">
                            {new Date(c.signedAt).toLocaleString("ja-JP", {
                              timeZone: "Asia/Tokyo",
                              month: "numeric",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          <Link
                            href={`/reservations/${r.id}/consent?view=${c.id}`}
                            className="text-accent hover:underline"
                          >
                            表示・印刷
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <KarteForm reservationId={r.id} karte={r.karte ?? null} />
              {consentRequired.length === 0 && consent.length === 0 && (
                <p className="mt-3 text-[12px] text-subtle">
                  同意書が必要なときは{" "}
                  <Link
                    href={`/reservations/${r.id}/consent`}
                    className="text-accent hover:underline"
                  >
                    こちら
                  </Link>
                  から署名してもらえます
                </p>
              )}
            </PanelSection>
          </Panel>
          <Panel>
            <PanelSection title="前回の記録">
              {last ? (
                <div className="text-[14px] leading-relaxed">
                  <p className="mb-1.5 text-[12px] text-subtle">
                    {formatDateJa(last.date)} ・ {menuLabel(last.menus)}
                  </p>
                  {last.karte ? (
                    <>
                      {last.karte.treatment && (
                        <p>施術：{last.karte.treatment}</p>
                      )}
                      {last.karte.recipe && <p>薬剤：{last.karte.recipe}</p>}
                      {last.karte.memo && (
                        <p className="text-soft">メモ：{last.karte.memo}</p>
                      )}
                    </>
                  ) : (
                    <p className="text-subtle">カルテの記録はありません</p>
                  )}
                </div>
              ) : (
                <p className="text-[14px] text-accent">初めてのご来店です</p>
              )}
            </PanelSection>
          </Panel>
        </div>
      </div>
    </div>
  );
}
