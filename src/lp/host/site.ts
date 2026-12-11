// 載っているアプリ(サイトの管理画面)についての決まった値。サーバーの処理を読まないので、編集画面のブラウザ側からも使える
// menus・staff・promotions は、このアプリに専用の画面が無い(保存済みページに残るサロン用セクションの案内だけが使う)ので、設定へ向ける
import type { LpSite } from "@/lp/core/ports";

export const lpSite: LpSite = {
  adminLinks: {
    shop: { href: "/admin/settings", label: "設定 → 店舗情報" },
    menus: { href: "/admin/settings", label: "設定" },
    staff: { href: "/admin/settings", label: "設定" },
    promotions: { href: "/admin/settings", label: "設定" },
    instagram: { href: "/admin/settings/instagram", label: "設定 → Instagram 連携" },
    google: { href: "/admin/settings/google", label: "設定 → Google 連携" },
    sns: { href: "/admin/settings#sns", label: "設定 → SNS・連絡先" },
  },
};

/** 「検索での見つかりやすさ」の「直す」で開く設定の画面(店舗情報・検索と AI への表示・Instagram 連携) */
export const lpSettingsPath = { shop: lpSite.adminLinks.shop.href, search: "/admin/settings/search", instagram: lpSite.adminLinks.instagram.href, sns: "/admin/settings" } as const;
