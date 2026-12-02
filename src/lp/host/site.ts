// 載っているアプリ(サロンの管理画面)についての決まった値。サーバーの処理を読まないので、編集画面のブラウザ側からも使える
import type { LpSite } from "@/lp/core/ports";

export const lpSite: LpSite = {
  adminLinks: {
    shop: { href: "/admin/settings", label: "設定 → 店舗・営業時間" },
    menus: { href: "/admin/settings/menus", label: "設定 → メニュー・料金" },
    staff: { href: "/admin/settings/staff", label: "設定 → スタッフ" },
    promotions: { href: "/admin/promotions", label: "プロモーション" },
    instagram: { href: "/admin/settings/instagram", label: "設定 → Instagram 連携" },
    google: { href: "/admin/settings/google", label: "設定 → Google 連携" },
  },
};
