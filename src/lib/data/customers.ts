import "server-only";
import { and, asc, desc, eq, like, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, reservations, sales } from "@/db/schema";

export type CustomerStats = {
  visitCount: number;
  totalSpent: number;
  averageSpent: number;
  lastVisitDate: string | null;
  firstVisitDate: string | null;
};

export async function searchCustomers(q: string) {
  const term = q.trim();
  const statsSub = db
    .select({
      customerId: sales.customerId,
      visitCount: sql<number>`count(*)`.as("visit_count"),
      lastVisitDate: sql<string | null>`max(${sales.date})`.as("last_visit_date"),
    })
    .from(sales)
    .groupBy(sales.customerId)
    .as("stats");

  const digits = term.replace(/[^0-9]/g, "");
  const where = term
    ? or(
        like(customers.name, `%${term}%`),
        like(customers.kana, `%${term}%`),
        digits ? like(sql`replace(${customers.phone}, '-', '')`, `%${digits}%`) : undefined,
      )
    : undefined;

  return db
    .select({
      id: customers.id,
      name: customers.name,
      kana: customers.kana,
      phone: customers.phone,
      visitCount: sql<number>`coalesce(${statsSub.visitCount}, 0)`,
      lastVisitDate: statsSub.lastVisitDate,
    })
    .from(customers)
    .leftJoin(statsSub, eq(statsSub.customerId, customers.id))
    .where(where)
    .orderBy(sql`${statsSub.lastVisitDate} is null`, desc(statsSub.lastVisitDate), asc(customers.kana), asc(customers.name))
    .limit(200);
}

export async function listCustomersForPicker() {
  return db
    .select({ id: customers.id, name: customers.name, kana: customers.kana, phone: customers.phone })
    .from(customers)
    .orderBy(asc(customers.kana), asc(customers.name));
}

export async function getCustomer(id: number) {
  return db.query.customers.findFirst({ where: eq(customers.id, id) });
}

export async function getCustomerStats(id: number): Promise<CustomerStats> {
  const [row] = await db
    .select({
      visitCount: sql<number>`count(*)`,
      totalSpent: sql<number>`coalesce(sum(${sales.total}), 0)`,
      lastVisitDate: sql<string | null>`max(${sales.date})`,
      firstVisitDate: sql<string | null>`min(${sales.date})`,
    })
    .from(sales)
    .where(eq(sales.customerId, id));
  return {
    ...row,
    averageSpent: row.visitCount ? Math.round(row.totalSpent / row.visitCount) : 0,
  };
}

/** 来店履歴(カルテ・売上付き) 新しい順 */
export async function getCustomerHistory(id: number) {
  return db.query.reservations.findMany({
    where: and(eq(reservations.customerId, id)),
    orderBy: [desc(reservations.date), desc(reservations.startMin)],
    with: { menus: true, karte: true, sale: true },
    limit: 100,
  });
}

/** 直近の来店(会計済)のカルテ ─ 予約時・施術前の確認用 */
export async function getLastVisit(customerId: number, beforeDate?: string) {
  return db.query.reservations.findFirst({
    where: (r, { and, eq, lt }) =>
      and(eq(r.customerId, customerId), eq(r.status, "done"), beforeDate ? lt(r.date, beforeDate) : undefined),
    orderBy: [desc(reservations.date), desc(reservations.startMin)],
    with: { menus: true, karte: true },
  });
}
