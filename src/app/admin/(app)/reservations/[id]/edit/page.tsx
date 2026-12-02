import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { listCustomersForPicker } from "@/lib/data/customers";
import { getPromoRules } from "@/lib/data/promotions";
import { getAllMenus } from "@/lib/data/menus";
import { getReservation } from "@/lib/data/reservations";
import { jstDate, minToHm } from "@/lib/domain/time";
import { subscriberMenuMap } from "@/lib/data/subscriptions";
import { listStaff } from "@/lib/data/staff";
import { getSettings } from "@/lib/settings";
import { ReservationForm } from "../../reservation-form";

export const metadata: Metadata = { title: "予約変更" };

export default async function EditReservationPage({ params }: PageProps<"/admin/reservations/[id]/edit">) {
  const { id } = await params;
  const r = await getReservation(Number(id));
  if (!r) redirect(`/admin/reservations/${id}`); // 削除済みなら予約詳細(削除の記録)へ
  const [customers, allMenus, s, rules, staffList, subscribers] = await Promise.all([
    listCustomersForPicker(),
    getAllMenus(),
    getSettings(),
    getPromoRules(),
    listStaff(),
    subscriberMenuMap(jstDate()),
  ]);
  // 休止中のメニューでも、この予約で選択済みのものは表示する。サブスクメニューは加入中のお客様だけ(0 円)
  const selectedIds = new Set(r.menus.map((m) => m.menuId));
  const menus = allMenus.filter((m) => !m.isSubscription && (m.active || selectedIds.has(m.id)));
  const subscriptionMenus = allMenus.filter((m) => m.isSubscription && (m.active || selectedIds.has(m.id))).map((m) => ({ ...m, price: 0 }));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="予約変更" back={`/admin/reservations/${r.id}`} />
      <ReservationForm
        customers={customers}
        menus={menus}
        subscriptionMenus={subscriptionMenus}
        subscribers={subscribers}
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
