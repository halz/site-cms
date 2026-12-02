import "server-only";
import { cookies } from "next/headers";
import { getLpSettings } from "@/lp/server/settings";
import { BOOKING_SOURCE_COOKIE, BOOKING_SOURCES, parseBookingSource } from "@/lib/domain/social";
import { recordReservationSource } from "./store";

/**
 * Web 予約が経路つきのリンク(/book?from=…)から来ていたら記録する(LP 作成がオンのときだけ)。
 * 記録したら Cookie は消す(次の予約は、またリンクから来たときだけ数える)。失敗しても予約には影響させない
 */
export async function recordBookingSource(reservationId: number, customerId: number): Promise<void> {
  try {
    const store = await cookies();
    const source = parseBookingSource(store.get(BOOKING_SOURCE_COOKIE)?.value);
    if (!source) return;
    store.delete(BOOKING_SOURCE_COOKIE);
    if (!(await getLpSettings()).enabled) return;
    const def = BOOKING_SOURCES.find((s) => s.key === source)!;
    await recordReservationSource(reservationId, customerId, source, def.customerSource);
  } catch (e) {
    console.error("[booking-source] failed", e instanceof Error ? e.message : e);
  }
}
