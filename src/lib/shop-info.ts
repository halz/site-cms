import "server-only";
import { getMycrmActive } from "@/lib/mycrm/store";
import type { MycrmShop } from "@/lib/mycrm/schema";
import { getSettings, type ShopSettings } from "@/lib/settings";

// 店舗情報(店名・電話・住所・営業時間・定休日)を「使う側」へ渡す、たった 1 つの入り口。
// MyCRM と連携していて、取り込んだ内容に店舗情報があるときは、MyCRM の値を使う。MyCMS 自身の値は、消さず・書き換えず、そのまま残す(連携を切れば元に戻る)
//   ・MyCRM の項目が空(電話など)のときは、MyCMS 自身の値を使う
//   ・営業時間と定休日は、1 組として MyCRM のものを使う
// getSettings() は、保存した生の値(設定画面の保存だけが使う)。表示・LP・検索・Google・口コミ AI は、すべてここを通る

export type ShopFrom = { name: boolean; phone: boolean; address: boolean; hours: boolean };
const NONE: ShopFrom = { name: false, phone: false, address: false, hours: false };

/** 純関数: 生の設定に、MyCRM の店舗情報を重ねる(mycrm が無ければ生のまま)。from = どの項目を MyCRM から使ったか */
export function mergeShop(raw: ShopSettings, mycrm: MycrmShop | null | undefined): { effective: ShopSettings; from: ShopFrom } {
  if (!mycrm) return { effective: raw, from: NONE };
  const from: ShopFrom = { name: Boolean(mycrm.name.trim()), phone: Boolean(mycrm.phone.trim()), address: Boolean(mycrm.address.trim()), hours: true };
  return {
    from,
    effective: {
      ...raw,
      shopName: from.name ? mycrm.name : raw.shopName,
      shopPhone: from.phone ? mycrm.phone : raw.shopPhone,
      shopAddress: from.address ? mycrm.address : raw.shopAddress,
      openMin: mycrm.openMin,
      closeMin: mycrm.closeMin,
      closedWeekdays: mycrm.closedWeekdays,
    },
  };
}

/** 生の値・使う値・MyCRM から使った項目(設定画面の「店舗情報」が使う) */
export async function getShopInfo(): Promise<{ raw: ShopSettings; effective: ShopSettings; from: ShopFrom }> {
  const [raw, my] = await Promise.all([getSettings(), getMycrmActive()]);
  return { raw, ...mergeShop(raw, my?.snapshot.shop) };
}

/** 店舗情報を使うところは、ここを呼ぶ(getSettings() を直接呼ばない) */
export async function getEffectiveSettings(): Promise<ShopSettings> {
  return (await getShopInfo()).effective;
}
