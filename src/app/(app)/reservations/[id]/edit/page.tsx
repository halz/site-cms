import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { listCustomersForPicker } from "@/lib/data/customers";
import { getPromoRules } from "@/lib/data/promotions";
import { getAllMenus } from "@/lib/data/menus";
import { getReservation } from "@/lib/data/reservations";
import { minToHm } from "@/lib/domain/time";
import { listStaff } from "@/lib/data/staff";
import { getSettings } from "@/lib/settings";
import { ReservationForm } from "../../reservation-form";

export const metadata: Metadata = { title: "予約変更" };

export default async function EditReservationPage({ params }: PageProps<"/reservations/[id]/edit">) {
  const { id } = await params;
  const r = await getReservation(Number(id));
  if (!r) notFound();
  const [customers, allMenus, s, rules, staffList] = await Promise.all([
    listCustomersForPicker(),
    getAllMenus(),
    getSettings(),
    getPromoRules(),
    listStaff(),
  ]);
  // 休止中のメニューでも、この予約で選択済みのものは表示する
  const selectedIds = new Set(r.menus.map((m) => m.menuId));
  const menus = allMenus.filter((m) => m.active || selectedIds.has(m.id));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="予約変更" back={`/reservations/${r.id}`} />
      <ReservationForm
        customers={customers}
        menus={menus}
        slotStepMin={s.slotStepMin}
        rules={rules}
        initial={{
          id: r.id,
          date: r.date,
          start: minToHm(r.startMin),
          durationMin: r.endMin - r.startMin,
          customerId: r.customerId,
          menuIds: r.menus.map((m) => m.menuId).filter((x): x is number => x != null),
          channel: r.channel,
          note: r.note,
          customLines: r.menus.filter((m) => m.menuId == null).map((m) => ({ name: m.name, price: m.price, durationMin: m.durationMin })),
          staffId: r.staffId,
        }}
        staff={staffList}
      />
    </div>
  );
}
