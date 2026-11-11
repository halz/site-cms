import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { menuLabel, visitLabel } from "@/lib/data/reservations";
import { canCancel } from "@/lib/domain/booking";
import { formatDateJa, jstDate, jstMinutes, minToHm } from "@/lib/domain/time";
import { statusStyle } from "@/lib/labels";
import { getMember } from "@/lib/member";
import { isPhotoStorageReady } from "@/lib/data/reservation-photos";
import { bookingPingText, customerTalkUrl } from "@/lib/domain/line-chat";
import { getBookingSettings } from "@/lib/settings";
import { logoutMember } from "../actions";
import { CancelButton, ProposalButtons } from "./cancel-button";
import { LiffPing } from "./liff-ping";
import { ReservationPhotos } from "./photos";
import { MySubscriptions } from "./subscriptions";
import { subscriptionsWithState } from "@/lib/data/subscriptions";

export const metadata: Metadata = { title: "マイページ" };

// お客様に見せる状態名(管理画面の呼び方とは少し変える)
const LABELS: Record<string, string> = {
  requested: "承認待ち",
  proposed: "日時のご提案",
  booked: "予約確定",
  checked_in: "受付済み",
  in_service: "ご来店中",
  done: "ご来店済み",
  cancelled: "キャンセル",
  no_show: "キャンセル",
  declined: "お受けできませんでした",
};

