import "server-only";
import { and, count, desc, eq, gte, inArray, like, lt, notLike, or, sql, type SQL } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema";
import { auditActor } from "@/lib/auth";
import { ACTION_LABELS, type AuditActorKind, type AuditCategory, categoryOf } from "@/lib/domain/audit";
import { addDays } from "@/lib/domain/time";

type Exec = Pick<typeof db, "insert">;

export type AuditTargetType =
  | "reservation"
  | "checkin"
  | "customer"
  | "cash"
  | "settings"
  | "inventory"
  | "purchase"
  | "stocktake"
  | "supplier"
  | "promotion"
  | "lp"
  | "menu"
  | "staff"
  | "message"
  | "session"
  | "export"
  | "report"
  | "system";

export type AuditEntry = {
  actor: string; // "owner" | "staff" | "customer:{id}" | "system"
  action: string; // src/lib/domain/audit.ts の ACTION_LABELS
  targetType: AuditTargetType;
  targetId?: number | null;
  details?: Record<string, unknown>;
};

export { ACTION_LABELS };

/** 会計の明細のスナップショット(履歴に残す形) */
export type SaleSnapshot = {
  paymentMethod: string;
  total: number;
  items: { kind: string; name: string; amount: number }[];
};

/** 予約の会計の履歴(作成・修正・削除)。新しい順 */
export async function listSaleHistory(reservationId: number) {
  const rows = await db.query.auditLogs.findMany({
    where: and(eq(auditLogs.targetType, "reservation"), eq(auditLogs.targetId, reservationId), like(auditLogs.action, "sale.%")),
    orderBy: [desc(auditLogs.id)],
  });
  return rows.map((r) => {
    const d = (r.details ?? {}) as { before?: SaleSnapshot; after?: SaleSnapshot; reason?: string; nextStatus?: string };
    return { id: r.id, action: r.action, actor: r.actor, createdAt: r.createdAt, before: d.before ?? null, after: d.after ?? null, reason: d.reason ?? null, nextStatus: d.nextStatus ?? null };
  });
}

/** 操作履歴を 1 件記録する(トランザクション内でも使えるよう exec を受け取る) */
export async function logAudit(e: AuditEntry, exec: Exec = db): Promise<void> {
  await exec.insert(auditLogs).values({
    actor: e.actor,
    action: e.action,
    targetType: e.targetType,
    targetId: e.targetId ?? null,
    details: e.details ?? null,
    category: categoryOf(e.action),
  });
}

/** リクエスト元の IP と端末(ログインの記録用)。取れなければ空 */
export async function requestMeta(): Promise<{ ip?: string; userAgent?: string }> {
  try {
    const h = await headers();
    const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
    const ua = (h.get("user-agent") ?? "").slice(0, 200);
    return { ...(ip ? { ip } : {}), ...(ua ? { userAgent: ua } : {}) };
  } catch {
    return {};
  }
}

/**
 * 操作を監査ログに残す。actor を省くとログイン中の管理者(owner / staff)。
 * 記録に失敗しても元の操作は止めない(ログだけ出す)
 */
export async function audit(
  action: string,
  opts: { targetType: AuditTargetType; targetId?: number | null; details?: Record<string, unknown>; actor?: string; withRequest?: boolean } = { targetType: "system" },
): Promise<void> {
  try {
    const actor = opts.actor ?? (await auditActor());
    const details = opts.withRequest ? { ...(opts.details ?? {}), ...(await requestMeta()) } : opts.details;
    await logAudit({ actor, action, targetType: opts.targetType, targetId: opts.targetId ?? null, details: details && Object.keys(details).length ? details : undefined });
  } catch (e) {
    console.error("[audit] failed to record", action, e);
  }
}

export type AuditFilter = {
  categories?: AuditCategory[];
  from: string; // JST の日付
  to: string;
  actor?: AuditActorKind;
  q?: string;
  /** 特定の対象の記録だけ(例: 予約 #12) */
  target?: { type: string; id: number };
};

/** JST の日付の 0 時を UTC の ISO 文字列に */
const jstStartIso = (date: string) => new Date(`${date}T00:00:00+09:00`).toISOString();

/**
 * 絞り込み・件数に使う分類。保存済みの category 列は変えずに、以前は「経営」だった LP の操作と
 * 監査ログの書き出しを、いまの分類(domain の effectiveCategory と同じ規則)で数える
 */
