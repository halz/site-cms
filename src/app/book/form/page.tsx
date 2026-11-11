import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { availabilityForRange } from "@/lib/data/availability";
import { menusFromParam } from "@/lib/data/book-public";
import { checkSubscriptionBooking } from "@/lib/data/subscriptions";
import { isPhotoStorageReady } from "@/lib/data/reservation-photos";
import { yen } from "@/lib/domain/report";
import { needsPhoneConfirm } from "@/lib/domain/booking";
import { questionsFor } from "@/lib/domain/booking-form";
import { formatDateJa, isValidDate, jstDate, minToHm } from "@/lib/domain/time";
import { getMember, PLACEHOLDER_MEMBER_NAME } from "@/lib/member";
import { getBookingSettings } from "@/lib/settings";
import { BookingForm } from "./booking-form";

export const metadata: Metadata = { title: "お客様情報の入力" };

export default async function BookFormPage({ searchParams }: PageProps<"/book/form">) {
  const sp = await searchParams;
  const d = typeof sp.d === "string" ? sp.d : "";
  const t = Number(sp.t);
  const member = await getMember();
  const [b, menus] = await Promise.all([getBookingSettings(), menusFromParam(sp.m, member?.id)]);
  if (!b.enabled || !menus.length || !isValidDate(d) || !Number.isInteger(t)) redirect("/book");
  // 当日は電話で確認する運用のときは、空き時間と電話ボタンのある日時選択へ戻す
  if (needsPhoneConfirm(d, jstDate(), b.sameDayByPhone)) redirect(`/book/slot?${new URLSearchParams({ m: menus.map((x) => x.id).join(","), d, from: d })}`);
  const m = menus.map((x) => x.id).join(",");
  const view = sp.view === "week" ? "week" : "month";
  const self = `/book/form?${new URLSearchParams({ m, d, t: String(t), view })}`;
  const backHref = `/book/slot?${new URLSearchParams({ m, d, from: d, view })}`;

  if (!member) redirect(`/book/login?next=${encodeURIComponent(self)}`);

  const { days } = await availabilityForRange(menus, d, 1);
  const total = menus.reduce((a, x) => a + x.price, 0);
  const minutes = menus.reduce((a, x) => a + x.durationMin, 0);
  const summary = (
    <div className="card space-y-1.5">
      <p className="text-[18px] font-semibold tabular-nums">
        {formatDateJa(d)} {minToHm(t)}〜
      </p>
      <p className="text-[14px]">{menus.map((x) => x.name).join("・")}</p>
      <p className="text-[13px] text-soft tabular-nums">
        {yen(total)} ・ 約{minutes}分（料金は目安です。髪の長さ・状態により変わることがあります）
      </p>
    </div>
  );

  // サブスクメニュー: この日にその期間の 1 回分が残っているか
  const subError = await checkSubscriptionBooking(member.id, menus.map((x) => x.id), d);
  if (subError) {
    return (
      <div className="space-y-4">
        <h1 className="text-[20px] font-semibold tracking-tight">この日はサブスクをご利用いただけません</h1>
        <p className="text-[14px] leading-relaxed text-soft">{subError}</p>
        <p className="text-[13px] leading-relaxed text-subtle">サブスクは、ご契約の開始日から30日ごとの期間に1回ご利用いただけます。</p>
        <Link href={backHref} className="btn-primary h-11 w-full text-[14px]">
          日時を選び直す
        </Link>
      </div>
    );
  }

  if (!days[0]?.starts.includes(t)) {
    return (
      <div className="space-y-4">
        <h1 className="text-[20px] font-semibold tracking-tight">この時間は予約できません</h1>
        <p className="text-[14px] leading-relaxed text-soft">ほかの方のご予約が入ったか、受付時間を過ぎました。お手数ですが別の時間をお選びください。</p>
        <Link href={backHref} className="btn-primary h-11 w-full text-[14px]">
          日時を選び直す
        </Link>
      </div>
    );
  }

  const visited = await db.query.reservations.findFirst({
    where: and(eq(reservations.customerId, member.id), eq(reservations.status, "done")),
    columns: { id: true },
  });

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow mb-2">STEP 3 / 3</p>
        <h1 className="text-[20px] font-semibold tracking-tight">お客様情報・ご要望</h1>
      </div>
      {summary}
      <BookingForm
        hidden={{ menuIds: m, date: d, start: String(t) }}
        profile={{
          // LINE の表示名で仮登録した名前は、本名を入れてもらうため空欄で出す
          name: member.name === member.lineName || member.name === PLACEHOLDER_MEMBER_NAME ? "" : member.name,
          kana: member.kana ?? "",
          phone: member.phone ?? "",
          birthday: member.birthday ?? "",
        }}
        policy={b.policy}
        summary={summary}
        backHref={backHref}
        today={jstDate()}
        photosEnabled={isPhotoStorageReady()}
        questions={questionsFor(b.questions, !visited)}
      />
    </div>
  );
}
