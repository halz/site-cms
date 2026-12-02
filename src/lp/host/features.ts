// このアプリ(載っているアプリ)で使える LP の機能。サーバーの処理を読まないので、どこからでも読める。
//   サロンの管理画面: LP 機能は Godmode でオン・オフ。お店のデータはすべて用意できる
//   CMS モード(APP_MODE=cms): LP 機能がアプリの中心なのでいつもオン。メニュー・スタッフ・プロモーションは無い
import { isCmsMode } from "@/lib/app-mode";
import type { LpFeatures } from "@/lp/core/ports";
import type { LpSourceName } from "@/lp/core/sources";

const ALL_SOURCES: readonly LpSourceName[] = ["shop", "booking", "map", "instagram", "googleReviews", "menus", "staff", "promotions"];
const CMS_SOURCES: readonly LpSourceName[] = ["shop", "booking", "map", "instagram", "googleReviews"];

/** 環境変数(APP_MODE)で決まるので、使うたびに読む */
export function lpFeatures(): LpFeatures {
  const cms = isCmsMode();
  return { alwaysOn: cms, sources: cms ? CMS_SOURCES : ALL_SOURCES, webBooking: !cms };
}
