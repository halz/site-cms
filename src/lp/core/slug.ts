// URL 名を決める小さな純関数(DB には触らない)。「ページを作成」のダイアログと、かんたん開設が同じ決め方を使う

/** 使われていない URL 名(page-3 が使用済みなら page-3-2 …) */
export function freeSlug(base: string, used: readonly string[]): string {
  if (!used.includes(base)) return base;
  for (let n = 2; ; n++) if (!used.includes(`${base}-${n}`)) return `${base}-${n}`;
}

/** かんたん開設で作るページの URL 名: ホームがまだ無ければ top、あれば page-{ページ数+1}(どちらも、使用済みなら番号を足す) */
export function setupSlug(pageCount: number, hasHome: boolean, used: readonly string[]): string {
  return freeSlug(hasHome ? `page-${pageCount + 1}` : "top", used);
}
