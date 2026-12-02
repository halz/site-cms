import {
  BoxIcon,
  CalendarIcon,
  CameraIcon,
  ClipboardIcon,
  ChartIcon,
  ChatIcon,
  GearIcon,
  HomeIcon,
  MonitorIcon,
  ReceiptIcon,
  ScanIcon,
  ScissorsIcon,
  ShieldIcon,
  TableIcon,
  TagIcon,
  TruckIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/icons";
import { InstagramIcon, MapPinIcon, SparkleIcon, StarIcon } from "@/components/editor-icons";

export type BadgeKey = "messages" | "checkout" | "lowStock" | "requests" | "waiting";
/**
 * 設定で丸ごとオン・オフできる機能(off のときはメニューに出さない)。god = オーナー(Godmode)だけに出すメニュー。
 * salon = サロンの管理画面だけのメニュー(CMS モード = APP_MODE=cms では出さない。src/lib/app-mode.ts)
 */
export type Feature = "checkin" | "god" | "sms" | "lp" | "salon";
export type NavItem = {
  href: string;
  label: string;
  Icon: (p: { className?: string }) => React.ReactElement;
  exact?: boolean;
  badge?: BadgeKey;
  feature?: Feature;
};
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    // バッジの付く「今日やること」と、毎日開く顧客カルテを一か所に
    title: "今日の業務",
    items: [
      { href: "/", label: "ダッシュボード", Icon: HomeIcon, exact: true, feature: "salon" },
      { href: "/reservations", label: "予約", Icon: CalendarIcon, badge: "requests", feature: "salon" },
      { href: "/reception", label: "受付", Icon: ScanIcon, badge: "waiting", feature: "checkin" },
      { href: "/checkout", label: "会計待ち", Icon: ReceiptIcon, badge: "checkout", feature: "salon" },
      { href: "/messages", label: "連絡", Icon: ChatIcon, badge: "messages", feature: "salon" },
      { href: "/customers", label: "顧客・カルテ", Icon: UsersIcon, feature: "salon" },
    ],
  },
  {
    title: "在庫",
    items: [
      { href: "/inventory", label: "在庫品目", Icon: BoxIcon, badge: "lowStock", feature: "salon" },
      { href: "/stocktake", label: "棚卸し", Icon: ClipboardIcon, feature: "salon" },
      { href: "/purchases", label: "仕入伝票", Icon: CameraIcon, feature: "salon" },
      { href: "/suppliers", label: "仕入先", Icon: TruckIcon, feature: "salon" },
    ],
  },
  {
    title: "経営",
    items: [
      { href: "/sales", label: "会計履歴", Icon: ReceiptIcon, feature: "salon" },
      { href: "/reports", label: "日報", Icon: ChartIcon, exact: true, feature: "salon" },
      { href: "/reports/monthly", label: "月次・CSV", Icon: TableIcon, feature: "salon" },
      { href: "/reports/inventory", label: "在庫レポート", Icon: WalletIcon, feature: "salon" },
      { href: "/marketing", label: "口コミ・集客", Icon: StarIcon, feature: "lp" },
    ],
  },
  {
    title: "設定",
    items: [
      { href: "/settings", label: "店舗・営業時間", Icon: GearIcon, exact: true },
      { href: "/settings/menus", label: "メニュー・料金", Icon: ScissorsIcon, feature: "salon" },
      { href: "/settings/staff", label: "スタッフ", Icon: UsersIcon, feature: "salon" },
      { href: "/promotions", label: "プロモーション", Icon: TagIcon, feature: "salon" },
      { href: "/lp", label: "LP 作成", Icon: MonitorIcon, feature: "lp" },
      { href: "/settings/instagram", label: "Instagram 連携", Icon: InstagramIcon, feature: "lp" },
      { href: "/settings/google", label: "Google 連携", Icon: MapPinIcon, feature: "lp" },
      { href: "/settings/booking", label: "Web 予約", Icon: CalendarIcon, feature: "salon" },
      { href: "/settings/line", label: "LINE 連携", Icon: ChatIcon, feature: "salon" },
      { href: "/settings/checkin", label: "チェックイン", Icon: ScanIcon, feature: "salon" },
      { href: "/settings/sms", label: "SMS 連携", Icon: ChatIcon, feature: "sms" },
      { href: "/settings/ai", label: "AI 連携", Icon: SparkleIcon, feature: "god" },
      { href: "/settings/permissions", label: "権限", Icon: ShieldIcon, feature: "god" },
      { href: "/audit", label: "監査ログ", Icon: ClipboardIcon, feature: "god" },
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
      const hit = i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(`${i.href}/`);
      if (hit && (!best || i.href.length > best.href.length)) best = i;
    }
  return best?.label ?? "";
}
