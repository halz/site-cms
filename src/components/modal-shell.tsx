"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { XIcon } from "./icons";

/**
 * URL で開くモーダル(?sale=12 など)。閉じる(× ・背景・Esc)と closeHref に戻る。
 * スマホでは下からのシート、PC では中央に出す
 */
export function ModalShell({ closeHref, title, meta, children, footer }: { closeHref: string; title: React.ReactNode; meta?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = () => router.replace(closeHref, { scroll: false });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement)) close();
    };
    document.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [router, closeHref]);

  return (
    <div className="animate-fade fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => router.replace(closeHref, { scroll: false })}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="print-area animate-pop flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line-strong bg-popover shadow-overlay outline-none sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-12 shrink-0 items-center gap-2 border-b border-line-strong px-4 py-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-medium">{title}</h2>
            {meta && <div className="mt-0.5 text-[12px] text-subtle">{meta}</div>}
          </div>
          <button type="button" className="btn-icon-ghost print:hidden" onClick={() => router.replace(closeHref, { scroll: false })} aria-label="閉じる">
            <XIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line-strong p-3 pb-[max(12px,env(safe-area-inset-bottom))] print:hidden">{footer}</div>}
      </div>
    </div>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="btn-ghost h-8" onClick={() => window.print()}>
      印刷
    </button>
  );
}
