import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { consents } from "@/db/schema";

/** この予約の同意書(種類ごと)。署名画像は含めない */
export async function listConsentsForReservation(reservationId: number) {
  return db
    .select({ id: consents.id, typeId: consents.typeId, title: consents.title, signedName: consents.signedName, signedAt: consents.signedAt })
    .from(consents)
    .where(eq(consents.reservationId, reservationId))
    .orderBy(desc(consents.signedAt));
}

export async function getConsent(id: number) {
  return db.query.consents.findFirst({ where: eq(consents.id, id) });
}

/** お客様の同意書の一覧(署名画像は含めない) */
export async function listConsentsForCustomer(customerId: number) {
  return db
    .select({ id: consents.id, reservationId: consents.reservationId, typeId: consents.typeId, title: consents.title, signedName: consents.signedName, signedAt: consents.signedAt })
    .from(consents)
    .where(eq(consents.customerId, customerId))
    .orderBy(desc(consents.signedAt));
}

/** 署名を保存する。同じ予約・同じ種類の 2 回目は上書きせず、最初の記録を残す */
export async function saveConsent(v: { reservationId: number; customerId: number; typeId: string; title: string; body: string; signedName: string; signature: string }) {
  const [row] = await db
    .insert(consents)
    .values({ ...v, signedAt: new Date().toISOString() })
    .onConflictDoNothing({ target: [consents.reservationId, consents.typeId] })
    .returning({ id: consents.id });
  return row ?? null;
}
