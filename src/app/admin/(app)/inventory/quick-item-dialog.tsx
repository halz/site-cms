"use client";

import { useState, useTransition } from "react";
import { XIcon } from "@/components/icons";
import { FormError } from "@/components/page-header";
import { createItemQuick } from "./actions";
import { ItemFields, type ItemDefaults, type Option } from "./item-fields";

export type CreatedItem = { id: number; name: string; unit: string; cost: number; barcode: string | null };

const KEYS = ["name", "kind", "categoryId", "supplierId", "barcode", "sku", "unit", "contentAmount", "contentUnit", "cost", "price", "reorderPoint", "notes", "discountExempt"] as const;

/** 棚卸し・仕入伝票の途中で、未登録の品目をその場で作るダイアログ */
export function QuickItemDialog({
  defaults,
  categories,
  suppliers,
  title = "新しい品目を登録",
  onCreated,
  onClose,
}: {
  defaults?: ItemDefaults;
  categories: Option[];
  suppliers: Option[];
  title?: string;
  onCreated: (item: CreatedItem) => void;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="animate-fade fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <form
        className="animate-pop flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line-strong bg-popover shadow-overlay sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const input = Object.fromEntries(KEYS.map((k) => [k, String(fd.get(k) ?? "")]));
          start(async () => {
            const res = await createItemQuick(input as Parameters<typeof createItemQuick>[0]);
            if ("error" in res) setError(res.error);
            else onCreated({ ...res, barcode: input.barcode.trim() || null });
          });
        }}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line-strong px-4">
          <h2 className="flex-1 text-[15px] font-medium">{title}</h2>
          <button type="button" className="btn-icon-ghost" onClick={onClose} aria-label="閉じる">
            <XIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
          <ItemFields item={defaults} categories={categories} suppliers={suppliers} compact />
          <FormError message={error} />
        </div>
        <div className="flex shrink-0 gap-2 border-t border-line-strong p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button type="button" className="btn-ghost flex-1 sm:flex-none" onClick={onClose}>
            キャンセル
          </button>
          <button type="submit" className="btn-primary flex-1 sm:ml-auto sm:flex-none sm:px-5" disabled={pending}>
            {pending ? "登録中…" : "登録して続ける"}
          </button>
        </div>
      </form>
    </div>
  );
}
