import type { Metadata } from "next";
import { listBookableMenus } from "@/lib/data/booking";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { getBookingSettings } from "@/lib/settings";
import { MenuPicker } from "./menu-picker";

export const metadata: Metadata = { title: "メニューを選ぶ" };

export default async function BookTopPage({ searchParams }: PageProps<"/book">) {
  const sp = await searchParams;
  const [b, list] = await Promise.all([getBookingSettings(), listBookableMenus()]);
  if (!b.enabled) {
    return <p className="card text-center text-[14px] leading-relaxed text-soft">現在 Web 予約は受け付けていません。お手数ですがお電話でご予約ください。</p>;
  }
  const groups = Object.entries(MENU_CATEGORY_LABELS)
    .map(([k, label]) => ({ label, menus: list.filter((m) => m.category === k) }))
    .filter((g) => g.menus.length);
  const initial = String(sp.m ?? "")
    .split(",")
    .map(Number)
    .filter((n) => list.some((m) => m.id === n));

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow mb-2">STEP 1 / 3</p>
        <h1 className="text-[20px] font-semibold tracking-tight">メニューを選ぶ</h1>
        {b.intro && <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-line text-soft">{b.intro}</p>}
      </div>
      {groups.length ? (
        <MenuPicker groups={groups} initial={initial} />
      ) : (
        <p className="card text-center text-[14px] text-soft">予約できるメニューがありません</p>
      )}
    </div>
  );
}
