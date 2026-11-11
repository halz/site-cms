import "server-only";
import { jstDate } from "@/lib/domain/time";
import { listBookableMenus } from "./booking";
import { bookableSubscriptionMenuIds, listSubscriptionMenus } from "./subscriptions";

/**
 * Web 予約に出すメニュー(並び順)。customerId があり、使えるサブスクに加入していれば、
 * そのサブスクメニューを 0 円で先頭に足す(未加入のお客様には出さない)
 */
export async function bookableMenusFor(customerId: number | null | undefined, today = jstDate()) {
  const base = await listBookableMenus();
  if (!customerId) return base;
  const ids = await bookableSubscriptionMenuIds(customerId, today);
  if (!ids.size) return base;
  const subs = (await listSubscriptionMenus()).filter((m) => ids.has(m.id) && m.bookable).map((m) => ({ ...m, price: 0 }));
  return [...subs, ...base];
}

/** URL の m=1,2,3 から、Web 予約に出しているメニューだけを並び順で取り出す(サブスクは加入中のお客様だけ・0 円) */
export async function menusFromParam(m: string | string[] | undefined, customerId?: number | null) {
  const ids = new Set(
    String(Array.isArray(m) ? m[0] : (m ?? ""))
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  );
  if (!ids.size) return [];
  return (await bookableMenusFor(customerId)).filter((x) => ids.has(x.id));
}
