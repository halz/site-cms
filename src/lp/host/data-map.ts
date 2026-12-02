// サロンの管理画面のデータを、LP に出す形に写す(純関数)。
// 行をそのまま広げず、LP に出す項目だけを 1 つずつ写す。ここに書いていない項目(原価・連絡先・メモなど)は LP 側に渡らない。
// 写す項目は __tests__/data-map.test.ts で固定している(項目を足すときは、LP に出してよいものかを確かめてからテストも直す)
import type { LpData } from "@/lp/core/doc";

export const mapShop = (s: { shopName: string; shopPhone: string; shopAddress: string; openMin: number; closeMin: number; closedWeekdays: number[] }): LpData["shop"] => ({
  name: s.shopName,
  phone: s.shopPhone,
  address: s.shopAddress,
  openMin: s.openMin,
  closeMin: s.closeMin,
  closedWeekdays: s.closedWeekdays,
});

export const mapMenu = (m: { id: number; name: string; category: string; price: number; durationMin: number; description: string | null }): LpData["menus"][number] => ({
  id: m.id,
  name: m.name,
  category: m.category,
  price: m.price,
  durationMin: m.durationMin,
  description: m.description,
});

/** instagram = 「Instagram 連携」で入れた、そのスタッフのアカウント名(無ければ null) */
export const mapStaff = (s: { id: number; name: string; role: string | null }, instagram: string | null): LpData["staff"][number] => ({ id: s.id, name: s.name, role: s.role, instagram });

/**
 * プロモーション。slots = スロットごとの対象メニューの ID(各スロットから 1 つずつ選ぶセット)。
 * regularPrice = 通常価格の合計(スロットごとに、対象メニューのいちばん高い価格)
 */
export function mapPromotion(
  p: { id: number; name: string; setPrice: number; startDate: string | null; endDate: string | null; items: { menuId: number; menu: { name: string; price: number } | null }[] },
  slots: number[][],
): LpData["promotions"][number] {
  const menuOf = (id: number) => p.items.find((i) => i.menuId === id)?.menu;
  return {
    id: p.id,
    name: p.name,
    setPrice: p.setPrice,
    regularPrice: slots.reduce((sum, slot) => sum + Math.max(0, ...slot.map((id) => menuOf(id)?.price ?? 0)), 0),
    menuText: slots.map((slot) => slot.map((id) => menuOf(id)?.name ?? "").filter(Boolean).join(" / ")).join(" ＋ "),
    startDate: p.startDate,
    endDate: p.endDate,
  };
}
