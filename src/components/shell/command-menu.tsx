"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SearchIcon } from "@/components/icons";
import { navFor, type Feature } from "./nav";

export const OPEN_COMMAND_EVENT = "open-command-menu";

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_COMMAND_EVENT));
}

/** ⌘K / Ctrl+K で開く検索メニュー(画面) */
export function CommandMenu({ features }: { features: Record<Feature, boolean> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // MyCRM の画面の中では、この検索は使わない(メニューは MyCRM 側にある)
      if (document.documentElement.dataset.embed === "1") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => document.documentElement.dataset.embed !== "1" && setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_COMMAND_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_COMMAND_EVENT, onOpen);
    };
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const itemClass =
    "flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-[14px] text-soft data-[selected=true]:bg-hover-strong data-[selected=true]:text-foreground";
  const groupClass =
    "px-1.5 py-1 [&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-2";

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="検索"
      overlayClassName="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[6px] animate-fade"
      contentClassName="fixed top-[10dvh] left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-[720px] -translate-x-1/2 overflow-hidden rounded-xl border border-line-strong bg-popover shadow-overlay animate-pop"
    >
      <div className="flex h-12 items-center gap-2.5 border-b border-line-strong px-4">
        <SearchIcon className="size-3.5 text-subtle" />
        <Command.Input
          placeholder="画面を検索…"
          className="h-full flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-subtle sm:text-[14px]"
        />
        <span className="kbd">Esc</span>
      </div>
      <Command.List className="max-h-[min(460px,62dvh)] overflow-y-auto overscroll-contain py-1">
        <Command.Empty className="px-4 py-10 text-center text-[13px] text-subtle">見つかりませんでした</Command.Empty>

        <Command.Group heading="画面" className={groupClass}>
          {navFor(features).flatMap((g) => g.items).map((i) => (
            <Command.Item key={i.href} value={`page ${i.label}`} onSelect={() => go(i.href)} className={itemClass}>
              <i.Icon className="size-3.5 text-subtle" />
              {i.label}
            </Command.Item>
          ))}
        </Command.Group>
      </Command.List>
      <div className="hidden h-10 items-center gap-4 border-t border-line-strong px-4 text-[12px] text-subtle sm:flex">
        <span className="flex items-center gap-1.5">
          <span className="kbd">↑</span>
          <span className="kbd">↓</span>
          移動
        </span>
        <span className="flex items-center gap-1.5">
          <span className="kbd">↵</span>
          開く
        </span>
      </div>
    </Command.Dialog>
  );
}
