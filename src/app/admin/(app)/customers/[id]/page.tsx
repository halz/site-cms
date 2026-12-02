import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { findMergeTarget } from "@/lib/data/audit";
import { CalendarIcon, ChatIcon, ChevronRight, PhoneIcon, PlusIcon, TagIcon } from "@/components/icons";
import { InfoRow, Monogram, Panel, PanelSection, Section, Stat, Tag } from "@/components/ui";
import { Empty, PageHeader } from "@/components/page-header";
import { getCustomer, getCustomerHistory, getCustomerStats, listCustomersForPicker } from "@/lib/data/customers";
import { listConsentsForCustomer } from "@/lib/data/consents";
import { isLineMessagingReady, listLineMessages } from "@/lib/data/line-messages";
import { chatManagerUrl } from "@/lib/domain/line-chat";
import { getBookingSettings, getCheckinSettings, getSmsSettings } from "@/lib/settings";
import { listCustomerSms, smsReadyError } from "@/lib/data/sms";
import { smsErrorLabel, SMS_STATUS_LABELS, toSmsNumber } from "@/lib/domain/sms";
import { SmsMessageForm } from "./sms-message";
import { staffCheckInCustomer } from "../../reception/actions";
import { menuLabel, visitLabel } from "@/lib/data/reservations";
import { yen } from "@/lib/domain/report";
import { ageOn, diffDays, formatDateJa, isBirthdayMonthOf, jstDate, minToHm } from "@/lib/domain/time";
import { STATUS_LABELS, statusStyle } from "@/lib/labels";
import { mergeCustomer } from "../actions";
import { LineMessageForm } from "./line-message";
import { listSubscriptionMenus, subscriptionsWithState } from "@/lib/data/subscriptions";
import { CustomerSubscriptions } from "./subscriptions";

export const metadata: Metadata = { title: "顧客カルテ" };

