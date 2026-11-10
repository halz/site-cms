import "server-only";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs, PAYMENT_METHODS, type PaymentMethod, reservations, sales, type SaleItemKind } from "@/db/schema";
import type { SaleSnapshot } from "./audit";
import type { HistoryRow } from "@/lib/domain/sales-history";

const asPayment = (p: string): PaymentMethod => ((PAYMENT_METHODS as readonly string[]).includes(p) ? (p as PaymentMethod) : "other");
const asKind = (k: string): SaleItemKind => (k === "product" || k === "discount" ? k : "service");

/**
 * 期間の会計。新しい順。
 * includeAudit(オーナー = Godmode のときだけ)なら、削除した会計と修正の回数も入れる
 */
export async function listSalesHistory(from: string, to: string, { includeAudit = false }: { includeAudit?: boolean } = {}): Promise<HistoryRow[]> {
  const [live, voids] = await Promise.all([
    db.query.sales.findMany({
      where: and(gte(sales.date, from), lte(sales.date, to)),
      with: { items: true, customer: true, reservation: { with: { staff: true } } },
    }),
    includeAudit
      ? db
          .select({ log: auditLogs, date: reservations.date, customerId: reservations.customerId })
          .from(auditLogs)
          .innerJoin(reservations, eq(reservations.id, auditLogs.targetId))
          .where(and(eq(auditLogs.action, "sale.void"), eq(auditLogs.targetType, "reservation"), gte(reservations.date, from), lte(reservations.date, to)))
      : Promise.resolve([]),
  ]);

  // 修正の回数(今の会計ができてからの sale.update)
  const reservationIds = live.map((s) => s.reservationId).filter((x): x is number => x != null);
  const updates = includeAudit && reservationIds.length
    ? await db
        .select({ targetId: auditLogs.targetId, createdAt: auditLogs.createdAt })
        .from(auditLogs)
        .where(and(eq(auditLogs.action, "sale.update"), eq(auditLogs.targetType, "reservation"), inArray(auditLogs.targetId, reservationIds)))
    : [];

  const voidCustomerIds = [...new Set(voids.map((v) => v.customerId))];
  const voidCustomers = voidCustomerIds.length ? await db.query.customers.findMany({ where: (c, { inArray: inA }) => inA(c.id, voidCustomerIds) }) : [];
  const customerName = new Map(voidCustomers.map((c) => [c.id, c.name]));

  const rows: HistoryRow[] = live.map((s) => ({
    key: `s${s.id}`,
    saleId: s.id,
    voidLogId: null,
    reservationId: s.reservationId,
    date: s.date,
    at: s.createdAt,
    customerId: s.customerId,
    customer: s.customer?.name ?? "（顧客なし）",
    staff: s.reservation?.staff?.name ?? null,
    paymentMethod: s.paymentMethod,
    total: s.total,
    items: s.items.map((i) => ({ kind: i.kind, name: i.name, amount: i.amount })),
    edits: updates.filter((u) => u.targetId === s.reservationId && u.createdAt >= s.createdAt).length,
    voided: false,
  }));
  for (const v of voids) {
    const before = (v.log.details as { before?: SaleSnapshot } | null)?.before;
    if (!before) continue;
    rows.push({
      key: `v${v.log.id}`,
      saleId: null,
      voidLogId: v.log.id,
      reservationId: v.log.targetId,
      date: v.date,
      at: v.log.createdAt,
      customerId: v.customerId,
      customer: customerName.get(v.customerId) ?? "",
      staff: null,
      paymentMethod: asPayment(before.paymentMethod),
      total: before.total,
      items: before.items.map((i) => ({ kind: asKind(i.kind), name: i.name, amount: i.amount })),
      edits: 0,
      voided: true,
    });
  }
  return rows.sort((a, b) => (a.date === b.date ? b.at.localeCompare(a.at) : b.date.localeCompare(a.date)));
}

/** モーダル用: 今ある会計 1 件 */
export async function getSaleDetail(saleId: number) {
  return db.query.sales.findFirst({
    where: eq(sales.id, saleId),
    with: { items: true, customer: true, reservation: { with: { staff: true } } },
  });
}

/** モーダル用: 削除した会計 1 件(履歴の記録から) */
export async function getVoidedSale(logId: number) {
  const log = await db.query.auditLogs.findFirst({ where: and(eq(auditLogs.id, logId), eq(auditLogs.action, "sale.void")) });
  if (!log?.targetId) return null;
  const r = await db.query.reservations.findFirst({ where: eq(reservations.id, log.targetId), with: { customer: true, staff: true } });
  const d = (log.details ?? {}) as { before?: SaleSnapshot; reason?: string | null };
  if (!r || !d.before) return null;
  return { log, reservation: r, before: d.before, reason: d.reason ?? null };
}
