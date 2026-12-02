"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import {
  byManualOrder,
  categoryKey,
  DEFAULT_MENU_FILTER,
  filterMenus,
  groupByCategory,
  isMenuSort,
  isNarrowed,
  MENU_SORTS,
  type MenuFilter,
  type MenuSort,
  moveInCategory,
  sortMenus,
} from "@/lib/domain/menu-list";
import { stepsOf } from "@/lib/domain/steps";
import { yen } from "@/lib/domain/report";
import { type CategoryColors, categoryColor, MENU_CATEGORIES, MENU_CATEGORY_LABELS } from "@/lib/labels";
import { reorderMenus } from "../actions";
import { type Menu, MenuForm } from "./menu-form";
import { type MaterialOption, MenuMaterials } from "./menu-materials";

export type MenuListItem = Menu & { cost: number | null; costRate: number | null };

type View = { filter: MenuFilter; sort: MenuSort };
const DEFAULT_VIEW: View = { filter: DEFAULT_MENU_FILTER, sort: "manual" };

// ---- 絞り込み・並び順は端末に記憶(localStorage)。effect で setState せず useSyncExternalStore で読む ----
const KEY = "menu-list-view";
const EVENT = "menu-list-view-change";
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function parseView(raw: string | null): View {
  if (!raw) return DEFAULT_VIEW;
  try {
    const v = JSON.parse(raw) as { sort?: unknown; filter?: Partial<MenuFilter> };
    const f: Partial<MenuFilter> = v.filter ?? {};
    return {
      sort: isMenuSort(v.sort) ? v.sort : "manual",
      filter: {
        q: "", // 検索語は記憶しない
        cats: Array.isArray(f.cats) ? f.cats.filter((c): c is string => typeof c === "string" && (MENU_CATEGORIES as readonly string[]).includes(c)) : [],
        web: f.web === "on" || f.web === "off" ? f.web : "all",
        showInactive: f.showInactive === true,
      },
    };
  } catch {
    return DEFAULT_VIEW;
  }
}
function saveView(v: View) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ sort: v.sort, filter: { ...v.filter, q: "" } }));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

/** 工程の要約: 塗布 30 → 放置 30 → 仕上げ 20(手が空く工程は緑) */
function StepsSummary({ menu }: { menu: Menu }) {
  const steps = stepsOf(menu);
  return (
    <span className="truncate">
      {steps.map((s, i) => (
        <span key={i}>
          {i > 0 && <span className="text-subtle"> → </span>}
          <span className={s.free ? "text-success" : ""}>
            {s.name} {s.durationMin}
          </span>
        </span>
      ))}
    </span>
  );
}