const SMS_KIND_LABELS = { requested: "予約リクエスト受付", confirmed: "予約確定のお知らせ", declined: "お断りのお知らせ", proposed: "日時提案のお知らせ", task: "連絡", custom: "メッセージ", test: "テスト" } as const;
const LINE_KIND_LABELS = { requested: "予約リクエスト受付のお知らせ", confirmed: "予約確定のお知らせ", declined: "お断りのお知らせ", proposed: "日時提案のお知らせ", task: "連絡", custom: "メッセージ", receipt: "レシート" } as const;
const fmtSent = (iso: string) =>
  new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const { id } = await params;
  const customer = await getCustomer(Number(id));
  if (!customer) {
    // 顧客をまとめた後の古いリンクは、まとめた先のカルテへ
    const into = await findMergeTarget(Number(id));
    if (into) redirect(`/admin/customers/${into}`);
    notFound();
  }
  const today = jstDate();
  const [stats, history, others, lineReady, lineLog, b, consentList, checkin, subs, plans, smsSettings, smsLog] = await Promise.all([
    getCustomerStats(customer.id),
    getCustomerHistory(customer.id),
    customer.lineUserId ? listCustomersForPicker() : Promise.resolve([]),
    isLineMessagingReady(),
    customer.lineUserId ? listLineMessages(customer.id) : Promise.resolve([]),
    getBookingSettings(),
    listConsentsForCustomer(customer.id),
    getCheckinSettings(),
    subscriptionsWithState(customer.id, today),
    listSubscriptionMenus(),
    getSmsSettings(),
    listCustomerSms(customer.id),
  ]);
  const smsTo = toSmsNumber(customer.phone);
  // LINE ログインで登録された方が、以前から登録済みの方と同じ人かもしれない時のまとめ先候補(LINE 未連携の顧客)
  const lineIds = new Set(others.filter((o) => o.id !== customer.id && o.lineUserId).map((o) => o.id));
  const mergeTargets = others.filter((o) => o.id !== customer.id && !lineIds.has(o.id));
  const digits = (v: string | null) => (v ?? "").replace(/\D/g, "");
  const samePhone = customer.phone ? mergeTargets.filter((o) => digits(o.phone) === digits(customer.phone)) : [];
  const isUpcoming = (h: (typeof history)[number]) => h.date >= today && (h.status === "booked" || h.status === "checked_in" || h.status === "requested" || h.status === "proposed");
  const upcoming = history.filter(isUpcoming).reverse();
  const past = history.filter((h) => !isUpcoming(h));

  const daysSince = stats.lastVisitDate ? diffDays(stats.lastVisitDate, today) : null;

  return (
    <div>
      <PageHeader
        title="顧客カルテ"
        back="/admin/customers"
        action={
          <>
            {checkin.enabled && (
              <form action={staffCheckInCustomer.bind(null, customer.id)}>
                <button className="btn-secondary" title="本日の予約があれば来店済みに、なければ受付待ちに入れます">
                  来店を受付
                </button>
              </form>
            )}
            <Link href={`/admin/reservations/new?customer=${customer.id}`} className="btn-primary">
              <PlusIcon className="size-3" />
              予約を入れる
            </Link>
            <Link href={`/admin/customers/${customer.id}/edit`} className="btn-secondary">
              編集
            </Link>
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Panel>
          <PanelSection>
            <div className="flex items-start gap-3.5">
              <Monogram name={customer.name} size="lg" src={customer.linePictureUrl} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[17px] leading-tight font-semibold">{customer.name} 様</h2>
                {customer.kana && <p className="mt-1 text-[12px] text-subtle">{customer.kana}</p>}
                <div className="mt-2 flex flex-wrap gap-[3px]">
                  {stats.visitCount === 0 && <Tag tone="purple">新規</Tag>}
                  {stats.visitCount >= 5 && <Tag tone="green">常連</Tag>}
                  {isBirthdayMonthOf(customer.birthday, today) && <Tag tone="orange">誕生月</Tag>}
                  {!customer.allowContact && <Tag tone="red">連絡不可</Tag>}
                  {customer.lineUserId && <Tag tone="green">LINE</Tag>}
                </div>
              </div>
            </div>
          </PanelSection>
          <PanelSection>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="来店回数" value={`${stats.visitCount}回`} />
              <Stat label="最終来店" value={daysSince == null ? "—" : `${daysSince}日前`} />
              <Stat label="累計" value={yen(stats.totalSpent)} />
              <Stat label="平均単価" value={stats.visitCount ? yen(stats.averageSpent) : "—"} />
            </div>
          </PanelSection>
          <PanelSection title="基本情報">
            <InfoRow icon={<PhoneIcon className="size-3" />} label="電話">
              {customer.phone ? (
                <a href={`tel:${customer.phone}`} className="text-accent tabular-nums hover:underline">
                  {customer.phone}
                </a>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            {/* メールは登録があるときだけ出す(LINE 中心の運用では未登録が多いので) */}
            {customer.email && (
              <InfoRow icon={<ChatIcon className="size-3" />} label="メール">
                <a href={`mailto:${customer.email}`} className="break-all text-accent hover:underline">
                  {customer.email}
                </a>
              </InfoRow>
            )}
            <InfoRow icon={<CalendarIcon className="size-3" />} label="誕生日">
              {customer.birthday ? (
                <>
                  <span className="tabular-nums">{customer.birthday.replace(/-/g, "/")}</span>
                  {ageOn(customer.birthday, today) != null && (
                    <span className="block text-[12px] text-subtle tabular-nums">{ageOn(customer.birthday, today)}歳</span>
                  )}
                </>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </InfoRow>
            {customer.lineUserId && (
              <InfoRow icon={<ChatIcon className="size-3" />} label="LINE">
                <span className="flex items-center gap-2">
                  {customer.linePictureUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- LINE のプロフィール画像(外部 URL)
                    <img src={customer.linePictureUrl} alt="" className="size-5 rounded-full object-cover" />
                  )}
                  {customer.lineName ?? "連携済み"}
                </span>
              </InfoRow>
            )}
            <InfoRow icon={<TagIcon className="size-3" />} label="きっかけ">
              {customer.source ?? <span className="text-subtle">—</span>}
            </InfoRow>
            {customer.lineUserId && mergeTargets.length > 0 && (
              <details className="mt-3 rounded-lg border border-border px-3 py-2 text-[13px]" open={samePhone.length > 0}>
                <summary className="cursor-pointer text-soft">
                  {samePhone.length ? "電話番号が同じお客様がいます。同じ方ならまとめる" : "以前から登録している方と同じならまとめる"}
                </summary>
                <form action={mergeCustomer.bind(null, customer.id)} className="mt-2 space-y-2">
                  <select name="intoId" className="field" defaultValue={samePhone[0]?.id ?? ""} required>
                    <option value="">まとめ先のお客様を選ぶ</option>
                    {mergeTargets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                        {o.phone ? `（${o.phone}）` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-[12px] leading-relaxed text-subtle">
                    予約・カルテ・会計と LINE ログインをまとめ先に移し、この顧客は削除します。まとめ先の入力済みの項目は変わりません。
                  </p>
                  <button className="btn-secondary">まとめる</button>
                </form>
              </details>
            )}
            {customer.notes && (
              <p className="mt-3 rounded-lg border border-border bg-hover px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap">
                {customer.notes}
              </p>
            )}
          </PanelSection>
        </Panel>

        <div className="space-y-6">
          {customer.lineUserId && (
            <Section title="LINE メッセージ">
              <div className="card space-y-3">
                <LineMessageForm customerId={customer.id} ready={lineReady} chatUrl={chatManagerUrl({ override: b.lineChatUrl, basicId: b.lineBasicId })} lineName={customer.lineName} chatReply={b.chatReply} />
                {lineLog.length > 0 && (
                  <ul className="space-y-2 border-t border-border pt-3">
                    {lineLog.map((m) => (
                      <li key={m.id} className="text-[13px]">
                        <div className="flex items-center gap-2 text-[12px] text-subtle">
                          <span className="tabular-nums">{fmtSent(m.createdAt)}</span>
                          <span>{LINE_KIND_LABELS[m.kind]}</span>
                          {m.status === "sent" && <span>Push</span>}
                          {m.status === "manual" && <span>チャット</span>}
                          {m.status === "draft" && <span className="text-warning">返信待ち</span>}
                          {m.status === "failed" && <span className="text-danger">送れませんでした: {m.error}</span>}
                        </div>
                        <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-soft">{m.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Section>
          )}

          {/* SMS(SMSLINK): 機能がオンで携帯番号があるとき。送った記録はオフでも残っていれば出す */}
          {((smsSettings.enabled && smsTo) || smsLog.length > 0) && (
            <Section title="SMS">
              <div className="card space-y-3">
                {smsSettings.enabled && smsTo && <SmsMessageForm customerId={customer.id} notReady={smsReadyError(smsSettings)} phone={smsTo} />}
                {smsLog.length > 0 && (
                  <ul className={`space-y-2 ${smsSettings.enabled && smsTo ? "border-t border-border pt-3" : ""}`}>
                    {smsLog.map((m) => (
                      <li key={m.id} className="text-[13px]">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-subtle">
                          <span className="tabular-nums">{fmtSent(m.createdAt)}</span>
                          <span>{SMS_KIND_LABELS[m.kind]}</span>
                          <span className={m.status === "delivered" ? "text-success" : m.status === "failed" ? "text-danger" : ""}>{SMS_STATUS_LABELS[m.status]}</span>
                          {m.status === "failed" && m.error && <span className="text-danger">{smsErrorLabel(m.error, m.error)}</span>}
                          {m.usageCount != null && m.usageCount > 1 && <span className="tabular-nums">{m.usageCount} 通</span>}
                        </div>
                        <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-soft">{m.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Section>
          )}

          {consentList.length > 0 && (
            <Section title="同意書">
              <ul className="list">
                {consentList.map((c) => (
                  <li key={c.id}>
                    <Link href={`/admin/reservations/${c.reservationId}/consent?view=${c.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px] transition-colors hover:bg-hover">
                      <span className="w-24 shrink-0 text-subtle tabular-nums">
                        {new Date(c.signedAt).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" })}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                      <ChevronRight className="size-3 shrink-0 text-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {(subs.length > 0 || plans.some((p) => p.subscribeUrl)) && (
            <Section title="サブスク">
              <CustomerSubscriptions
                customerId={customer.id}
                today={today}
                plans={plans.filter((p) => p.subscribeUrl).map((p) => ({ id: p.id, name: p.name, price: p.price, subscribeUrl: p.subscribeUrl }))}
                subs={subs.map((s) => ({
                  id: s.id,
                  menuName: s.menu.name,
                  price: s.menu.price,
                  startDate: s.startDate,
                  status: s.status,
                  state: s.state,
                  cycle: s.cycle,
                  useDate: s.use?.date ?? null,
                  useReservationId: s.use?.reservationId ?? null,
                  nextRefill: s.nextRefill,
                  validUntil: s.validUntil,
                  cancelledBy: s.cancelledBy,
                  subscribeUrl: s.menu.subscribeUrl,
                  cancelUrl: s.menu.cancelUrl,
                }))}
              />
            </Section>
          )}

          <Section title="今後の予約">
            {upcoming.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-[13px] text-subtle">予約はありません</p>
            ) : (
              <ul className="list">
                {upcoming.map((r) => (
                  <li key={r.id}>
                    <Link href={`/admin/reservations/${r.id}`} className="flex h-11 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                      <CalendarIcon className="size-3.5 text-subtle" />
                      <span className="w-28 tabular-nums">
                        {formatDateJa(r.date)} {minToHm(r.startMin)}
                      </span>
                      <span className="flex-1 truncate text-soft">{menuLabel(r.menus)}</span>
                      <ChevronRight className="size-3 text-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="来店履歴・カルテ">
            {past.length === 0 ? (
              <Empty>履歴はまだありません</Empty>
            ) : (
              <ul className="list">
                {past.map((r) => (
                  <li key={r.id}>
                    <Link href={`/admin/reservations/${r.id}`} className="block px-4 py-3 transition-colors hover:bg-hover">
                      <div className="flex items-center gap-3 text-[14px]">
                        <span className="w-24 shrink-0 tabular-nums">{formatDateJa(r.date)}</span>
                        <span className="min-w-0 flex-1 truncate">{visitLabel(r)}</span>
                        {r.status === "done" ? (
                          <span className="tabular-nums">{r.sale ? yen(r.sale.total) : ""}</span>
                        ) : (
                          <span className="chip border" style={statusStyle(r.status)}>
                            {STATUS_LABELS[r.status]}
                          </span>
                        )}
                      </div>
                      {r.karte && (
                        <div className="mt-1.5 space-y-0.5 pl-[108px] text-[12px] leading-relaxed text-soft max-sm:pl-0">
                          {r.karte.treatment && <p>施術：{r.karte.treatment}</p>}
                          {r.karte.recipe && <p>薬剤：{r.karte.recipe}</p>}
                          {r.karte.memo && <p>メモ：{r.karte.memo}</p>}
                        </div>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
