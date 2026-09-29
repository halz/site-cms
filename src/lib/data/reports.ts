import "server-only";
import { and, asc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { dailyReports, reservations, sales } from "@/db/schema";
import { summarizeDay, summarizeMonth, type DailySummary } from "@/lib/domain/report";
import { monthRange } from "@/lib/domain/time";

export async function computeDailySummary(date: string): Promise<DailySummary> {
  const [daySales, dayReservations] = await Promise.all([
    db.query.sales.findMany({ where: eq(sales.date, date), with: { items: true } }),
    db.select({ status: reservations.status }).from(reservations).where(eq(reservations.date, date)),
  ]);

  const customerIds = [...new Set(daySales.map((s) => s.customerId).filter((id): id is number => id != null))];
  const returning = customerIds.length
    ? await db
        .selectDistinct({ customerId: sales.customerId })
        .from(sales)
        .where(and(inArray(sales.customerId, customerIds), lt(sales.date, date)))
    : [];
  const returningIds = new Set(returning.map((r) => r.customerId));
  const firstVisit = new Set(customerIds.filter((id) => !returningIds.has(id)));

  return summarizeDay(daySales, dayReservations, firstVisit);
}

export async function getClosedReport(date: string) {
  const row = await db.query.dailyReports.findFirst({ where: eq(dailyReports.date, date) });
  return row ? { ...row, snapshot: row.snapshot as DailySummary } : null;
}

/** 日報を締める(その時点の集計をスナップショット保存)。再締めで上書き */
export async function closeDay(date: string) {
  const snapshot = await computeDailySummary(date);
  const closedAt = new Date().toISOString();
  await db
    .insert(dailyReports)
    .values({ date, snapshot, closedAt })
    .onConflictDoUpdate({ target: dailyReports.date, set: { snapshot, closedAt } });
  return snapshot;
}

/** 売上が発生しているのに締めていない日 */
export async function getUnclosedDays(before: string) {
  const rows = await db
    .selectDistinct({ date: sales.date })
    .from(sales)
    .leftJoin(dailyReports, eq(dailyReports.date, sales.date))
    .where(and(lt(sales.date, before), sql`${dailyReports.date} is null`))
    .orderBy(asc(sales.date));
  return rows.map((r) => r.date);
}

export async function getMonthlySummary(month: string) {
  const { from, to } = monthRange(month);
  const days = await db
    .select({
      date: sales.date,
      total: sql<number>`sum(${sales.total})`,
      salesCount: sql<number>`count(*)`,
    })
    .from(sales)
    .where(and(gte(sales.date, from), lte(sales.date, to)))
    .groupBy(sales.date)
    .orderBy(asc(sales.date));
  return { days, summary: summarizeMonth(days) };
}

export async function getSalesForExport(from: string, to: string) {
  return db.query.sales.findMany({
    where: and(gte(sales.date, from), lte(sales.date, to)),
    orderBy: [asc(sales.date), asc(sales.id)],
    with: { items: true, customer: true },
  });
}
