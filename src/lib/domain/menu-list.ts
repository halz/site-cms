// メニュー設定の一覧: 絞り込み・並び替え・表示順の入れ替え(画面とテストで使う純関数)

import { MENU_CATEGORIES } from "@/lib/labels";

export type MenuRow = {
  id: number;
  name: string;
  category: string;
  price: number;
  durationMin: number;
  bookable: boolean;
  active: boolean;
  description: string | null;
  sortOrder: number;
};

export const MENU_SORTS = {
  manual: "表示順",
  price_desc: "料金の高い順",
  price_asc: "料金の安い順",
  dur_desc: "所要の長い順",
  dur_asc: "所要の短い順",
  name: "名前順",
} as const;
export type MenuSort = keyof typeof MENU_SORTS;
export const isMenuSort = (v: unknown): v is MenuSort => typeof v === "string" && v in MENU_SORTS;

export type MenuFilter = {
  q: string;
  /** 空 = すべてのカテゴリ */
  cats: string[];
  web: "all" | "on" | "off";
  showInactive: boolean;
};
export const DEFAULT_MENU_FILTER: MenuFilter = { q: "", cats: [], web: "all", showInactive: false };

/** 停止中以外の絞り込みが効いているか(効いている間は表示順の入れ替えをしない) */
export function isNarrowed(f: MenuFilter): boolean {
  return f.q.trim() !== "" || f.cats.length > 0 || f.web !== "all";
}

export function filterMenus<T extends MenuRow>(list: T[], f: MenuFilter): T[] {
  const q = f.q.trim().normalize("NFKC").toLowerCase();
  return list.filter((m) => {
    if (!f.showInactive && !m.active) return false;
    if (f.cats.length && !f.cats.includes(categoryKey(m.category))) return false;
    if (f.web === "on" && !m.bookable) return false;
    if (f.web === "off" && m.bookable) return false;
    if (q) {
      const hay = `${m.name} ${m.description ?? ""}`.normalize("NFKC").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** 表示順(sortOrder → id) */
export function byManualOrder<T extends MenuRow>(list: T[]): T[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

export function sortMenus<T extends MenuRow>(list: T[], sort: MenuSort): T[] {
  const base = byManualOrder(list);
  const cmp: Record<MenuSort, (a: T, b: T) => number> = {
    manual: () => 0,
    price_desc: (a, b) => b.price - a.price,
    price_asc: (a, b) => a.price - b.price,
    dur_desc: (a, b) => b.durationMin - a.durationMin,
    dur_asc: (a, b) => a.durationMin - b.durationMin,
    name: (a, b) => a.name.localeCompare(b.name, "ja"),
  };
  // 安定ソートなので、同じ値どうしは表示順のまま
  return base.sort(cmp[sort]);
}

/** 不明なカテゴリは「その他」の見出しに入れる */
export function categoryKey(c: string): string {
  return (MENU_CATEGORIES as readonly string[]).includes(c) ? c : "other";
}

/** カテゴリの見出しごとにまとめる(カテゴリの並びは固定、中身の並びは list のまま) */
export function groupByCategory<T extends MenuRow>(list: T[]): { category: string; items: T[] }[] {
  return MENU_CATEGORIES.map((c) => ({ category: c as string, items: list.filter((m) => categoryKey(m.category) === c) })).filter((g) => g.items.length);
}

/**
 * 表示順の入れ替え: id のメニューを、同じカテゴリの中で toIndex(カテゴリ内の位置)へ動かす。
 * 他のカテゴリのメニューの位置は変えない(カテゴリ内のメニューが占めていた位置に、新しい順で入れ直す)。
 * 戻り値は全メニューの新しい並び(id の配列)。動かせないときは null
 */
export function moveInCategory(all: MenuRow[], id: number, toIndex: number): number[] | null {
  const ordered = byManualOrder(all);
  const target = ordered.find((m) => m.id === id);
  if (!target) return null;
  const cat = categoryKey(target.category);
  const slots: number[] = [];
  ordered.forEach((m, i) => {
    if (categoryKey(m.category) === cat) slots.push(i);
  });
  const group = slots.map((i) => ordered[i]);
  const from = group.findIndex((m) => m.id === id);
  const to = Math.max(0, Math.min(group.length - 1, toIndex));
  if (from === to) return null;
  const [moved] = group.splice(from, 1);
  group.splice(to, 0, moved);
  const next = [...ordered];
  slots.forEach((slot, k) => {
    next[slot] = group[k];
  });
  return next.map((m) => m.id);
}
