import type { Metadata } from "next";
import { bookableMenusFor } from "@/lib/data/book-public";
import { subscriptionsWithState } from "@/lib/data/subscriptions";
import { CYCLE_STATE_LABELS } from "@/lib/domain/subscription";
import { formatDateJa, jstDate } from "@/lib/domain/time";
import { getMember } from "@/lib/member";
import { MENU_CATEGORY_LABELS } from "@/lib/labels";
import { getBookingSettings } from "@/lib/settings";
import { MenuPicker } from "./menu-picker";

export const metadata: Metadata = { title: "メニューを選ぶ" };

export default async function BookTopPage({ searchParams }: PageProps<"/book">) {
  const sp = await searchParams;
  // ログイン中で、使えるサブスクに加入していれば、サブスクメニューを 0 円で先頭に出す(未加入の方には出さない)
  const member = await getMember();
  const today = jstDate();
  const [b, list, subs] = await Promise.all([getBookingSettings(), bookableMenusFor(member?.id, today), member ? subscriptionsWithState(member.id, today) : Promise.resolve([])]);
  if (!b.enabled) {
    return <p className="card text-center text-[14px] leading-relaxed text-soft">現在 Web 予約は受け付けていません。お手数ですがお電話でご予約ください。</p>;
  }
  const subMenus = list
    .filter((m) => m.isSubscription)
    .map((m) => {
      const s = subs.find((x) => x.menuId === m.id && x.state !== "ended");
      const note = s?.cycle ? `今の期間 ${formatDateJa(s.cycle.from)}〜${formatDateJa(s.cycle.to)} ・ ${CYCLE_STATE_LABELS[s.state]}` : "ご契約の開始日から30日ごとに1回ご利用いただけます";
      return { ...m, note };
    });
  const groups = [
    ...(subMenus.length ? [{ label: "ご契約中のサブスク", menus: subMenus }] : []),
    ...Object.entries(MENU_CATEGORY_LABELS)
      .map(([k, label]) => ({ label, menus: list.filter((m) => !m.isSubscription && m.category === k) }))
      .filter((g) => g.menus.length),
  ];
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
