"use client";

import { useEffect, useRef, useState } from "react";
import { TrashIcon } from "@/lp/host/ui";

/**
 * 編集画面の上の「ページのメニュー」(今は「このページを削除」だけ)。公開の権限がある人にだけ出す(呼ぶ側が決める)。
 * ボタンを 1 回押すと開く(開いた直後のキーボードの位置は、ボタンのまま。↓ か Tab で項目へ移る)。Esc・外を押す・項目を選ぶと閉じる。
 * 狭い画面でも押せる所は 44px 以上。onDelete が false を返したとき(確認でやめたとき)と、削除に失敗したとき(failedTick が増えたとき)は、キーボードの位置をボタンへ戻す
 */
export function PageMenu({ onDelete, deleting, failedTick = 0 }: { onDelete: () => boolean | void; deleting: boolean; failedTick?: number }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLButtonElement>(null);

  // 削除に失敗したら、押したボタン(メニューは閉じていて、項目は無い)へキーボードの位置を戻す
  useEffect(() => {
    if (failedTick > 0) trigger.current?.focus();
  }, [failedTick]);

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
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
        // ↓ で「このページを削除」へ(開いていなければ、まず開く)
        if (e.key !== "ArrowDown" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        if (open) item.current?.focus();
        else setOpen(true);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="btn-icon-ghost max-sm:size-11 sm:size-8 sm:text-foreground"
        aria-label="ページのメニュー"
        title="ページのメニュー"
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
            ref={item}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-[13px] whitespace-nowrap text-danger hover:bg-muted disabled:opacity-50"
            disabled={deleting}
            onClick={() => {
              setOpen(false);
              if (onDelete() === false) trigger.current?.focus();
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
