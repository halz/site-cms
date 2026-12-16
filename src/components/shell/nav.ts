import { ClipboardIcon, GearIcon, MonitorIcon, PlugIcon, ShieldIcon } from "@/components/icons";
import { InstagramIcon, MapPinIcon, SparkleIcon, StarIcon } from "@/components/editor-icons";

/** god = オーナー(Godmode)だけに出すメニュー。lp = LP 作成と Instagram・Google 連携(権限で見られるときだけ)。mycrm = MyCRM とつながっているときだけ */
export type Feature = "god" | "lp" | "mycrm";
export type NavItem = {
  href: string;
  label: string;
  Icon: (p: { className?: string }) => React.ReactElement;
  exact?: boolean;
  feature?: Feature;
};
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "サイト",
    items: [
      { href: "/admin/lp", label: "LP 作成", Icon: MonitorIcon, feature: "lp" },
      { href: "/admin/marketing", label: "口コミ・集客", Icon: StarIcon, feature: "lp" },
    ],
  },
  {
    title: "設定",
    items: [
      { href: "/admin/settings", label: "店舗情報", Icon: GearIcon, exact: true },
      { href: "/admin/settings/instagram", label: "Instagram 連携", Icon: InstagramIcon, feature: "lp" },
      { href: "/admin/settings/google", label: "Google 連携", Icon: MapPinIcon, feature: "lp" },
      { href: "/admin/settings/mycrm-info", label: "MyCRM の情報", Icon: PlugIcon, feature: "mycrm" },
      { href: "/admin/settings/ai", label: "AI 連携", Icon: SparkleIcon, feature: "god" },
      { href: "/admin/settings/mycrm", label: "MyCRM 連携", Icon: PlugIcon, feature: "god" },
      { href: "/admin/settings/api", label: "API", Icon: PlugIcon, feature: "god" },
      { href: "/admin/settings/permissions", label: "権限", Icon: ShieldIcon, feature: "god" },
      { href: "/admin/audit", label: "監査ログ", Icon: ClipboardIcon, feature: "god" },
    ],
  },
];

/** 有効な機能だけのメニュー */
export function navFor(features: Record<Feature, boolean>): NavGroup[] {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.feature || features[i.feature]) })).filter((g) => g.items.length > 0);
}

export function isActive(item: NavItem, pathname: string) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** ヘッダーに出す画面名(最も長く一致したメニュー) */
export function titleFor(pathname: string): string {
  let best: NavItem | null = null;
  for (const g of NAV)
    for (const i of g.items) {
      const hit = i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`);
      if (hit && (!best || i.href.length > best.href.length)) best = i;
    }
  return best?.label ?? "";
}
