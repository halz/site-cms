import "server-only";
import { listBookableMenus } from "./booking";

/** URL の m=1,2,3 から、Web 予約に出しているメニューだけを並び順で取り出す */
export async function menusFromParam(m: string | string[] | undefined) {
  const ids = new Set(
    String(Array.isArray(m) ? m[0] : (m ?? ""))
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  );
  if (!ids.size) return [];
  return (await listBookableMenus()).filter((x) => ids.has(x.id));
}
