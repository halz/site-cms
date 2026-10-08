import {
  BoxIcon,
  CalendarIcon,
  ClipboardIcon,
  ChartIcon,
  ChatIcon,
  GearIcon,
  HomeIcon,
  ReceiptIcon,
  ScissorsIcon,
  TableIcon,
  TagIcon,
  TruckIcon,
  UsersIcon,
} from "@/components/icons";

export type BadgeKey = "messages" | "checkout" | "lowStock" | "requests";
export type NavItem = {
  href: string;
  label: string;
  Icon: (p: { className?: string }) => React.ReactElement;
  exact?: boolean;
  badge?: BadgeKey;
};
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "今日の業務",
    items: [
      { href: "/", label: "ダッシュボード", Icon: HomeIcon, exact: true },
      { href: "/reservations", label: "予約", Icon: CalendarIcon, badge: "requests" },
      { href: "/checkout", label: "会計待ち", Icon: ReceiptIcon, badge: "checkout" },
    ],
  },
  { title: "お客様", items: [{ href: "/customers", label: "顧客・カルテ", Icon: UsersIcon }] },
  {
    title: "集客・販促",
    items: [
      { href: "/messages", label: "連絡", Icon: ChatIcon, badge: "messages" },
      { href: "/promotions", label: "プロモーション", Icon: TagIcon },
    ],
  },
  {
    title: "在庫",
    items: [
      { href: "/inventory", label: "在庫品目", Icon: BoxIcon, badge: "lowStock" },
      { href: "/stocktake", label: "棚卸し", Icon: ClipboardIcon },
      { href: "/purchases", label: "仕入伝票", Icon: ReceiptIcon },
      { href: "/suppliers", label: "仕入先", Icon: TruckIcon },
    ],
  },
  {
    title: "経営",
    items: [
      { href: "/reports", label: "日報", Icon: ChartIcon, exact: true },
      { href: "/reports/monthly", label: "月次・CSV", Icon: TableIcon },
      { href: "/reports/inventory", label: "在庫レポート", Icon: BoxIcon },
    ],
  },
  {
    title: "設定",
    items: [
      { href: "/settings/menus", label: "メニュー", Icon: ScissorsIcon },
      { href: "/settings", label: "店舗・テンプレート", Icon: GearIcon, exact: true },
    ],
  },
];

export function isActive(item: NavItem, pathname: string) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** ヘッダーに出す画面名(最も長く一致したメニュー) */
export function titleFor(pathname: string): string {
  let best: NavItem | null = null;
  for (const g of NAV)
    for (const i of g.items) {
      const hit = i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(`${i.href}/`);
      if (hit && (!best || i.href.length > best.href.length)) best = i;
    }
  return best?.label ?? "";
}
