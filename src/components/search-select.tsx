"use client";

import { Command } from "cmdk";
import { useEffect, useMemo, useRef, useState } from "react";
import { BarcodeScanner } from "./barcode-scanner";
import { ChevronDown, ScanIcon, SearchIcon } from "./icons";

export type SearchOption = {
  id: number;
  label: string;
  group?: string;
  /** 名前の下に出す補足(在庫数など) */
  hint?: string;
  /** 右端に出す値(価格など) */
  right?: string;
  /** 検索に使う追加の語(カテゴリ・品番など) */
  keywords?: string;
  /** JAN などのコード。一致すると先頭に出し、Enter で選べる */
  code?: string | null;
};

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

/** 打ち込みで絞り込む(名前・補足語・コード)。コードが完全一致したものを先頭に */
export function searchOptions(options: SearchOption[], query: string): SearchOption[] {
  const q = norm(query);
  if (!q) return options;
  const hits = options.filter((o) => norm(`${o.label} ${o.group ?? ""} ${o.keywords ?? ""} ${o.code ?? ""}`).includes(q));
  return [...hits.filter((o) => o.code && norm(o.code) === q), ...hits.filter((o) => !(o.code && norm(o.code) === q))];
}

/**
 * ドロップダウン + インクリメンタル検索。押すと検索欄つきの一覧が開き、
 * 打ち込むと絞り込まれる。↑↓ で選んで Enter、Esc で閉じる。バーコードスキャナの入力(JAN + Enter)もそのまま使える
 */
export function SearchSelect({
  label,
  placeholder,
  options,
  onSelect,
  scan = false,
  empty = "見つかりませんでした",
  className = "",
}: {
  label: React.ReactNode;
  placeholder: string;
  options: SearchOption[];
  onSelect: (o: SearchOption) => void;
  /** カメラで JAN を読み取るボタンを出す */
  scan?: boolean;
  empty?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const list = useMemo(() => searchOptions(options, query), [options, query]);
  const groups = useMemo(() => {
    const m = new Map<string, SearchOption[]>();
    for (const o of list) m.set(o.group ?? "", [...(m.get(o.group ?? "") ?? []), o]);
    return [...m];
  }, [list]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) {
        if (e instanceof KeyboardEvent) e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const choose = (o: SearchOption) => {
    onSelect(o);
    setQuery("");
    setOpen(false);
    setNotice(null);
  };

  return (
    <div ref={ref} className={`relative ${className}`}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="field flex h-9 w-auto items-center gap-1.5 py-0 pr-2 text-[13px]"
        >
          {label}
          <ChevronDown className="size-3 text-subtle" />
        </button>
        {scan && (
          <button type="button" className="btn-icon-ghost" onClick={() => setScanning(true)} aria-label="バーコードを読み取る">
            <ScanIcon className="size-4" />
          </button>
        )}
      </div>
      {notice && <p className="mt-1 text-[12px] text-danger">{notice}</p>}
      {open && (
        <Command
          shouldFilter={false}
          label={placeholder}
          className="animate-pop absolute top-full left-0 z-40 mt-1 w-[min(420px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line-strong bg-popover shadow-overlay"
        >
          <div className="flex h-11 items-center gap-2 border-b border-line-strong px-3">
            <SearchIcon className="size-3.5 text-subtle" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder={placeholder}
              className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-subtle sm:text-[14px]"
            />
          </div>
          <Command.List className="max-h-[min(340px,50dvh)] overflow-y-auto overscroll-contain p-1">
            <Command.Empty className="px-3 py-8 text-center text-[13px] text-subtle">{empty}</Command.Empty>
            {groups.map(([g, items]) => (
              <Command.Group key={g} heading={g || undefined} className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1">
                {items.map((o) => (
                  <Command.Item
                    key={o.id}
                    value={String(o.id)}
                    onSelect={() => choose(o)}
                    className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-[14px] data-[selected=true]:bg-hover-strong"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{o.label}</span>
                      {o.hint && <span className="block truncate text-[11px] text-subtle">{o.hint}</span>}
                    </span>
                    {o.right && <span className="shrink-0 text-[13px] text-soft tabular-nums">{o.right}</span>}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      )}
      {scanning && (
        <BarcodeScanner
          onClose={() => setScanning(false)}
          onDetected={(code) => {
            setScanning(false);
            const hit = options.find((o) => o.code && norm(o.code) === norm(code));
            if (hit) choose(hit);
            else setNotice(`バーコード ${code} の品目が見つかりません`);
          }}
        />
      )}
    </div>
  );
}
