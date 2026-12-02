"use client";

import { useMemo, useState, useTransition } from "react";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { PlusIcon, ScanIcon, SearchIcon, TrashIcon, XIcon } from "@/components/icons";
import { FormError } from "@/components/page-header";
import { Stat } from "@/components/ui";
import { normalizeName, qty, stocktakeVariance } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import type { Option } from "../../inventory/item-fields";
import { QuickItemDialog } from "../../inventory/quick-item-dialog";
import { closeStocktake, deleteStocktake, recordCount, removeCount } from "../actions";

type Item = { id: number; name: string; barcode: string | null; unit: string; cost: number; stock: number; categoryName: string | null };
type Count = { itemId: number; name: string; unit: string; cost: number; expected: number; counted: number };
type Current = { kind: "item"; item: Item } | { kind: "unknown"; code: string } | null;
type Entry = { value: string; mode: "set" | "add" };

export function StocktakeCounter({
  stocktakeId,
  closed,
  items: initialItems,
  initialCounts,
  categories,
  suppliers,
}: {
  stocktakeId: number;
  closed: boolean;
  items: Item[];
  initialCounts: Count[];
  categories: Option[];
  suppliers: Option[];
}) {
  const [items, setItems] = useState(initialItems);
  const [counts, setCounts] = useState(() => new Map(initialCounts.map((c) => [c.itemId, c])));
  const [current, setCurrent] = useState<Current>(null);
  // 入力中の数(同じ品をカメラから一度外して再びスキャンしたら +1 する)
  const [entry, setEntry] = useState<Entry>({ value: "1", mode: "set" });
  const [scanning, setScanning] = useState(false);
  const [creating, setCreating] = useState<{ barcode?: string; name?: string } | null>(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zeroUncounted, setZeroUncounted] = useState(false);
  const [closing, startClose] = useTransition();

  const countList = [...counts.values()];
  const variance = stocktakeVariance(countList);
  const uncounted = items.filter((i) => !counts.has(i.id));
  const results = useMemo(() => {
    const q = normalizeName(query);
    if (!q) return [];
    return items.filter((i) => normalizeName(`${i.name} ${i.barcode ?? ""}`).includes(q)).slice(0, 8);
  }, [items, query]);

  function select(item: Item) {
    setCurrent({ kind: "item", item });
    setEntry({ value: "1", mode: counts.has(item.id) ? "add" : "set" });
  }

  function onScan(code: string) {
    const item = items.find((i) => i.barcode === code);
    setError(null);
    if (item && current?.kind === "item" && current.item.id === item.id) {
      setEntry((e) => ({ ...e, value: String((Number(e.value) || 0) + 1) }));
    } else if (item) select(item);
    else setCurrent({ kind: "unknown", code });
  }

  function flash(text: string) {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 1800);
  }

  async function save(item: Item, value: number, mode: "set" | "add") {
    setError(null);
    const res = await recordCount(stocktakeId, item.id, value, mode);
    if ("error" in res) return setError(res.error);
    setCounts((m) =>
      new Map(m).set(item.id, { itemId: item.id, name: item.name, unit: item.unit, cost: item.cost, expected: res.expected, counted: res.counted }),
    );
    flash(`${item.name}: ${qty(res.counted)}${item.unit} を記録`);
    setCurrent(null);
    setQuery("");
  }

  if (closed) return <ClosedView counts={countList} variance={variance} />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="記録済み" value={`${counts.size} / ${items.length}`} />
        <Stat label="差異あり" value={`${variance.diffItems} 品目`} />
        <Stat label="差異金額" value={yen(variance.diffValue)} accent={variance.diffValue !== 0} />
      </div>

      {current && !scanning ? (
        <div className="card">
          <CountPanel
            current={current}
            existing={current.kind === "item" ? counts.get(current.item.id) : undefined}
            entry={entry}
            setEntry={setEntry}
            onSave={save}
            onCreate={(code) => setCreating({ barcode: code })}
            onCancel={() => setCurrent(null)}
          />
        </div>
      ) : (
        <div className="card space-y-3">
          <button type="button" className="btn-primary h-12 w-full text-[15px] sm:h-11 sm:text-[14px]" onClick={() => setScanning(true)}>
            <ScanIcon className="size-4" />
            スキャンして数える
          </button>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-subtle" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="バーコードのない品は品名で探す"
              className="field pl-8"
            />
          </div>
          {query && (
            <ul className="list">
              {results.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    className="flex h-11 w-full items-center gap-3 px-3 text-left text-[14px] hover:bg-hover"
                    onClick={() => select(i)}
                  >
                    <span className="min-w-0 flex-1 truncate">{i.name}</span>
                    {counts.has(i.id) && <span className="text-[12px] text-success">記録済み</span>}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className="flex h-11 w-full items-center gap-2 px-3 text-left text-[14px] text-accent hover:bg-hover"
                  onClick={() => setCreating({ name: query })}
                >
                  <PlusIcon className="size-3" />「{query}」を新しい品目として登録
                </button>
              </li>
            </ul>
          )}
        </div>
      )}
      {toast && <p className="animate-fade text-center text-[13px] text-success">{toast}</p>}
      <FormError message={error} />

      {countList.length > 0 && (
        <section>
          <h3 className="section-title">記録済み({countList.length})</h3>
          <ul className="list">
            {countList
              .slice()
              .reverse()
              .map((c) => {
                const d = c.counted - c.expected;
                const item = items.find((i) => i.id === c.itemId);
                return (
                  <li key={c.itemId} className="flex items-center gap-2 py-1 pr-2 pl-4 text-[14px]">
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate py-2 text-left hover:underline"
                      onClick={() => item && select(item)}
                    >
                      {c.name}
                    </button>
                    <span className="text-[12px] text-subtle tabular-nums">帳簿 {qty(c.expected)}</span>
                    <span className="w-14 text-right font-medium tabular-nums">
                      {qty(c.counted)}
                      <span className="ml-0.5 text-[11px] font-normal text-subtle">{c.unit}</span>
                    </span>
                    <span className={`w-12 text-right text-[12px] tabular-nums ${d > 0 ? "text-success" : d < 0 ? "text-danger" : "text-subtle"}`}>
                      {d > 0 ? "+" : ""}
                      {Math.abs(d) < 1e-9 ? "±0" : qty(d)}
                    </span>
                    <button
                      type="button"
                      className="btn-icon-ghost hover:text-danger"
                      aria-label="記録を取り消す"
                      onClick={async () => {
                        await removeCount(stocktakeId, c.itemId);
                        setCounts((m) => {
                          const n = new Map(m);
                          n.delete(c.itemId);
                          return n;
                        });
                      }}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      )}

      {uncounted.length > 0 && (
        <details className="group">
          <summary className="section-title cursor-pointer list-none">未記録({uncounted.length}) ▸</summary>
          <ul className="list">
            {uncounted.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="flex h-11 w-full items-center gap-3 px-4 text-left text-[14px] hover:bg-hover"
                  onClick={() => {
                    select(i);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{i.name}</span>
                  <span className="text-[12px] text-subtle">{i.categoryName ?? ""}</span>
                  <span className="text-[12px] text-subtle tabular-nums">
                    帳簿 {qty(i.stock)}
                    {i.unit}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="card space-y-3">
        <label className="flex items-start gap-2 text-[13px] leading-snug">
          <input type="checkbox" className="checkbox mt-px" checked={zeroUncounted} onChange={(e) => setZeroUncounted(e.target.checked)} />
          未記録の {uncounted.length} 品目を「在庫 0」として確定する(チェックしなければ未記録の品目は今の帳簿のまま)
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => confirm("この棚卸しを破棄しますか？(在庫は変わりません)") && deleteStocktake(stocktakeId)}
          >
            破棄
          </button>
          <button
            type="button"
            className="btn-primary ml-auto px-5"
            disabled={closing || (counts.size === 0 && !zeroUncounted)}
            onClick={() =>
              confirm(`棚卸しを確定して、差異 ${variance.diffItems} 品目(${yen(variance.diffValue)})を在庫に反映しますか？`) &&
              startClose(async () => {
                const res = await closeStocktake(stocktakeId, zeroUncounted);
                if (res?.error) setError(res.error);
              })
            }
          >
            {closing ? "確定中…" : "棚卸しを確定"}
          </button>
        </div>
      </div>

      {scanning && (
        <BarcodeScanner
          continuous
          onDetected={onScan}
          onClose={() => setScanning(false)}
          hint={
            current ? (
              <div className="rounded-xl bg-popover p-3 text-foreground">
                <CountPanel
                  current={current}
                  existing={current.kind === "item" ? counts.get(current.item.id) : undefined}
                  entry={entry}
                  setEntry={setEntry}
                  onSave={save}
                  onCreate={(code) => {
                    setScanning(false);
                    setCreating({ barcode: code });
                  }}
                  onCancel={() => setCurrent(null)}
                />
              </div>
            ) : (
              <p className="py-3 text-center text-[13px] text-white/80">{toast ?? "読み取ると、ここに数の入力欄が出ます(同じ品は読み直すたびに +1)"}</p>
            )
          }
        />
      )}

      {creating && (
        <QuickItemDialog
          title="この場で品目を登録"
          defaults={{ barcode: creating.barcode, name: creating.name }}
          categories={categories}
          suppliers={suppliers}
          onClose={() => setCreating(null)}
          onCreated={(created) => {
            const item: Item = { ...created, stock: 0, categoryName: null };
            setItems((is) => [...is, item]);
            setCreating(null);
            setQuery("");
            select(item);
          }}
        />
      )}
    </div>
  );
}

/** 1品目の数を入れる欄(スキャナーの下部とページ内で共用) */
function CountPanel({
  current,
  existing,
  entry,
  setEntry,
  onSave,
  onCreate,
  onCancel,
}: {
  current: NonNullable<Current>;
  existing?: Count;
  entry: Entry;
  setEntry: React.Dispatch<React.SetStateAction<Entry>>;
  onSave: (item: Item, value: number, mode: "set" | "add") => Promise<void>;
  onCreate: (code: string) => void;
  onCancel: () => void;
}) {
  const { value, mode } = entry;
  const setValue = (v: string | ((p: string) => string)) => setEntry((e) => ({ ...e, value: typeof v === "function" ? v(e.value) : v }));
  const setMode = (m: Entry["mode"]) => setEntry((e) => ({ ...e, mode: m }));
  const [pending, start] = useTransition();

  if (current.kind === "unknown") {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <p className="flex-1 text-[14px]">
            未登録のバーコード <span className="font-medium tabular-nums">{current.code}</span>
          </p>
          <button type="button" className="btn-icon-ghost" onClick={onCancel} aria-label="閉じる">
            <XIcon />
          </button>
        </div>
        <button type="button" className="btn-primary h-11 w-full" onClick={() => onCreate(current.code)}>
          <PlusIcon className="size-3" />
          その場で品目を登録する
        </button>
      </div>
    );
  }

  const item = current.item;
  const n = Number(value.normalize("NFKC"));
  const valid = value.trim() !== "" && Number.isFinite(n) && n >= 0;
  const step = (d: number) => setValue((v) => String(Math.max(0, Math.round(((Number(v) || 0) + d) * 100) / 100)));

  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) start(() => onSave(item, n, mode));
      }}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{item.name}</p>
          <p className="mt-0.5 text-[12px] text-subtle tabular-nums">
            帳簿 {qty(item.stock)}
            {item.unit}
            {existing && ` · 記録済み ${qty(existing.counted)}${item.unit}`}
          </p>
        </div>
        <button type="button" className="btn-icon-ghost" onClick={onCancel} aria-label="閉じる">
          <XIcon />
        </button>
      </div>
      {existing && (
        <div className="grid grid-cols-2 gap-1.5">
          <label className="choice">
            <input type="radio" className="sr-only" checked={mode === "add"} onChange={() => setMode("add")} />
            足す(別の棚の分)
          </label>
          <label className="choice">
            <input type="radio" className="sr-only" checked={mode === "set"} onChange={() => setMode("set")} />
            数え直す
          </label>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button type="button" className="btn-secondary size-11 shrink-0 p-0 text-[20px]" onClick={() => step(-1)} aria-label="1減らす">
          −
        </button>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="decimal"
          aria-label="数"
          className="field h-11 text-center text-[18px] font-medium tabular-nums"
          placeholder="0"
        />
        <button type="button" className="btn-secondary size-11 shrink-0 p-0 text-[20px]" onClick={() => step(1)} aria-label="1増やす">
          +
        </button>
        <span className="w-8 shrink-0 text-[13px] text-soft">{item.unit}</span>
      </div>
      <button type="submit" className="btn-primary h-11 w-full text-[14px]" disabled={!valid || pending}>
        {pending ? "記録中…" : mode === "add" && existing ? `${qty(existing.counted + (valid ? n : 0))}${item.unit} として記録` : "記録する"}
      </button>
    </form>
  );
}

function ClosedView({ counts, variance }: { counts: Count[]; variance: ReturnType<typeof stocktakeVariance> }) {
  const sorted = counts.slice().sort((a, b) => Math.abs((b.counted - b.expected) * b.cost) - Math.abs((a.counted - a.expected) * a.cost));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="記録" value={`${variance.counted} 品目`} />
        <Stat label="差異あり" value={`${variance.diffItems} 品目`} />
        <Stat label="差異金額" value={yen(variance.diffValue)} accent={variance.diffValue !== 0} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[520px] text-[14px]">
          <thead>
            <tr className="border-b border-border text-left text-[12px] text-subtle">
              <th className="h-9 px-4 font-normal">品名</th>
              <th className="px-3 text-right font-normal">帳簿</th>
              <th className="px-3 text-right font-normal">実数</th>
              <th className="px-3 text-right font-normal">差異</th>
              <th className="px-4 text-right font-normal">差異金額</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => {
              const d = c.counted - c.expected;
              return (
                <tr key={c.itemId} className="border-b border-border last:border-0">
                  <td className="h-10 px-4">{c.name}</td>
                  <td className="px-3 text-right text-soft tabular-nums">{qty(c.expected)}</td>
                  <td className="px-3 text-right tabular-nums">
                    {qty(c.counted)}
                    <span className="ml-0.5 text-[11px] text-subtle">{c.unit}</span>
                  </td>
                  <td className={`px-3 text-right tabular-nums ${d > 0 ? "text-success" : d < 0 ? "text-danger" : "text-subtle"}`}>
                    {d > 0 ? "+" : ""}
                    {qty(d)}
                  </td>
                  <td className="px-4 text-right tabular-nums">{yen(Math.round(d * c.cost))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
