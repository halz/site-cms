// このアプリで使える LP の機能。サーバーの処理を読まないので、どこからでも読める。
//   LP 機能がアプリの中心なのでいつもオン。メニュー・スタッフ・プロモーション(サロン時代のデータ)は使わない
import type { LpFeatures } from "@/lp/core/ports";
import type { LpSourceName } from "@/lp/core/sources";

const SOURCES: readonly LpSourceName[] = ["shop", "booking", "map", "instagram", "googleReviews", "sns"];

export function lpFeatures(): LpFeatures {
  return { alwaysOn: true, sources: SOURCES, webBooking: false };
}
