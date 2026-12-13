"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { AlertIcon, ClockIcon, RedoIcon, TrashIcon, UploadIcon } from "@/lp/host/ui";

/** 幅 640 未満で、上の帯から「···」の中へ移すもの。幅 640 以上では帯にそのまま出るので、メニューには出さない */
export type PageMenuExtras = {
  /** 「やり直す」(やり直すものが無いときは disabled。押せない) */
  redo: { disabled: boolean; onClick: () => void };
  /** 「履歴」(履歴の画面を開く・閉じる) */
  history: { onClick: () => void };
  /** 「未入力・見本の文の一覧(N)」(N が 0 のときは行を出さない) */
  fix: { count: number; onClick: () => void };
  /** 保存に失敗したときだけ「もう一度保存」(帯には、狭い幅では文だけを出す) */
  retrySave: (() => void) | null;
  /** 保存に失敗した理由の全部の文(「もう一度保存」の行のすぐ上に、折り返して出す。帯には幅 640 未満で短い文しか出ないため) */
  retryReason?: string;
};

const ITEM = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-[13px] whitespace-nowrap hover:bg-muted disabled:opacity-50";

/**
 * 編集画面の上の「ページのメニュー」。
 * ・幅 640 以上: 「このページを削除」だけ。公開の権限がある人にだけ出す(onDelete を渡す)
 * ・幅 640 未満: 上の帯に入らない「やり直す・履歴・未入力の一覧(・もう一度保存)」も入れる。誰にでも出す(削除の行は onDelete があるときだけ)
 * ボタンを 1 回押すと開く(開いた直後のキーボードの位置は、ボタンのまま。↓ か Tab で項目へ移る。↑↓ で行を移る)。
 * Esc・外を押す・項目を選ぶ・Tab で外へ出る、と閉じる。押せる所は、狭い画面で 44px 以上。
 * onDelete が false を返したとき(確認でやめたとき)と、削除に失敗したとき(failedTick が増えたとき)は、キーボードの位置をボタンへ戻す
 */
export function PageMenu({
  onDelete,
  deleting,
  failedTick = 0,
  extras,
}: {
  onDelete?: () => boolean | void;
  deleting: boolean;
  failedTick?: number;
  extras?: PageMenuExtras;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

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

  /** いま見えていて押せる行(幅によって見えない行・押せない行は、キーボードの移動から外す) */
  const items = () => Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []).filter((b) => !b.disabled && b.getClientRects().length > 0);

  /** 行を選んだ: メニューを閉じて、キーボードの位置を「···」へ戻す(行が消えるので) */
  const pick = (run: () => void) => () => {
    setOpen(false);
    trigger.current?.focus();
    run();
  };

  const reasonId = useId();
  const row = (key: string, label: ReactNode, icon: ReactNode, onClick: () => void, disabled = false, describedBy?: string) => (
    <button key={key} type="button" role="menuitem" className={`${ITEM} sm:hidden`} disabled={disabled} aria-describedby={describedBy} onClick={pick(onClick)}>
      {icon}
      {label}
    </button>
  );

  const hasExtras = !!extras;
  return (
    <div
      ref={root}
      className={`relative ${onDelete ? "" : "sm:hidden"}`}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        if (!open) {
          if (e.key !== "ArrowDown") return;
          e.preventDefault();
          setOpen(true);
          return;
        }
        e.preventDefault();
        const list = items();
        if (!list.length) return;
        const at = list.indexOf(document.activeElement as HTMLButtonElement);
        // ボタンの上(まだ項目に入っていない)で ↓ = 最初の行。↑ = 最後の行。行の上では、ひとつ下・上へ(端で止まる)
        const next = at < 0 ? (e.key === "ArrowDown" ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)));
        list[next]?.focus();
      }}
      // Tab でメニューの外へ出たら閉じる(次の行き先は、ブラウザの動きのまま)
      onBlur={(e) => {
        if (open && e.relatedTarget instanceof Node && !root.current?.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="btn-icon-ghost relative max-sm:size-11 sm:size-8 sm:text-foreground"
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
        {/* 保存に失敗しているとき、狭い幅ではメニューの中に「もう一度保存」があることを、赤い点で知らせる */}
        {extras?.retrySave && <span className="absolute top-2 right-2 size-2 rounded-full bg-danger sm:hidden" aria-hidden data-testid="menu-save-error-dot" />}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="ページのメニュー"
          className="absolute top-full right-0 z-30 mt-1 min-w-44 rounded-xl border border-border bg-card p-1 shadow-raised max-sm:right-1 max-sm:w-60 max-sm:max-w-[calc(100vw-16px)]"
        >
          {extras?.retrySave && extras.retryReason && (
            <p id={reasonId} className="px-3 pt-2 pb-1 text-[12px] leading-snug text-danger sm:hidden" data-testid="menu-save-error-reason">
              {extras.retryReason}
            </p>
          )}
          {extras?.retrySave && row("retry", "もう一度保存", <UploadIcon />, extras.retrySave, false, extras.retryReason ? reasonId : undefined)}
          {extras && row("redo", "やり直す", <RedoIcon />, extras.redo.onClick, extras.redo.disabled)}
          {extras && row("history", "履歴", <ClockIcon />, extras.history.onClick)}
          {extras && extras.fix.count > 0 && row("fix", `未入力・見本の文の一覧(${extras.fix.count})`, <AlertIcon />, extras.fix.onClick)}
          {hasExtras && onDelete && <div role="separator" className="my-1 border-t border-border sm:hidden" />}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              data-lp-delete-page
              className={`${ITEM} text-danger`}
              disabled={deleting}
              onClick={() => {
                setOpen(false);
                if (onDelete() === false) trigger.current?.focus();
              }}
            >
              <TrashIcon />
              このページを削除
            </button>
          )}
        </div>
      )}
    </div>
  );
}
