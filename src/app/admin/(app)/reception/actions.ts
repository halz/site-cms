"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { reservations } from "@/db/schema";
import { auditActor, requireAuth } from "@/lib/auth";
import { dismissCheckin, performCheckIn } from "@/lib/data/checkins";
import { getCheckinSettings } from "@/lib/settings";

async function requireCheckin() {
  await requireAuth();
  if (!(await getCheckinSettings()).enabled) throw new Error("チェックイン機能は無効です");
}

/** スタッフの手動チェックイン(予約から)。お客様のスマホを使わないときの受付 */
export async function staffCheckInReservation(reservationId: number) {
  await requireCheckin();
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, reservationId), columns: { customerId: true, date: true } });
  if (!r) return;
  await performCheckIn({ customerId: r.customerId, method: "staff", actor: await auditActor(), reservationId, date: r.date });
  revalidatePath("/", "layout");
}

/** スタッフの手動チェックイン(お客様から)。当日の予約があればそれを来店済みに、なければ受付待ちに */
export async function staffCheckInCustomer(customerId: number) {
  await requireCheckin();
  await performCheckIn({ customerId, method: "staff", actor: await auditActor() });
  revalidatePath("/", "layout");
}

export async function dismissWaiting(checkinId: number) {
  await requireCheckin();
  await dismissCheckin(checkinId, await auditActor());
  revalidatePath("/", "layout");
}
