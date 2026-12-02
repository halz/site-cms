import "server-only";
import { getBlocksInRange } from "@/lib/data/booking";
import { getLpSettings } from "@/lp/server/settings";
import { currentAdminOrigin } from "@/lp/server/origin";
import {
  bookingLink,
  closedDatesFromBlocks,
  type HoursDiffRow,
  mergeSpecialHours,
  regularHoursDiff,
  SPECIAL_HOURS_DAYS,
  type SpecialDiff,
  specialHoursDiff,
  toGoogleRegularHours,
} from "@/lib/domain/social";
import { addDays, jstDate } from "@/lib/domain/time";
import { getSettings } from "@/lib/settings";
import { getGoogleHours, listBookingLinks, requireLocation, setBookingLink, updateGoogleHours, type ActionLink } from "./google";

// Google ビジネスプロフィールへの反映(営業時間・臨時休業・予約ボタン)。この管理画面の設定を正とする

export type HoursPreview = { regular: HoursDiffRow[]; special: SpecialDiff; changed: boolean; from: string; to: string };

async function ours() {
  const shop = await getSettings();
  const from = jstDate();
  const to = addDays(from, SPECIAL_HOURS_DAYS);
  const blocks = await getBlocksInRange(from, to);
  return { shop, from, to, closed: closedDatesFromBlocks(blocks, shop) };
}

/** Google にいま載っている営業時間・臨時休業と、この管理画面の比べ */
export async function googleHoursPreview(): Promise<HoursPreview> {
  const conn = await requireLocation();
  const [g, o] = await Promise.all([getGoogleHours(conn), ours()]);
  const regular = regularHoursDiff(g.regular, o.shop);
  const special = specialHoursDiff(g.special, o.closed, o.from, o.to);
  return { regular, special, changed: regular.some((r) => r.changed) || special.add.length > 0 || special.remove.length > 0, from: o.from, to: o.to };
}

/** 営業時間・臨時休業を Google に反映する(変わるところが無ければ何もしない) */
export async function applyGoogleHours(): Promise<{ changed: boolean; regularChanged: number; specialAdd: string[]; specialRemove: string[] }> {
  const conn = await requireLocation();
  const [g, o] = await Promise.all([getGoogleHours(conn), ours()]);
  const regular = regularHoursDiff(g.regular, o.shop);
  const special = specialHoursDiff(g.special, o.closed, o.from, o.to);
  const regularChanged = regular.filter((r) => r.changed).length;
  if (!regularChanged && !special.add.length && !special.remove.length) return { changed: false, regularChanged: 0, specialAdd: [], specialRemove: [] };
  await updateGoogleHours(conn, toGoogleRegularHours(o.shop).periods, mergeSpecialHours(g.special, o.closed, o.from, o.to));
  return { changed: true, regularChanged, specialAdd: special.add, specialRemove: special.remove };
}

/** Google の「予約」ボタンに設定する URL(?from=google で経路を数える) */
export async function googleBookingUri(): Promise<string | null> {
  const origin = (await getLpSettings()).adminOrigin ?? (await currentAdminOrigin());
  return origin ? bookingLink(origin, "google") : null;
}

export async function googleBookingState(): Promise<{ links: ActionLink[]; uri: string | null }> {
  const conn = await requireLocation();
  const [links, uri] = await Promise.all([listBookingLinks(conn), googleBookingUri()]);
  return { links, uri };
}

export async function applyGoogleBookingLink(): Promise<{ result: "created" | "updated" | "unchanged"; uri: string }> {
  const uri = await googleBookingUri();
  if (!uri) throw new Error("予約ページの URL が分かりません。管理画面のドメインで開き直してください");
  const conn = await requireLocation();
  return { result: await setBookingLink(conn, uri), uri };
}
