"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarIcon, PlusIcon, SearchIcon, UsersIcon } from "@/components/icons";
import { formatDateJa, minToHm } from "@/lib/domain/time";
import { STATUS_LABELS, statusStyle } from "@/lib/labels";
import type { ReservationStatus } from "@/db/schema";
import { navFor, type Feature } from "./nav";

export type CommandCustomer = { id: number; name: string; kana: string | null; phone: string | null };
export type CommandReservation = {
  id: number;
  date: string;
  startMin: number;
  customerName: string;
  menu: string;
  status: ReservationStatus;
};

export const OPEN_COMMAND_EVENT = "open-command-menu";

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_COMMAND_EVENT));
}

/** ⌘K / Ctrl+K で開く検索メニュー(顧客・予約・画面・操作) */
export function CommandMenu({ customers, reservations, features }: { customers: CommandCustomer[]; reservations: CommandReservation[]; features: Record<Feature, boolean> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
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
          placeholder={features.salon ? "顧客名・ふりがな・電話番号、予約、画面を検索…" : "画面を検索…"}
          className="h-full flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-subtle sm:text-[14px]"
        />
        <span className="kbd">Esc</span>
      </div>
      <Command.List className="max-h-[min(460px,62dvh)] overflow-y-auto overscroll-contain py-1">
        <Command.Empty className="px-4 py-10 text-center text-[13px] text-subtle">見つかりませんでした</Command.Empty>

        {/* 予約・顧客はサロンの管理画面だけ(CMS モードでは出さない) */}
        {features.salon && (
          <Command.Group heading="操作" className={groupClass}>
            <Command.Item value="予約を追加 よやく new reservation" onSelect={() => go("/admin/reservations/new")} className={itemClass}>
              <PlusIcon className="size-3.5 text-subtle" />
              予約を追加
            </Command.Item>
            <Command.Item value="顧客を追加 こきゃく new customer" onSelect={() => go("/admin/customers/new")} className={itemClass}>
              <PlusIcon className="size-3.5 text-subtle" />
              顧客を追加
            </Command.Item>
          </Command.Group>
        )}

        {reservations.length > 0 && (
          <Command.Group heading="今後の予約" className={groupClass}>
            {reservations.map((r) => (
              <Command.Item
                key={r.id}
                value={`reservation-${r.id} ${r.customerName} ${r.menu} ${formatDateJa(r.date)}`}
                onSelect={() => go(`/admin/reservations/${r.id}`)}
                className={itemClass}
              >
                <CalendarIcon className="size-3.5 shrink-0 text-subtle" />
                <span className="w-24 shrink-0 text-[12px] text-subtle tabular-nums">
                  {formatDateJa(r.date)} {minToHm(r.startMin)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {r.customerName} 様 <span className="text-[12px] text-subtle">{r.menu}</span>
                </span>
                <span className="chip border" style={statusStyle(r.status)}>
                  {STATUS_LABELS[r.status]}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {features.salon && (
          <Command.Group heading="顧客" className={groupClass}>
            {customers.map((c) => (
              <Command.Item
                key={c.id}
                value={`customer-${c.id} ${c.name} ${c.kana ?? ""} ${c.phone ?? ""} ${(c.phone ?? "").replace(/[^0-9]/g, "")}`}
                onSelect={() => go(`/admin/customers/${c.id}`)}
                className={itemClass}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] text-soft shadow-raised">
                  {c.name.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {c.name} <span className="text-[12px] text-subtle">{c.kana}</span>
                </span>
                <span className="text-[12px] text-subtle tabular-nums">{c.phone}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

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
        {features.salon && (
          <span className="ml-auto flex items-center gap-1.5">
            <UsersIcon className="size-3" />
            {customers.length}名の顧客
          </span>
        )}
      </div>
    </Command.Dialog>
  );
}
