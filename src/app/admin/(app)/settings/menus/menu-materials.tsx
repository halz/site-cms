"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { PlusIcon, TrashIcon } from "@/components/icons";
import { margin, materialCost, menuCost, qty } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import { saveMenuMaterials } from "../actions";

export type MaterialOption = { id: number; name: string; unit: string; contentAmount: number | null; contentUnit: string | null; cost: number };
type Line = { key: number; itemId: number | null; amount: string };

let seq = 0;

/** メニュー1回あたりの使用材料と原価・粗利 */
export function MenuMaterials({
  menuId,
  price,
  initial,
  options,
}: {
  menuId: number;
  price: number;
  initial: { itemId: number; amount: number }[];
  options: MaterialOption[];
}) {
  const [lines, setLines] = useState<Line[]>(() => initial.map((l) => ({ key: ++seq, itemId: l.itemId, amount: String(l.amount) })));
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const byId = new Map(options.map((o) => [o.id, o]));

  const resolved = lines
    .map((l) => ({ item: l.itemId ? byId.get(l.itemId) : undefined, amount: Number(l.amount.normalize("NFKC")) || 0 }))
    .filter((l): l is { item: MaterialOption; amount: number } => Boolean(l.item));
  const cost = menuCost(resolved);
  const m = margin(price, cost);
  const edit = (fn: (ls: Line[]) => Line[]) => {
    setLines(fn);
    setDirty(true);
    setSaved(false);
  };

  return (
    <details className="group border-t border-border pt-2.5">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <span className="text-soft">材料原価</span>
        {resolved.length === 0 ? (
          <span className="text-subtle">未設定</span>
        ) : (
          <>
            <span className="font-medium tabular-nums">{yen(cost)}</span>
            <span className="text-subtle">
              粗利 <span className="text-foreground tabular-nums">{yen(m.profit)}</span>
            </span>
            <span className="text-subtle">
              原価率{" "}
              <span className={`tabular-nums ${m.costRate != null && m.costRate > 20 ? "text-warning" : "text-foreground"}`}>{m.costRate ?? "—"}%</span>
            </span>
          </>
        )}
        <span className="ml-auto text-[12px] text-accent group-open:hidden">材料を設定</span>
      </summary>
      <div className="mt-3 space-y-2">
        {options.length === 0 ? (
          <p className="text-[12px] text-subtle">
            先に<Link href="/admin/inventory/new" className="text-accent hover:underline">在庫品目</Link>を登録すると、使う材料から原価を計算できます。
          </p>
        ) : (
          <>
            {lines.map((l) => {
              const item = l.itemId ? byId.get(l.itemId) : undefined;
              const lineCost = item ? materialCost(item, Number(l.amount.normalize("NFKC")) || 0) : 0;
              return (
                <div key={l.key} className="grid grid-cols-[1fr_5.5rem_auto] items-center gap-2">
                  <select
                    className="field"
                    aria-label="材料"
                    value={l.itemId ?? ""}
                    onChange={(e) => edit((ls) => ls.map((x) => (x.key === l.key ? { ...x, itemId: e.target.value ? Number(e.target.value) : null } : x)))}
                  >
                    <option value="">材料を選ぶ</option>
                    {options.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-[12px] text-soft">
                    <input
                      className="field px-2 text-right tabular-nums"
                      inputMode="decimal"
                      aria-label="使用量"
                      value={l.amount}
                      onChange={(e) => edit((ls) => ls.map((x) => (x.key === l.key ? { ...x, amount: e.target.value } : x)))}
                    />
                    <span className="w-6 shrink-0">{item ? (item.contentAmount ? item.contentUnit : item.unit) : ""}</span>
                  </label>
                  <span className="flex items-center gap-1">
                    <span className="w-14 text-right text-[12px] text-soft tabular-nums">{yen(Math.round(lineCost))}</span>
                    <button
                      type="button"
                      className="btn-icon-ghost hover:text-danger"
                      aria-label="削除"
                      onClick={() => edit((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      <TrashIcon />
                    </button>
                  </span>
                </div>
              );
            })}
            <div className="flex items-center gap-2 pt-1">
              <button type="button" className="btn-ghost -ml-3" onClick={() => edit((ls) => [...ls, { key: ++seq, itemId: null, amount: "" }])}>
                <PlusIcon className="size-3" />
                材料を追加
              </button>
              {saved && <span className="text-xs text-success">保存しました</span>}
              <button
                type="button"
                className="btn-secondary ml-auto px-4"
                disabled={!dirty || pending}
                onClick={() =>
                  start(async () => {
                    await saveMenuMaterials(
                      menuId,
                      lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId!, amount: Number(l.amount.normalize("NFKC")) || 0 })),
                    );
                    setDirty(false);
                    setSaved(true);
                  })
                }
              >
                {pending ? "保存中…" : "材料を保存"}
              </button>
            </div>
            {resolved.some((l) => l.item.contentAmount) && (
              <p className="text-[11px] leading-relaxed text-subtle">
                使用量は内容量の単位(g・ml など)で入力します。例: 1本80g・¥1,600 のカラー剤を40g → ¥800
                {resolved.length > 0 && ` · ${resolved.map((l) => `${l.item.name} ${qty(l.amount)}${l.item.contentAmount ? l.item.contentUnit : l.item.unit}`).join("、")}`}
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}
