import type { Metadata } from "next";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { menuLabel } from "@/lib/data/reservations";
import { CHECKIN_PATH } from "@/lib/domain/checkin";
import { jstDate, minToHm } from "@/lib/domain/time";
import { getMember, PLACEHOLDER_MEMBER_NAME } from "@/lib/member";
import { getBookingSettings, getCheckinSettings, getSettings } from "@/lib/settings";
import { CheckinForm } from "./checkin-form";

export const metadata: Metadata = { title: "チェックイン" };

/**
 * 受付の NFC タグ / QR コードから開くページ。LINE でログインしたお客様がボタンを押すと、
 * 当日の予約があればその予約が来店済みになり、なければ受付待ちとしてスタッフに知らせる
 */
export default async function CheckinPage({ searchParams }: PageProps<"/book/checkin">) {
  const sp = await searchParams;
  const [shop, c, b, member] = await Promise.all([getSettings(), getCheckinSettings(), getBookingSettings(), getMember()]);
  const lineReady = Boolean(b.lineChannelId && b.lineChannelSecret);

  if (!c.enabled) {
    return (
      <Shell shopName={shop.shopName}>
        <p className="card text-center text-[14px] leading-relaxed text-soft">現在スマホでのチェックインは受け付けていません。ご来店の際はスタッフにお声がけください。</p>
      </Shell>
    );
  }

  if (!member) {
    const next = encodeURIComponent(CHECKIN_PATH);
    return (
      <Shell shopName={shop.shopName}>
        <p className="text-[14px] leading-relaxed text-soft">
          ご来店ありがとうございます。LINE でログインすると、ご予約の確認とチェックインが完了します。初めての方もそのままご登録いただけます。
        </p>
        {lineReady ? (
          <a
            href={`/api/auth/line/login?next=${next}`}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#06C755] text-[16px] font-semibold text-white hover:bg-[#05b34c]"
          >
            LINE でログインしてチェックイン
          </a>
        ) : (
          <p className="card text-center text-[14px] text-soft">現在 LINE ログインを準備中です。スタッフにお声がけください。</p>
        )}
        {process.env.NODE_ENV === "development" && (
          <a href={`/api/auth/line/dev?next=${next}`} className="btn-ghost w-full">
            開発用ログイン（next dev のみ）
          </a>
        )}
      </Shell>
    );
  }

  const today = jstDate();
  const todays = await db.query.reservations.findMany({
    where: and(eq(reservations.customerId, member.id), eq(reservations.date, today), inArray(reservations.status, ["booked", "checked_in", "in_service", "done"])),
    orderBy: [asc(reservations.startMin)],
    with: { menus: true },
  });

  if (sp.done === "1") {
    const arrived = todays.find((r) => r.status !== "booked");
    return (
      <Shell shopName={shop.shopName}>
        <div className="rounded-2xl border border-primary bg-accent-soft px-5 py-6 text-center">
          <p className="text-[20px] font-semibold">受付が完了しました</p>
          <p className="mt-2 text-[14px] leading-relaxed">スタッフがご案内しますので、そのままお待ちください。</p>
        </div>
        <div className="card text-[14px] leading-relaxed">
          <p className="font-medium">{member.name} 様</p>
          {arrived ? (
            <p className="mt-1 text-soft">
              本日のご予約: {minToHm(arrived.startMin)}〜 ・ {menuLabel(arrived.menus)}
            </p>
          ) : (
            <p className="mt-1 text-soft">本日のご予約はありません。メニューと時間はスタッフがご案内のうえ決めさせていただきます。</p>
          )}
        </div>
      </Shell>
    );
  }

  const booked = todays.filter((r) => r.status === "booked");
  const already = todays.find((r) => r.status !== "booked");
  return (
    <Shell shopName={shop.shopName}>
      <div className="card space-y-1 text-[14px] leading-relaxed">
        <p className="text-[16px] font-medium">{member.name === PLACEHOLDER_MEMBER_NAME ? "はじめまして" : `${member.name} 様`}</p>
        {already ? (
          <p className="text-success">本日はすでに受付済みです（{minToHm(already.startMin)}〜）。スタッフがご案内します。</p>
        ) : booked.length === 1 ? (
          <p className="text-soft">
            本日のご予約: {minToHm(booked[0].startMin)}〜 ・ {menuLabel(booked[0].menus)}
          </p>
        ) : booked.length > 1 ? (
          <p className="text-soft">本日のご予約が複数あります。チェックイン後、スタッフが確認します。</p>
        ) : (
          <p className="text-soft">本日のご予約はありません。チェックインだけで受付は完了し、メニューや時間はスタッフがご案内のうえ決めます。</p>
        )}
      </div>
      {!already && <CheckinForm needName={member.name === PLACEHOLDER_MEMBER_NAME} phone={member.phone} />}
    </Shell>
  );
}

function Shell({ shopName, children }: { shopName: string; children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow mb-2">CHECK-IN</p>
        <h1 className="text-[20px] font-semibold tracking-tight">{shopName} チェックイン</h1>
      </div>
      {children}
    </div>
  );
}