export function MenuList({
  menus,
  materials,
  options,
  colors,
}: {
  menus: MenuListItem[];
  materials: Record<number, { itemId: number; amount: number }[]>;
  options: MaterialOption[];
  colors: CategoryColors;
}) {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const stored = useMemo(() => parseView(raw), [raw]);
  const [q, setQ] = useState("");
  const view: View = { sort: stored.sort, filter: { ...stored.filter, q } };
  const setView = (patch: Partial<Omit<MenuFilter, "q">> & { sort?: MenuSort }) => {
    const { sort, ...f } = patch;
    saveView({ sort: sort ?? stored.sort, filter: { ...stored.filter, ...f } });
  };

  const [openId, setOpenId] = useState<number | "new" | null>(null);
  const [pending, start] = useTransition();
  // 並び替えの結果を保存が終わるまで手元で見せる
  const [optimistic, setOptimistic] = useState<number[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ordered = useMemo(() => {
    if (!(pending && optimistic)) return byManualOrder(menus);
    const byId = new Map(menus.map((m) => [m.id, m]));
    return optimistic.map((id, k) => ({ ...byId.get(id)!, sortOrder: k })).filter((m) => m.id != null);
  }, [menus, optimistic, pending]);

  // 開いている行は絞り込みに外れても出す(「サブスク版を作る」で作った停止中のメニューなど)
  const filtered = filterMenus(ordered, view.filter);
  const opened = typeof openId === "number" && !filtered.some((m) => m.id === openId) ? ordered.filter((m) => m.id === openId) : [];
  const visible = sortMenus([...filtered, ...opened], view.sort);
  const groups = groupByCategory(visible);
  const canReorder = view.sort === "manual" && !isNarrowed(view.filter);
  const activeCount = menus.filter((m) => m.active).length;

  const commit = (order: number[] | null) => {
    if (!order) return;
    setOptimistic(order);
    setError(null);
    start(async () => {
      const res = await reorderMenus(order);
      if (res?.error) setError(res.error);
      router.refresh();
    });
  };
  /** 表示中の行 overId の位置へ id を動かす(停止中を隠していても、カテゴリ全体の中での位置に直す) */
  const moveTo = (id: number, overId: number) => {
    const target = ordered.find((m) => m.id === overId);
    if (!target) return;
    const group = ordered.filter((m) => categoryKey(m.category) === categoryKey(target.category));
    commit(moveInCategory(ordered, id, group.findIndex((m) => m.id === overId)));
  };
  const step = (id: number, dir: -1 | 1) => {
    const me = ordered.find((m) => m.id === id);
    if (!me) return;
    const groupVisible = (groups.find((g) => g.category === categoryKey(me.category))?.items ?? []).map((m) => m.id);
    const neighbor = groupVisible[groupVisible.indexOf(id) + dir];
    if (neighbor != null) moveTo(id, neighbor);
  };

  // ---- ドラッグ(つまみを押したまま上下へ。同じカテゴリの行の上で離すと、その位置へ) ----
  const [drag, setDrag] = useState<{ id: number; cat: string; overId: number } | null>(null);
  const dragRef = useRef(drag);
  const rowUnder = (x: number, y: number, cat: string): number | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      const row = (el as HTMLElement).closest?.("[data-menu-row]") as HTMLElement | null;
      if (row && row.dataset.cat === cat) return Number(row.dataset.menuRow);
    }
    return null;
  };
  const handleProps = (m: Menu) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!canReorder) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      const d = { id: m.id, cat: categoryKey(m.category), overId: m.id };
      dragRef.current = d;
      setDrag(d);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (!d) return;
      const over = rowUnder(e.clientX, e.clientY, d.cat);
      if (over != null && over !== d.overId) {
        const next = { ...d, overId: over };
        dragRef.current = next;
        setDrag(next);
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (d && d.overId !== d.id) moveTo(d.id, d.overId);
    },
    onPointerCancel: () => {
      dragRef.current = null;
      setDrag(null);
    },
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  });

  const nextSortOrder = menus.reduce((a, m) => Math.max(a, m.sortOrder + 1), 0);

  return (
    <div className="space-y-3">
      {/* ツールバー: 検索・追加 / 絞り込み・並び順 */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className="field h-9 min-w-0 flex-1 sm:max-w-xs"
          placeholder="メニューを検索"
          aria-label="メニューを検索"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="button" className="btn-primary ml-auto h-9 px-4" onClick={() => setOpenId(openId === "new" ? null : "new")}>
          ＋ メニューを追加
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px]">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="カテゴリで絞り込む">
          <button
            type="button"
            aria-pressed={view.filter.cats.length === 0}
            onClick={() => setView({ cats: [] })}
            className={`h-7 rounded-full border px-2.5 transition-colors ${view.filter.cats.length === 0 ? "border-primary bg-primary text-primary-foreground" : "border-border text-soft hover:bg-hover"}`}
          >
            すべて
          </button>
          {MENU_CATEGORIES.map((c) => {
            const on = view.filter.cats.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setView({ cats: on ? view.filter.cats.filter((x) => x !== c) : [...view.filter.cats, c] })}
                className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 transition-colors ${on ? "border-primary bg-accent-soft text-foreground" : "border-border text-soft hover:bg-hover"}`}
              >
                <span className="inline-block size-2.5 rounded-sm" style={{ background: colors[c] }} />
                {MENU_CATEGORY_LABELS[c]}
              </button>
            );
          })}
        </div>
        <div className="flex rounded-lg border border-border bg-secondary p-0.5" role="group" aria-label="Web 予約で絞り込む">
          {(
            [
              ["all", "Web 予約: すべて"],
              ["on", "出す"],
              ["off", "出さない"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={view.filter.web === k}
              onClick={() => setView({ web: k })}
              className={`h-6 rounded-md px-2 transition-colors ${view.filter.web === k ? "bg-primary text-primary-foreground" : "text-soft hover:bg-hover"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-soft">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={view.filter.showInactive} onChange={(e) => setView({ showInactive: e.target.checked })} />
          停止中も表示
        </label>
        <label className="flex items-center gap-1.5 text-soft">
          並び順
          <select className="field h-7 w-auto py-0 text-[12px]" value={view.sort} onChange={(e) => setView({ sort: e.target.value as MenuSort })}>
            {Object.entries(MENU_SORTS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <span className="ml-auto text-subtle tabular-nums">
          表示 {visible.length} 件 / 有効 {activeCount} 件・停止 {menus.length - activeCount} 件
        </span>
      </div>
      {!canReorder && (
        <p className="text-[11px] text-subtle">
          {view.sort !== "manual" ? "表示順以外で並べているあいだは、ドラッグでの並び替えはできません。" : "絞り込み中は、ドラッグでの並び替えはできません。"}
        </p>
      )}
      {error && <p className="text-[12px] text-danger">{error}</p>}

      {openId === "new" && (
        <div className="card">
          <h3 className="mb-2 text-[13px] font-semibold">メニューを追加</h3>
          <MenuForm nextSortOrder={nextSortOrder} onSaved={() => setOpenId(null)} onCancel={() => setOpenId(null)} />
        </div>
      )}

      <div className="card overflow-hidden p-0">
        {/* 見出し(PC) */}
        <div className="hidden grid-cols-[20px_minmax(0,1.4fr)_7.5rem_5.5rem_4rem_minmax(0,2fr)_2.5rem_6.5rem_16px] gap-2 px-3 pt-2.5 pb-1.5 text-[11px] text-subtle sm:grid">
          <span />
          <span>名前</span>
          <span>カテゴリ</span>
          <span className="text-right">料金</span>
          <span className="text-right">所要</span>
          <span>工程</span>
          <span className="text-center">Web</span>
          <span className="text-right">原価 / 率</span>
          <span />
        </div>
        {groups.length === 0 && <p className="px-4 py-10 text-center text-[13px] text-subtle">該当するメニューはありません</p>}
        {groups.map((g) => (
          <section key={g.category}>
            {/* カテゴリの見出し: カテゴリ色の淡い帯 + 左の色線で、メニューの行と見分けやすく */}
            <h3
              className="tint flex h-9 items-center gap-2 border-y border-l-4 px-3 text-[13px] font-semibold"
              style={{ ["--c" as string]: colors[g.category as keyof CategoryColors], borderLeftColor: colors[g.category as keyof CategoryColors] }}
            >
              {MENU_CATEGORY_LABELS[g.category]}
              <span className="rounded-full bg-card/70 px-2 text-[11px] font-medium tabular-nums">{g.items.length} 件</span>
            </h3>
            {g.items.map((m, i) => {
              const open = openId === m.id;
              const dot = categoryColor(m.category, colors);
              const isDragging = drag?.id === m.id;
              const isOver = drag && drag.overId === m.id && drag.id !== m.id;
              const handle = (
                <span
                  {...handleProps(m)}
                  role="button"
                  aria-label={`${m.name} の並びを変える`}
                  title={canReorder ? "ドラッグで並び替え" : undefined}
                  className={`flex h-full items-center justify-center text-[13px] tracking-[-2px] select-none ${canReorder ? "cursor-grab touch-none text-subtle hover:text-foreground active:cursor-grabbing" : "cursor-default text-line-strong"}`}
                >
                  ⋮⋮
                </span>
              );
              const chevron = <span className={`text-subtle transition-transform ${open ? "rotate-180 text-accent" : ""}`}>⌄</span>;
              const toggle = () => setOpenId(open ? null : m.id);
              return (
                <div key={m.id} data-menu-row={m.id} data-cat={g.category} className={`${i > 0 ? "border-t border-border" : ""} ${isOver ? "shadow-[inset_0_2px_0_var(--accent)]" : ""}`}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={open}
                    onClick={toggle}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggle();
                      }
                    }}
                    className={`cursor-pointer text-[13px] transition-colors hover:bg-hover ${open ? "bg-hover" : ""} ${isDragging ? "opacity-50" : ""} ${m.active ? "" : "opacity-55"}`}
                  >
                    {/* PC: 1 行 */}
                    <div className="hidden h-11 grid-cols-[20px_minmax(0,1.4fr)_7.5rem_5.5rem_4rem_minmax(0,2fr)_2.5rem_6.5rem_16px] items-center gap-2 px-3 sm:grid">
                      {handle}
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium">{m.name}</span>
                        {m.isSubscription && <SubChip />}
                        {m.discountExempt && <span className="shrink-0 rounded border border-border px-1.5 text-[10px] text-subtle">割引対象外</span>}
                        {!m.active && <span className="shrink-0 rounded border border-border px-1.5 text-[10px] text-subtle">停止中</span>}
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 text-soft">
                        <span className="inline-block size-2.5 shrink-0 rounded-sm" style={{ background: dot }} />
                        <span className="truncate">{MENU_CATEGORY_LABELS[categoryKey(m.category)]}</span>
                      </span>
                      <span className="text-right tabular-nums">{yen(m.price)}</span>
                      <span className="text-right tabular-nums">{m.durationMin}分</span>
                      <span className="flex min-w-0 text-[12px] text-soft">
                        <StepsSummary menu={m} />
                      </span>
                      <span className="text-center text-success">{m.bookable ? "✓" : ""}</span>
                      <span className={`text-right text-[12px] tabular-nums ${m.cost == null ? "text-line-strong" : "text-soft"}`}>
                        {m.cost == null ? "—" : `${yen(m.cost)} / ${m.costRate ?? "—"}%`}
                      </span>
                      {chevron}
                    </div>
                    {/* スマホ: 名前 + 工程の 2 段、右に料金と所要 */}
                    <div className="grid min-h-13 grid-cols-[18px_10px_minmax(0,1fr)_auto_14px] items-center gap-2.5 px-3 py-2 sm:hidden">
                      {handle}
                      <span className="inline-block size-2.5 rounded-sm" style={{ background: dot }} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-medium">{m.name}</span>
                          {m.isSubscription && <SubChip />}
                          {!m.active && <span className="shrink-0 rounded border border-border px-1 text-[10px] text-subtle">停止中</span>}
                        </span>
                        <span className="flex text-[11px] text-subtle">
                          <StepsSummary menu={m} />
                          {m.bookable && <span className="shrink-0 pl-1">・Web ✓</span>}
                        </span>
                      </span>
                      <span className="text-right tabular-nums">
                        {yen(m.price)}
                        <span className="block text-[11px] text-subtle">{m.durationMin}分</span>
                      </span>
                      {chevron}
                    </div>
                  </div>
                  {open && (
                    <div className="border-t border-border bg-secondary/40 px-3 py-3 sm:pl-10">
                      <MenuForm
                        key={`${m.id}-${m.sortOrder}`}
                        menu={m}
                        onSaved={() => setOpenId(null)}
                        onCancel={() => setOpenId(null)}
                        onSubscriptionCreated={(id) => setOpenId(id)}
                        extraActions={
                          canReorder && (
                            <span className="flex items-center gap-1 text-[12px] text-subtle">
                              表示順
                              <button type="button" className="btn-icon-ghost" aria-label="上へ" disabled={i === 0 || pending} onClick={() => step(m.id, -1)}>
                                ↑
                              </button>
                              <button type="button" className="btn-icon-ghost" aria-label="下へ" disabled={i === g.items.length - 1 || pending} onClick={() => step(m.id, 1)}>
                                ↓
                              </button>
                            </span>
                          )
                        }
                      >
                        <MenuMaterials menuId={m.id} price={m.price} initial={materials[m.id] ?? []} options={options} />
                      </MenuForm>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

function SubChip() {
  return <span className="shrink-0 rounded border border-[var(--tag-purple-border)] bg-[var(--tag-purple-bg)] px-1.5 text-[10px] text-[var(--tag-purple-text)]">サブスク</span>;
}
