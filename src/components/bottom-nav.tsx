"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarIcon, ChartIcon, ChatIcon, HomeIcon, UsersIcon } from "./icons";

const TABS = [
  { href: "/", label: "ホーム", Icon: HomeIcon },
  { href: "/reservations", label: "予約", Icon: CalendarIcon },
  { href: "/customers", label: "顧客", Icon: UsersIcon },
  { href: "/messages", label: "連絡", Icon: ChatIcon },
  { href: "/reports", label: "売上", Icon: ChartIcon },
];

export function BottomNav({ pendingMessages }: { pendingMessages: number }) {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 lg:hidden border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-3xl grid-cols-5">
        {TABS.map(({ href, label, Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? "text-accent" : "text-muted"}`}
              >
                <Icon />
                {label}
                {href === "/messages" && pendingMessages > 0 && (
                  <span className="absolute top-1 left-1/2 ml-2 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] leading-4 text-white">
                    {pendingMessages}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
