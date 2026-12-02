import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { listCustomersForPicker } from "@/lib/data/customers";
import { getPromoRules } from "@/lib/data/promotions";
import { getActiveMenus } from "@/lib/data/menus";
import { getCheckin } from "@/lib/data/checkins";
import { RESERVATION_CHANNELS, type ReservationChannel } from "@/db/schema";
import { isValidDate, jstDate } from "@/lib/domain/time";
import { listStaff } from "@/lib/data/staff";
import { listSubscriptionMenus, subscriberMenuMap } from "@/lib/data/subscriptions";
import { getSettings } from "@/lib/settings";
import { ReservationForm } from "../reservation-form";

export const metadata: Metadata = { title: "予約登録" };

export default async function NewReservationPage({ searchParams }: PageProps<"/admin/reservations/new">) {
  const sp = await searchParams;
  const [customers, menus, s, rules, staffList, subMenus, subscribers] = await Promise.all([
    listCustomersForPicker(),
    getActiveMenus(),
    getSettings(),
    getPromoRules(),
    listStaff(),
    listSubscriptionMenus(),
    subscriberMenuMap(jstDate()),
  ]);
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : jstDate();
  const start = typeof sp.start === "string" && /^\d{2}:\d{2}$/.test(sp.start) ? sp.start : "";
  let customerId = typeof sp.customer === "string" ? Number(sp.customer) || undefined : undefined;
  const channel = (RESERVATION_CHANNELS as readonly string[]).includes(String(sp.channel)) ? (sp.channel as ReservationChannel) : "phone";
  // 受付待ち(チェックイン)から来た場合: その受付を予約に紐付け、登録と同時に来店済みにする
  const checkin = typeof sp.checkin === "string" ? await getCheckin(Number(sp.checkin)) : null;
  const checkinId = checkin?.status === "waiting" ? checkin.id : undefined;
  if (checkinId) customerId = checkin!.customerId;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="予約登録" back={`/admin/reservations?date=${date}`} />
      <ReservationForm
        customers={customers}
        menus={menus}
        subscriptionMenus={subMenus.map((m) => ({ ...m, price: 0 }))}
        subscribers={subscribers}
        slotStepMin={s.slotStepMin}
        rules={rules}
        initial={{ date, start, customerId, menuIds: [], channel, checkinId, staffId: typeof sp.staff === "string" ? Number(sp.staff) || undefined : undefined }}
        staff={staffList}
      />
    </div>
  );
}
