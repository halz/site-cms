"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "./icons";

export type FilterOption = { label: string; href: string; active: boolean };

/** 参考 UI の絞り込みチップ: [ラベル | 値 ▾] を押すと選択肢が開く */
export function FilterMenu({ label, options }: { label: string; options: FilterOption[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.active) ?? options[0];
  const filtered = options.indexOf(current) > 0;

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
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        data-open={open}
        className="flex h-9 items-stretch overflow-hidden rounded-full bg-secondary text-[13px] leading-none shadow-raised transition-colors hover:bg-muted data-[open=true]:bg-muted sm:h-[30px] sm:text-[12px]"
      >
        <span className="flex items-center px-[10px] text-subtle">{label}</span>
        <span className="w-px bg-border" />
        <span className={`flex items-center gap-1.5 px-[10px] font-medium ${filtered ? "text-accent" : ""}`}>
          {current.label}
          <ChevronDown className={`size-3 text-subtle transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="animate-pop absolute top-[calc(100%+6px)] left-0 z-30 min-w-[176px] rounded-lg border border-line-strong bg-popover p-1 shadow-overlay">
          {options.map((o) => (
            <Link
              key={o.href}
              href={o.href}
              onClick={() => setOpen(false)}
              className={`relative flex items-center rounded-md py-2 pr-2 pl-6 text-[13px] leading-none hover:bg-hover-strong sm:text-[12px] ${
                o.active ? "text-foreground" : "text-soft"
              }`}
            >
              {o.active && <span className="absolute left-2 size-1.5 rounded-full bg-success" />}
              {o.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