const categoryExpr = sql<string>`CASE WHEN ${auditLogs.action} LIKE 'lp.%' THEN 'site' WHEN ${auditLogs.action} = 'export.audit' THEN 'settings' ELSE ${auditLogs.category} END`;

function auditWhere(f: AuditFilter, withCategory = true): SQL | undefined {
  const q = f.q?.trim();
  const actorCond =
    f.actor === "customer" ? like(auditLogs.actor, "customer:%") : f.actor ? eq(auditLogs.actor, f.actor) : undefined;
  return and(
    gte(auditLogs.createdAt, jstStartIso(f.from)),
    lt(auditLogs.createdAt, jstStartIso(addDays(f.to, 1))),
    withCategory && f.categories?.length ? inArray(categoryExpr, f.categories) : undefined,
    actorCond,
    f.target ? and(eq(auditLogs.targetType, f.target.type), eq(auditLogs.targetId, f.target.id)) : undefined,
    q ? or(like(auditLogs.action, `%${q}%`), like(auditLogs.details, `%${q}%`), ...actionsMatching(q).map((a) => eq(auditLogs.action, a))) : undefined,
  );
}

/** 操作名(日本語)にキーワードを含む action */
function actionsMatching(q: string): string[] {
  return Object.entries(ACTION_LABELS)
    .filter(([, label]) => label.includes(q))
    .map(([a]) => a);
}

/** 監査ログの画面用: 絞り込み・ページ送り・カテゴリ別の件数(カテゴリ以外の条件で数える) */
export async function listAuditPage(f: AuditFilter, page: number, pageSize = 100) {
  const where = auditWhere(f);
  const [rows, [{ n }], byCategory] = await Promise.all([
    db.select().from(auditLogs).where(where).orderBy(desc(auditLogs.id)).limit(pageSize).offset((page - 1) * pageSize),
    db.select({ n: count() }).from(auditLogs).where(where),
    db.select({ category: categoryExpr, n: count() }).from(auditLogs).where(auditWhere(f, false)).groupBy(categoryExpr),
  ]);
  return { rows, total: n, byCategory: Object.fromEntries(byCategory.map((r) => [r.category, r.n])) as Partial<Record<AuditCategory, number>> };
}

/** CSV 書き出し用(上限 20,000 件) */
export async function listAuditForExport(f: AuditFilter) {
  return db.select().from(auditLogs).where(auditWhere(f)).orderBy(desc(auditLogs.id)).limit(20000);
}

/** 操作履歴。includeSales = false なら会計の作成・修正・削除(sale.*)と権限の変更(permissions.*)は除く(オーナー以外には見せない) */
export async function listAuditLogs(opts: { limit?: number; sinceIso?: string; includeSales?: boolean } = {}) {
  return db.query.auditLogs.findMany({
    where: and(opts.sinceIso ? gte(auditLogs.createdAt, opts.sinceIso) : undefined, opts.includeSales === false ? and(notLike(auditLogs.action, "sale.%"), notLike(auditLogs.action, "permissions.%")) : undefined),
    orderBy: [desc(auditLogs.id)],
    limit: opts.limit ?? 50,
  });
}

/** 削除の記録(例: 予約を削除したとき)。削除済みの画面で「いつ・何を」を出すのに使う。無ければ null */
export async function findDeletion(targetType: AuditTargetType, targetId: number) {
  if (!Number.isInteger(targetId) || targetId <= 0) return null;
  return (
    (await db.query.auditLogs.findFirst({
      where: and(eq(auditLogs.action, `${targetType}.delete`), eq(auditLogs.targetType, targetType), eq(auditLogs.targetId, targetId)),
      orderBy: [desc(auditLogs.id)],
    })) ?? null
  );
}

/** 顧客をまとめたとき、まとめた先の顧客 ID(元の顧客のカルテを開いたときの移動先)。無ければ null */
export async function findMergeTarget(fromCustomerId: number): Promise<number | null> {
  if (!Number.isInteger(fromCustomerId) || fromCustomerId <= 0) return null;
  const row = await db.query.auditLogs.findFirst({
    where: and(eq(auditLogs.action, "customer.merge"), sql`json_extract(${auditLogs.details}, '$.from.id') = ${fromCustomerId}`),
    orderBy: [desc(auditLogs.id)],
  });
  return row?.targetId ?? null;
}
