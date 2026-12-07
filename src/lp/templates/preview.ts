// 見本の縮小表示・「大きく見る」に渡すお店のデータ。純粋な関数

import type { LpData } from "@/lp/core/doc";
import type { LpTemplate } from "./types";

/**
 * お店の情報(店名)がまだ空のときは、見本の「例のお店」の情報で描く(実在しない名前・住所・電話)。
 * 予約のボタンも出るよう、例のときは予約を「あり」にする(押せない画面なので行き先は # のまま)。
 * usingExample = 例で描いている(画面に「例のお店の情報で表示しています」を出す)
 */
export function previewData(real: LpData, t: LpTemplate): { data: LpData; usingExample: boolean } {
  if (real.shop.name.trim()) return { data: real, usingExample: false };
  const { name, address, phone, openMin, closeMin, closedWeekdays } = t.sampleShop;
  return { data: { ...real, shop: { name, address, phone, openMin, closeMin, closedWeekdays }, booking: { enabled: true, url: "#" } }, usingExample: true };
}
