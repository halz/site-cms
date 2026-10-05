import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { listCustomersForPicker } from "@/lib/data/customers";
import { getPromoRules } from "@/lib/data/promotions";
import { getActiveMenus } from "@/lib/data/menus";
import { isValidDate, jstDate } from "@/lib/domain/time";
import { getSettings } from "@/lib/settings";
import { ReservationForm } from "../reservation-form";

export const metadata: Metadata = { title: "予約登録" };

export default async function NewReservationPage({ searchParams }: PageProps<"/reservations/new">) {
  const sp = await searchParams;
  const [customers, menus, s, rules] = await Promise.all([
    listCustomersForPicker(),
    getActiveMenus(),
    getSettings(),
    getPromoRules(),
  ]);
  const date = typeof sp.date === "string" && isValidDate(sp.date) ? sp.date : jstDate();
  const start = typeof sp.start === "string" && /^\d{2}:\d{2}$/.test(sp.start) ? sp.start : "";
  const customerId = typeof sp.customer === "string" ? Number(sp.customer) || undefined : undefined;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="予約登録" back={`/reservations?date=${date}`} />
      <ReservationForm
        customers={customers}
        menus={menus}
        slotStepMin={s.slotStepMin}
        rules={rules}
        initial={{ date, start, customerId, menuIds: [], channel: "phone" }}
      />
    </div>
  );
}
