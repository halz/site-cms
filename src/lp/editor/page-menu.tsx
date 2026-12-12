"use client";

import { useEffect, useRef, useState } from "react";
import { TrashIcon } from "@/lp/host/ui";

/**
 * 編集画面の上の「ページのメニュー」(今は「このページを削除」だけ)。公開の権限がある人にだけ出す(呼ぶ側が決める)。
 * ボタンを 1 回押すと開く。Esc・外を押す・項目を選ぶと閉じる。狭い画面でも押せる所は 44px 以上
 */
export function PageMenu({ onDelete, deleting }: { onDelete: () => void; deleting: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        className="btn-icon-ghost max-sm:size-11"
        aria-label="ページのメニュー"
        aria-haspopup="menu"
        aria-expanded={open}
        data-lp-page-menu
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
          <circle cx="3" cy="7" r="1.2" />
          <circle cx="7" cy="7" r="1.2" />
          <circle cx="11" cy="7" r="1.2" />
        </svg>
      </button>
      {open && (
        <div role="menu" aria-label="ページのメニュー" className="absolute top-full right-0 z-30 mt-1 min-w-44 rounded-xl border border-border bg-card p-1 shadow-raised">
          <button
            type="button"
            role="menuitem"
            data-lp-delete-page
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-[13px] whitespace-nowrap text-danger hover:bg-muted disabled:opacity-50"
            disabled={deleting}
            autoFocus
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <TrashIcon />
            このページを削除
          </button>
        </div>
      )}
    </div>
  );
}
