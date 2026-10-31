"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BellIcon, BoxIcon, CalendarIcon, ChatIcon, ChartIcon, ReceiptIcon, ScanIcon } from "@/components/icons";

export type NotificationItem = {
  key: string;
  kind: "message" | "checkout" | "report" | "stock" | "request" | "waiting";
  title: string;
  detail: string;
  href: string;
  count: number;
};

const KIND_ICON = { message: ChatIcon, checkout: ReceiptIcon, report: ChartIcon, stock: BoxIcon, request: CalendarIcon, waiting: ScanIcon } as const;

/** ヘッダーの通知ベル: 対応待ちの連絡・会計・日報・在庫をまとめて表示 */
export function Notifications({ items }: { items: NotificationItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const total = items.reduce((a, i) => a + i.count, 0);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`通知 ${total}件`}
        aria-expanded={open}
        className="btn-icon relative data-[open=true]:bg-muted"
        data-open={open}
      >
        <BellIcon />
        {total > 0 && <span className="absolute top-[7px] right-[7px] size-1.5 rounded-full bg-danger ring-2 ring-secondary" />}
      </button>
      {open && (
        <div className="animate-pop absolute top-[calc(100%+8px)] right-0 z-40 w-[min(380px,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line-strong bg-popover shadow-overlay">
          <div className="flex h-12 items-center gap-2 border-b border-line-strong px-4">
            <h2 className="text-[15px] font-medium">通知</h2>
            {total > 0 && <span className="count-badge">{total}</span>}
          </div>
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-muted text-subtle">
                <BellIcon />
              </span>
              <p className="text-[14px] font-medium">対応待ちはありません</p>
              <p className="text-[12px] text-subtle">連絡・会計・日報・在庫はすべて片付いています</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5 p-1.5">
              {items.map((i) => {
                const Icon = KIND_ICON[i.kind];
                return (
                  <li key={i.key}>
                    <Link
                      href={i.href}
                      onClick={() => setOpen(false)}
                      className="relative flex items-start gap-3 rounded-lg p-3 transition-colors hover:bg-hover"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-icon shadow-raised">
                        <Icon />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] leading-snug font-medium">{i.title}</span>
                        <span className="mt-0.5 block text-[12px] leading-snug text-subtle">{i.detail}</span>
                      </span>
                      <span className="count-badge mt-0.5">{i.count}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
