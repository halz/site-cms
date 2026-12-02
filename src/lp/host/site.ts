// 載っているアプリ(サロンの管理画面)についての決まった値。サーバーの処理を読まないので、編集画面のブラウザ側からも使える
import type { LpSite } from "@/lp/core/ports";

export const lpSite: LpSite = {
  aiPersona: "日本の美容室",
  adminLinks: {
    shop: { href: "/settings", label: "設定 → 店舗・営業時間" },
    menus: { href: "/settings/menus", label: "設定 → メニュー・料金" },
    staff: { href: "/settings/staff", label: "設定 → スタッフ" },
    promotions: { href: "/promotions", label: "プロモーション" },
    instagram: { href: "/settings/instagram", label: "設定 → Instagram 連携" },
    google: { href: "/settings/google", label: "設定 → Google 連携" },
  },
};
