import { connection } from "next/server";
import { canManageSms, isGodMode } from "@/lib/auth";
import { AppHeader } from "@/components/shell/app-header";
import { CheckinWatcher } from "@/components/shell/checkin-watcher";
import { CommandMenu } from "@/components/shell/command-menu";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { UpdateNotice } from "@/components/shell/update-notice";
import type { NotificationItem } from "@/components/shell/notifications";
import { Sidebar } from "@/components/shell/sidebar";
import { listCustomersForPicker } from "@/lib/data/customers";
import { countRequested } from "@/lib/data/booking";
import { countWaiting, latestCheckinId } from "@/lib/data/checkins";
import { countLowStock } from "@/lib/data/inventory";
import { countPendingByKind, MESSAGE_KIND_LABELS } from "@/lib/data/messages";
import { getUnclosedDays } from "@/lib/data/reports";
import { listPendingLineDrafts } from "@/lib/data/line-messages";
import { countAwaitingCheckout, getUpcomingReservations } from "@/lib/data/reservations";
import { addDays, formatDateJa, jstDate } from "@/lib/domain/time";
import { getBookingSettings, getCheckinSettings, getSettings } from "@/lib/settings";
import { isCmsMode } from "@/lib/app-mode";
import { lpAccess } from "@/lp/public";
import { currentVersion } from "@/lib/version";

export default async function AppLayout({ children }: LayoutProps<"/admin">) {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const today = jstDate();
  const god = await isGodMode();
  // CMS モード(サイトの管理画面だけ)では、サロンの件数・通知・顧客の検索を読まない
  if (isCmsMode()) return <CmsShell god={god}>{children}</CmsShell>;
  const [s, pending, awaiting, unclosed, customers, upcoming, lowStock, requested, checkin, booking] = await Promise.all([
    getSettings(),
    countPendingByKind(today),
    countAwaitingCheckout(today),
    getUnclosedDays(today),
    listCustomersForPicker(),
    getUpcomingReservations(today, addDays(today, 7)),
    countLowStock(),
    countRequested(),
    getCheckinSettings(),
    getBookingSettings(),
  ]);
  // LINE のチャット返信がオンのときだけ、返信待ちを数える
  const lineDrafts = booking.chatReply ? (await listPendingLineDrafts()).length : 0;
  // チェックイン機能は設定で丸ごとオン・オフ(off ならメニュー・バッジ・来店の監視を出さない)
  const [waiting, lastCheckinId] = checkin.enabled ? await Promise.all([countWaiting(today), latestCheckinId()]) : [0, 0];
  const features = { checkin: checkin.enabled, god, sms: await canManageSms(), lp: (await lpAccess()).view, salon: true };
  const pendingCount = Object.values(pending).reduce((a, n) => a + (n ?? 0), 0);
  // 「予約」のバッジ = 承認待ち + LINE の返信待ち
  const badges = { messages: pendingCount, checkout: awaiting, lowStock, requests: requested + lineDrafts, waiting };

  const notifications: NotificationItem[] = [
    ...(waiting
      ? [{ key: "waiting", kind: "waiting" as const, title: "受付待ちのお客様", detail: "予約のないご来店です。当日の予定に入れてください", href: "/admin/reception", count: waiting }]
      : []),
    ...(requested
      ? [
          {
            key: "request",
            kind: "request" as const,
            title: "Web 予約のリクエスト",
            detail: "承認するとお客様の予約が確定します",
            href: "/admin/reservations#requests",
            count: requested,
          },
        ]
      : []),
    ...(lineDrafts
      ? [{ key: "line-drafts", kind: "request" as const, title: "LINE の返信待ち", detail: "文面は用意済みです。チャットで返信して「返信済み」に", href: "/admin/reservations#line-drafts", count: lineDrafts }]
      : []),
    ...(Object.keys(MESSAGE_KIND_LABELS) as (keyof typeof MESSAGE_KIND_LABELS)[])
      .filter((k) => pending[k])
      .map((k) => ({
        key: `msg-${k}`,
        kind: "message" as const,
        title: `${MESSAGE_KIND_LABELS[k]}の送信待ち`,
        detail: "文面は用意済みです。確認して送るだけ",
        href: `/admin/messages#${k}`,
        count: pending[k]!,
      })),
    ...(awaiting
      ? [{ key: "checkout", kind: "checkout" as const, title: "会計待ち", detail: "施術中・未会計の予約があります", href: "/admin/checkout", count: awaiting }]
      : []),
    ...(unclosed.length
      ? [
          {
            key: "report",
            kind: "report" as const,
            title: "日報が未締めです",
            detail: `${formatDateJa(unclosed[0])} から`,
            href: `/admin/reports?date=${unclosed[0]}`,
            count: unclosed.length,
          },
        ]
      : []),
    ...(lowStock
      ? [
          {
            key: "stock",
            kind: "stock" as const,
            title: "発注点を下回った在庫",
            detail: "仕入先ごとの発注リストを確認できます",
            href: "/admin/reports/inventory#reorder",
            count: lowStock,
          },
        ]
      : []),
  ];

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar shopName={s.shopName} badges={badges} features={features} />
      <section className="flex min-w-0 flex-1 flex-col">
        <AppHeader shopName={s.shopName} badges={badges} features={features} notifications={notifications} god={god} />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-4 py-5 lg:px-6">{children}</div>
        </main>
      </section>
      <CommandMenu customers={customers} reservations={upcoming} features={features} />
      <LiveRefresh />
      <UpdateNotice version={currentVersion()} />
      {checkin.enabled && <CheckinWatcher initialId={lastCheckinId} autoOpenKarte={checkin.autoOpenKarte} sound={checkin.sound} />}
    </div>
  );
}

/** CMS モードの枠: メニュー(LP 作成・設定・操作の記録)だけ。バッジ・通知・顧客の検索・来店の監視は出さない */
async function CmsShell({ god, children }: { god: boolean; children: React.ReactNode }) {
  const [s, lp] = await Promise.all([getSettings(), lpAccess()]);
  const features = { checkin: false, god, sms: false, lp: lp.view, salon: false };
  const badges = { messages: 0, checkout: 0, lowStock: 0, requests: 0, waiting: 0 };
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar shopName={s.shopName} badges={badges} features={features} />
      <section className="flex min-w-0 flex-1 flex-col">
        <AppHeader shopName={s.shopName} badges={badges} features={features} notifications={[]} god={god} />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-4 py-5 lg:px-6">{children}</div>
        </main>
      </section>
      <CommandMenu customers={[]} reservations={[]} features={features} />
      <LiveRefresh />
      <UpdateNotice version={currentVersion()} />
    </div>
  );
}
