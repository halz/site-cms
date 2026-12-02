import "server-only";
import { after } from "next/server";
import { getActiveMenus } from "@/lib/data/menus";
import { getPromotions, toRule } from "@/lib/data/promotions";
import { listStaff } from "@/lib/data/staff";
import { isPromoAvailable } from "@/lib/domain/promotions";
import { withBookingSource } from "@/lib/domain/social";
import { jstDate } from "@/lib/domain/time";
import { getBookingSettings, getSettings } from "@/lib/settings";
import { syncInstagram } from "@/lib/social/instagram";
import { loadSocialLpData } from "@/lib/social/lp-data";
import { getInstagramImage } from "@/lib/social/store";
import type { LpHost } from "@/lp/core/ports";
import type { LpSourceName } from "@/lp/core/sources";
import { getLpSettings } from "@/lp/server/settings";
import { mapMenu, mapPromotion, mapShop, mapStaff } from "./data-map";
import { lpFeatures } from "./features";

// お店のデータの差し込み口(サロンの管理画面の「設定」から LP に自動で反映する内容)

export const data: LpHost["data"] = {
  /** 店舗情報・メニュー・スタッフ・Web 予約・プロモーション・Instagram / Google 連携 */
  async load({ live }) {
    // このアプリに無いデータ(CMS モードのメニュー・スタッフ・プロモーション)は読まず、空にする。サロンの Web 予約も CMS モードには無い
    const has = (n: LpSourceName) => lpFeatures().sources.includes(n);
    const { webBooking } = lpFeatures();
    const [shop, booking, menus, staff, lp, promos] = await Promise.all([
      getSettings(),
      webBooking ? getBookingSettings() : null,
      has("menus") ? getActiveMenus() : [],
      has("staff") ? listStaff() : [],
      getLpSettings(),
      has("promotions") ? getPromotions() : [],
    ]);
    const today = jstDate();
    const social = await loadSocialLpData({ name: shop.shopName, address: shop.shopAddress });
    return {
      shop: mapShop(shop),
      menus: menus.map(mapMenu),
      staff: staff.map((s) => mapStaff(s, social.staffInstagram[String(s.id)] ?? null)),
      // 独自ドメインの LP からは管理画面のドメインの予約ページへ移る(LINE ログインの戻り先がそのドメインのため)。
      // ?from=lp で「LP から来た予約」として数える(口コミ・集客の画面)
      // 予約ボタンの行き先: 外部の予約サイト(LP の設定)があればそこ。無ければ Web 予約(サロンの管理画面だけ)
      booking: lp.bookingUrl
        ? { enabled: true, url: lp.bookingUrl }
        : booking
          ? { enabled: booking.enabled, url: withBookingSource(`${lp.adminOrigin ?? ""}/book`, "lp") }
          : { enabled: false, url: "" },
      map: { ...social.map, live },
      instagram: social.instagram,
      googleReviews: social.googleReviews,
      // いま使えるプロモーションだけ(停止中・期間外は出さない)
      promotions: promos.filter((p) => isPromoAvailable(toRule(p), today)).map((p) => mapPromotion(p, toRule(p).slots)),
    };
  },

  /** Instagram のセクションがあるページなら、1 時間以上たった投稿を表示のあとで取り込み直す(お客様の表示は待たせない) */
  afterPublicView(needed) {
    if (needed.includes("instagram")) after(() => syncInstagram({ staleMinutes: 60 }));
  },

  /** Instagram から取り込んだ投稿の写真 */
  async image(_source, id) {
    const img = await getInstagramImage(id);
    return img ? { contentType: img.contentType, data: new Uint8Array(img.data) } : null;
  },
};
