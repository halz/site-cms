"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; badge?: number; exact?: boolean };
type Group = { title: string; items: Item[] };

export function Sidebar({
  shopName,
  pendingMessages,
  awaitingCheckout,
}: {
  shopName: string;
  pendingMessages: number;
  awaitingCheckout: number;
}) {
  const pathname = usePathname();
  const groups: Group[] = [
    {
      title: "今日の業務",
      items: [
        { href: "/", label: "ダッシュボード", exact: true },
        { href: "/reservations", label: "予約" },
        { href: "/checkout", label: "会計待ち", badge: awaitingCheckout },
      ],
    },
    { title: "お客様", items: [{ href: "/customers", label: "顧客・カルテ" }] },
    {
      title: "集客・販促",
      items: [
        { href: "/messages", label: "連絡", badge: pendingMessages },
        { href: "/promotions", label: "プロモーション" },
      ],
    },
    {
      title: "経営",
      items: [
        { href: "/reports", label: "日報", exact: true },
        { href: "/reports/monthly", label: "月次・CSV" },
      ],
    },
    {
      title: "設定",
      items: [
        { href: "/settings/menus", label: "メニュー" },
        { href: "/settings", label: "店舗・テンプレート", exact: true },
      ],
    },
  ];
  const isActive = (i: Item) => (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`));

  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <Link href="/" className="flex h-16 items-center gap-2 border-b border-line px-5">
        <span className="flex size-8 items-center justify-center rounded-lg bg-accent font-serif text-lg font-bold text-accent-ink">
          {shopName.slice(0, 1)}
        </span>
        <span className="font-serif text-lg font-bold text-accent">{shopName}</span>
        <span className="text-xs text-muted">管理</span>
      </Link>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="mb-1 px-2 text-[11px] font-bold tracking-wider text-muted">{g.title}</p>
            <ul className="space-y-0.5">
              {g.items.map((i) => {
                const active = isActive(i);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      className={`flex items-center rounded-lg px-3 py-2 text-sm ${active ? "bg-accent-soft font-bold text-accent" : "text-ink hover:bg-surface-2"}`}
                    >
                      <span className="flex-1">{i.label}</span>
                      {!!i.badge && (
                        <span className="min-w-5 rounded-full bg-danger px-1.5 text-center text-[11px] leading-5 font-semibold text-white">
                          {i.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
