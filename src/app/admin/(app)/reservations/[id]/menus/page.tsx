import { lineSteps } from "@/lib/domain/steps";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getActiveMenus } from "@/lib/data/menus";
import { getReservation } from "@/lib/data/reservations";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { isInactiveStatus } from "@/lib/labels";
import { MenuEditor } from "./menu-editor";

export const metadata: Metadata = { title: "当日のメニュー変更" };

/** 来店後のメニュー追加・削除・カスタム行。終了時刻と料金を再計算し、後の予約との重なりを確認する */
export default async function ReservationMenusPage({ params }: PageProps<"/admin/reservations/[id]/menus">) {
  const { id } = await params;
  const r = await getReservation(Number(id));
  if (!r) redirect(`/admin/reservations/${id}`); // 削除済みなら予約詳細(削除の記録)へ
  if (r.status === "done" || isInactiveStatus(r.status)) redirect(`/admin/reservations/${r.id}`);
  const menus = await getActiveMenus();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="メニュー変更" back={`/admin/reservations/${r.id}`} meta={<span className="text-[12px] text-subtle">{r.customer.name} 様 ・ {formatDateJa(r.date)} {minToHm(r.startMin)}〜</span>} />
      <MenuEditor
        reservationId={r.id}
        startMin={r.startMin}
        currentDuration={r.endMin - r.startMin}
        initial={r.menus.map((m) => ({ menuId: m.menuId, name: m.name, category: m.category, price: m.price, durationMin: m.durationMin, processStartMin: m.processStartMin, processMin: m.processMin, steps: lineSteps(m), stepsCustom: m.stepsCustom }))}
        menus={menus.map((m) => ({ id: m.id, name: m.name, category: m.category, price: m.price, durationMin: m.durationMin, processStartMin: m.processStartMin, processMin: m.processMin, steps: m.steps }))}
      />
    </div>
  );
}
