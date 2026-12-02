"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { CASH_ENTRY_KINDS, cashEntries, PAYMENT_METHODS } from "@/db/schema";
import { auditActor, requireAuth } from "@/lib/auth";
import { audit, logAudit } from "@/lib/data/audit";
import { closeDay } from "@/lib/data/reports";
import { isValidDate } from "@/lib/domain/time";

export async function closeDayAction(date: string) {
  await requireAuth();
  if (!isValidDate(date)) return;
  await closeDay(date);
  await audit("report.close", { targetType: "report", details: { date } });
  revalidatePath("/", "layout");
}

export type CashEntryState = { error?: string; savedAt?: number } | null;

const CashEntryInput = z.object({
  date: z.string().refine(isValidDate, "日付が正しくありません"),
  kind: z.enum(CASH_ENTRY_KINDS),
  category: z.string().trim().min(1, "項目名を入力してください").max(40),
  amount: z.coerce.number().int("金額は整数で入力してください").positive("金額を入力してください").max(100_000_000),
  paymentMethod: z.enum(PAYMENT_METHODS),
  note: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(200).nullable()),
});

/** 日報の収入・支出の調整を追加する(売上以外のお金の出入り) */
export async function addCashEntry(_: CashEntryState, fd: FormData): Promise<CashEntryState> {
  await requireAuth();
  const p = CashEntryInput.safeParse(Object.fromEntries(fd.entries()));
  if (!p.success) return { error: p.error.issues[0].message };
  const [row] = await db.insert(cashEntries).values(p.data).returning();
  await logAudit({ actor: await auditActor(), action: "cash.add", targetType: "cash", targetId: row.id, details: { entry: p.data } });
  revalidatePath("/admin/reports");
  return { savedAt: Date.now() };
}

export async function deleteCashEntry(id: number) {
  await requireAuth();
  const row = await db.query.cashEntries.findFirst({ where: eq(cashEntries.id, id) });
  if (!row) return;
  await db.delete(cashEntries).where(eq(cashEntries.id, id));
  await logAudit({ actor: await auditActor(), action: "cash.delete", targetType: "cash", targetId: id, details: { entry: row } });
  revalidatePath("/admin/reports");
}
