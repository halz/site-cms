// MyCRM とつないでいるときのメニューの並べ方。
// MyCRM は、メニューを「予約ページと同じ順(カテゴリの順 → 表示順)」で送ってくる。サイトでもその順のまま出す
// (カテゴリは最初に出てきた順、カテゴリの中は届いた順)。つないでいないときは、今までどおり(呼び出し側の固定の順)
export function groupInReceivedOrder<T extends { category: string }>(menus: T[]): { category: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const m of menus) {
    const g = groups.get(m.category);
    if (g) g.push(m);
    else groups.set(m.category, [m]);
  }
  return [...groups].map(([category, items]) => ({ category, items }));
}
