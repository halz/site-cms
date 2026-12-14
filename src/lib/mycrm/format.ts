// MyCRM 連携の画面・メッセージの文面(純関数。ブラウザ側からも読める)
import type { MycrmSnapshot } from "./schema";

export type FailKind = "url" | "unauthorized" | "not_found" | "redirect" | "unreachable" | "http_error" | "invalid";

/** 状態の通知(MyCRM へ送る)の失敗の種類。unsupported = MyCRM がこの機能にまだ対応していない(404・405) */
export type StatusFailKind = Exclude<FailKind, "not_found" | "invalid"> | "unsupported";

export const FAIL_MESSAGES: Record<FailKind, string> = {
  url: "MyCRM の URL が正しくありません。https:// で始まる、サイトの入り口の URL を入れてください",
  unauthorized: "キーが違うか、MyCRM 側で取り消されています。MyCRM の「サイト連携」でキーを確かめてください(URL の間違いでも同じ表示になります)",
  not_found: "MyCRM 側の連携がオフか、キーがまだ発行されていません(URL の間違いでも同じ表示になります)",
  redirect: "MyCRM に届きませんでした。URL を確かめてください(別の場所への転送は追いません)",
  unreachable: "MyCRM に届きませんでした。URL を確かめて、MyCRM が動いているかも確かめてください",
  http_error: "MyCRM に届きませんでした。URL を確かめて、MyCRM が動いているかも確かめてください",
  invalid: "MyCRM から受け取った内容を読めませんでした",
};


/** 「メニュー n 件 / スタッフ n 人 / プロモーション n 件 / Web 予約: あり・なし」 */
export function countsText(s: MycrmSnapshot): string {
  return `メニュー ${s.menus.length} 件 / スタッフ ${s.staff.length} 人 / プロモーション ${s.promotions.length} 件 / Web 予約: ${s.booking ? "あり" : "なし"}`;
}

/** 最後に取り込めてから 24 時間以上たったか(取り込めたことが一度もないときも true) */
export function isStale(fetchedAt: string | null, now: Date = new Date(), hours = 24): boolean {
  if (!fetchedAt) return true;
  return now.getTime() - Date.parse(fetchedAt) >= hours * 3600_000;
}

/** 最後に取り込めてから何時間たったか(一度も取り込めていなければ null) */
export function hoursSince(iso: string | null, now: Date = new Date()): number | null {
  return iso ? Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 3600_000)) : null;
}

/** 状態の通知の失敗の文面(画面の「MyCRM へ状態を送った時刻」の下に出す。キー・URL は含めない) */
export const STATUS_FAIL_MESSAGES: Record<StatusFailKind, string> = {
  url: "MyCRM の URL が正しくありません",
  unauthorized: "キーが違うか、MyCRM 側で取り消されています",
  redirect: "MyCRM に届きませんでした(別の場所への転送は追いません)",
  unreachable: "MyCRM に届きませんでした",
  http_error: "MyCRM が状態を受け取りませんでした",
  unsupported: "MyCRM がこの機能にまだ対応していません",
};
