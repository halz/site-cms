"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { LogoutIcon } from "@/components/icons";
import { logout } from "@/app/admin/login/actions";
import { isActive, navFor, type BadgeKey, type Feature } from "./nav";
import { ThemeToggle } from "./theme-toggle";

export type Badges = Partial<Record<BadgeKey, number>>;

export type Features = Record<Feature, boolean>;

export function SidebarContent({ shopName, badges, features, onNavigate }: { shopName: string; badges: Badges; features: Features; onNavigate?: () => void }) {
  const pathname = usePathname();
  const nav = navFor(features);
  return (
    <div className="flex h-full flex-col">
      <Link href="/admin" onClick={onNavigate} className="flex items-center gap-2.5 border-b border-border bg-sidebar-accent p-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-[15px] font-semibold text-foreground shadow-raised">
          {shopName.slice(0, 1)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[14px] leading-none font-medium tracking-[-0.01em]">{shopName}</span>
          <span className="mt-1 block text-[12px] leading-none text-subtle">{features.salon ? "サロン管理" : "サイト管理"}</span>
        </span>
      </Link>

      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {nav.map((g) => (
          <div key={g.title} className="flex flex-col gap-1 border-b border-border p-3">
            <p className="eyebrow px-2 pt-1 pb-1.5">{g.title}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map((item) => {
                const active = isActive(item, pathname);
                const count = item.badge ? badges[item.badge] : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      data-active={active}
                      className="group flex h-[30px] items-center gap-2 rounded-lg px-2 text-[14px] leading-none text-muted-foreground transition-colors duration-150 hover:text-foreground data-[active=true]:bg-muted data-[active=true]:text-foreground data-[active=true]:shadow-raised"
                    >
                      <item.Icon className="size-3.5 text-subtle transition-colors group-hover:text-icon group-data-[active=true]:text-icon" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {!!count && <span className="count-badge">{count}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="flex flex-col gap-2 border-t border-border bg-sidebar-accent p-3">
        <ThemeToggle />
        <form action={logout}>
          <button className="flex h-[30px] w-full items-center gap-2 rounded-lg px-2 text-[14px] text-subtle transition-colors hover:text-foreground">
            <LogoutIcon />
            ログアウト
          </button>
        </form>
      </div>
    </div>
  );
}

const MIN = 200;
const MAX = 400;
const DEFAULT = 248;

/** PC 用サイドバー。右端のつまみで幅を変えられる(200〜400px、保存して次回も反映) */
export function Sidebar(props: { shopName: string; badges: Badges; features: Features }) {
  return (
    <aside className="relative hidden w-(--sidebar-width) shrink-0 border-r border-border bg-sidebar lg:block">
      <SidebarContent {...props} />
      <Resizer />
    </aside>
  );
}

const WIDTH_EVENT = "sidebar-width";

function readWidth() {
  const w = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--sidebar-width"), 10);
  return Number.isFinite(w) ? w : DEFAULT;
}

function subscribeWidth(cb: () => void) {
  window.addEventListener(WIDTH_EVENT, cb);
  return () => window.removeEventListener(WIDTH_EVENT, cb);
}

function Resizer() {
  const width = useSyncExternalStore(subscribeWidth, readWidth, () => DEFAULT);
  const dragging = useRef(false);

  const apply = useCallback((w: number) => {
    const clamped = Math.min(MAX, Math.max(MIN, Math.round(w)));
    document.documentElement.style.setProperty("--sidebar-width", `${clamped}px`);
    try {
      localStorage.setItem("sidebar-width", String(clamped));
    } catch {}
    window.dispatchEvent(new Event(WIDTH_EVENT));
  }, []);

  useEffect(() => {
    const move = (e: PointerEvent) => dragging.current && apply(e.clientX);
    const up = () => {
      dragging.current = false;
      delete document.documentElement.dataset.sidebarResizing;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [apply]);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="サイドバーの幅"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault();
        dragging.current = true;
        document.documentElement.dataset.sidebarResizing = "";
      }}
      onDoubleClick={() => apply(DEFAULT)}
      onKeyDown={(e) => {
        const w = width;
        if (e.key === "ArrowLeft") apply(w - 10);
        else if (e.key === "ArrowRight") apply(w + 10);
        else if (e.key === "Home") apply(MIN);
        else if (e.key === "End") apply(MAX);
        else return;
        e.preventDefault();
      }}
      className="group absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize outline-none"
    >
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-transparent transition-colors group-hover:bg-line-strong group-focus-visible:bg-subtle group-active:bg-subtle" />
    </div>
  );
}