export default async function MyPage({ searchParams }: PageProps<"/book/mypage">) {
  const sp = await searchParams;
  const member = await getMember();
  if (!member) redirect("/book/login?next=/book/mypage");
  const today = jstDate();
  const [list, b, subs] = await Promise.all([
    db.query.reservations.findMany({
      where: and(eq(reservations.customerId, member.id)),
      orderBy: [desc(reservations.date), desc(reservations.startMin)],
      with: { menus: true, photos: { columns: { id: true } }, sale: { with: { items: true } } },
      limit: 40,
    }),
    getBookingSettings(),
    subscriptionsWithState(member.id, today),
  ]);
  // 解約・停止して利用期間が終わったものは出さない
  const mySubs = subs
    .filter((s) => s.status === "active" || (s.validUntil ?? "") >= today)
    .map((s) => ({
      id: s.id,
      menuName: s.menu.name,
      price: s.menu.price,
      startDate: s.startDate,
      status: s.status,
      state: s.state,
      cycle: s.cycle ? { from: s.cycle.from, to: s.cycle.to } : null,
      useDate: s.use?.date ?? null,
      nextRefill: s.nextRefill,
      validUntil: s.validUntil,
    }));
  const nowMin = jstMinutes();
  const upcoming = list.filter((r) => r.date >= today && (r.status === "requested" || r.status === "proposed" || r.status === "booked" || r.status === "checked_in")).reverse();
  const history = list.filter((r) => !upcoming.includes(r));
  const pendingFirst = upcoming.find((r) => r.status === "requested" || r.status === "proposed") ?? upcoming[0];
  const sent = Number(sp.sent);
  const photoFailed = Number(sp.photoFailed) || 0;
  const photosEnabled = isPhotoStorageReady();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        {member.linePictureUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- LINE のプロフィール画像(外部 URL)
          <img src={member.linePictureUrl} alt="" className="size-12 rounded-full object-cover" />
        ) : (
          <span className="size-12 rounded-full bg-muted" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold">{member.name} 様</p>
          <Link href="/book/mypage/profile" className="text-[13px] text-accent underline">
            お客様情報を変更
          </Link>
        </div>
      </div>

      {upcoming.some((r) => r.id === sent) && (
        <p className="rounded-xl border border-primary bg-accent-soft px-4 py-3 text-[14px] leading-relaxed">
          予約リクエストを送信しました。サロンで確認後に確定します。確定するとこのページの表示が「予約確定」に変わり、公式 LINE でもお知らせします。
          {photoFailed > 0 && <span className="mt-1 block text-danger">参考画像 {photoFailed} 枚は保存できませんでした。下の「写真を選ぶ」からもう一度お送りください。</span>}
        </p>
      )}
      {/* 公式 LINE のチャットはお客様から先に送ってもらう必要がある。予約番号入りの一言を送ってもらうと、店側が無料で返信できる */}
      {/* 店から受付の Push を送る設定なら会話はすでに始まっているので、このボタンは出さない */}
      {b.chatReply && b.lineBasicId && pendingFirst && !(b.requestNotice && b.messagingToken) && (
        <LiffPing
          reservationId={pendingFirst.id}
          autoSend={sp.liff === "1" && pendingFirst.id === sent}
          manualHref={customerTalkUrl(b.lineBasicId, bookingPingText(pendingFirst.id))}
          talkHref={customerTalkUrl(b.lineBasicId)}
        />
      )}
      {/* 未確定(承認待ち・日時提案中)の予約がある間だけ、予約時の備考を赤枠で目立たせて出す */}
      {b.pendingNote && upcoming.some((r) => r.status === "requested" || r.status === "proposed") && (
        <section
          className="rounded-xl border-2 px-4 py-3"
          style={{ borderColor: "var(--tag-red-text)", background: "var(--tag-red-bg)" }}
        >
          <h2 className="mb-1.5 text-[14px] font-semibold" style={{ color: "var(--tag-red-text)" }}>
            予約時の備考
          </h2>
          <p className="text-[13px] leading-relaxed whitespace-pre-line">{b.pendingNote}</p>
        </section>
      )}

      {mySubs.length > 0 && <MySubscriptions subs={mySubs} notice={b.subscriptionCancelNotice} today={today} />}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title mb-0">これからのご予約</h2>
          <Link href="/book" className="btn-primary">
            新しく予約する
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="card text-center text-[14px] text-soft">ご予約はありません</p>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((r) => {
              const cancellable = r.status === "requested" || canCancel(r.date, r.startMin, today, nowMin, b.cancelHours * 60);
              return (
                <li key={r.id} className="card space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[16px] font-semibold tabular-nums">
                      {formatDateJa(r.date)} {minToHm(r.startMin)}〜
                    </span>
                    <span className="chip ml-auto border" style={statusStyle(r.status)}>
                      {LABELS[r.status]}
                    </span>
                  </div>
                  <p className="text-[14px] text-soft">{menuLabel(r.menus)}</p>
                  <ReservationPhotos reservationId={r.id} photos={r.photos} canEdit enabled={photosEnabled} />
                  {r.status === "proposed" && (
                    <div className="rounded-lg border border-primary bg-accent-soft px-3 py-2.5 text-[13px] leading-relaxed">
                      <p>
                        サロンから別の日時のご提案です
                        {r.proposedFrom && (
                          <>
                            （ご希望: {formatDateJa(r.proposedFrom.date)} {minToHm(r.proposedFrom.startMin)}〜）
                          </>
                        )}
                        。「この日時で予約する」を押すと上の日時で確定します。
                      </p>
                      {r.statusNote && <p className="mt-1 text-soft">サロンより: {r.statusNote}</p>}
                    </div>
                  )}
                  <div className="flex items-center justify-end">
                    {r.status === "proposed" ? (
                      <ProposalButtons id={r.id} />
                    ) : cancellable ? (
                      <CancelButton id={r.id} label={r.status === "requested" ? "リクエストを取り下げ" : "予約をキャンセル"} />
                    ) : (
                      <span className="text-[12px] text-subtle">キャンセル・変更はお電話でお願いします</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <section>
          <h2 className="section-title">これまで</h2>
          <ul className="list">
            {history.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-center gap-2 text-[14px]">
                  <span className="tabular-nums">{formatDateJa(r.date)}</span>
                  <span className="min-w-0 flex-1 truncate text-soft">{visitLabel(r)}</span>
                  <span className="shrink-0 text-[12px] text-subtle">{LABELS[r.status]}</span>
                </div>
                {r.status === "declined" && r.statusNote && <p className="mt-1 text-[13px] text-soft">サロンより: {r.statusNote}</p>}
                {r.status === "cancelled" && r.statusNote === "お客様が提案を辞退" && <p className="mt-1 text-[13px] text-subtle">日時のご提案を辞退</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <form action={logoutMember} className="text-center">
        <button className="btn-ghost">ログアウト</button>
      </form>
    </div>
  );
}
