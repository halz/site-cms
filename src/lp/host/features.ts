// このアプリで使える LP の機能。サーバーの処理を読まないので、どこからでも読める。
//   LP 機能がアプリの中心なのでいつもオン。メニュー・スタッフ・プロモーション(サロン時代のデータ)は使わない
import type { LpFeatures } from "@/lp/core/ports";
import type { LpSourceName } from "@/lp/core/sources";

const SOURCES: readonly LpSourceName[] = ["shop", "booking", "map", "instagram", "googleReviews", "sns"];

export function lpFeatures(): LpFeatures {
  return { alwaysOn: true, sources: SOURCES, webBooking: false };
}

const MYCRM_SOURCES: readonly LpSourceName[] = ["menus", "staff", "promotions"];

/**
 * MyCRM と連携していて、1 回以上取り込めているとき(connected)は、メニュー・スタッフ・プロモーションも使える。
 * そうでなければ lpFeatures() と同じ(純関数。DB は読まない。connected を決めるのは差し込み口の features())
 */
export function lpFeaturesFor(connected: boolean): LpFeatures {
  const base = lpFeatures();
  if (!connected) return base;
  return { ...base, sources: [...base.sources, ...MYCRM_SOURCES], managedBy: "mycrm" };
}
