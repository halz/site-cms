"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { MenuIcon, SearchIcon, XIcon } from "@/components/icons";
import { openCommandMenu } from "./command-menu";
import { titleFor } from "./nav";
import { Notifications, type NotificationItem } from "./notifications";
import { SidebarContent, type Badges, type Features } from "./sidebar";

export function AppHeader({
  shopName,
  badges,
  features,
  notifications,
  god = false,
}: {
  shopName: string;
  /** オーナー専用の全権限(Godmode)でログイン中 */
  god?: boolean;
  badges: Badges;
  features: Features;
  notifications: NotificationItem[];
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const isMac = useSyncExternalStore(
    () => () => {},
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => true,
  );
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <>
      <header className="flex h-[58px] shrink-0 items-center gap-2 border-b border-border px-4">
        <button type="button" className="btn-icon lg:hidden" aria-label="メニュー" onClick={() => setMenuOpen(true)}>
          <MenuIcon />
        </button>
        <h1 className="min-w-0 truncate text-[16px] leading-none font-medium">{titleFor(pathname)}</h1>

        <div className="ml-auto flex items-center gap-2">
          {god && (
            <span
              className="chip shrink-0 border border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] font-semibold text-[var(--tag-purple-text)]"
              title="オーナー専用の全権限でログイン中（会計の修正・削除と履歴が使えます）"
            >
              Godmode
            </span>
          )}
          <button
            type="button"
            onClick={openCommandMenu}
            aria-keyshortcuts="Meta+K Control+K"
            className="btn-icon md:w-auto md:justify-start md:gap-2 md:px-3 md:pr-1.5"
          >
            <SearchIcon />
            <span className="hidden text-[12px] md:inline">検索</span>
            <span className="kbd hidden md:inline-flex">{isMac ? "⌘K" : "Ctrl K"}</span>
          </button>
          <Notifications items={notifications} />
          <Link
            href="/admin/settings"
            className="btn-secondary hidden gap-1.5 pr-3 pl-1.5 sm:inline-flex"
            title="店舗設定"
          >
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              {shopName.slice(0, 1)}
            </span>
            {shopName}
          </Link>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="メニュー">
          <div className="animate-fade absolute inset-0 bg-[var(--overlay)] backdrop-blur-[6px]" onClick={() => setMenuOpen(false)} />
          <div className="animate-slide-left absolute inset-y-0 left-0 w-[264px] max-w-[85vw] border-r border-line-strong bg-sidebar shadow-overlay">
            <button
              type="button"
              className="btn-icon-ghost absolute top-3.5 right-3 z-10"
              aria-label="閉じる"
              onClick={() => setMenuOpen(false)}
            >
              <XIcon />
            </button>
            <SidebarContent shopName={shopName} badges={badges} features={features} onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
