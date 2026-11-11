import "server-only";
import { and, desc, eq, gte, like, notLike } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema";

type Exec = Pick<typeof db, "insert">;

export type AuditEntry = {
  actor: string; // "owner" | "customer:{id}"
  action: string; // checkin.self / checkin.staff / checkin.dismiss / reservation.walk_in / reservation.menus ...
  targetType: "reservation" | "checkin" | "customer" | "cash" | "settings";
  targetId?: number | null;
  details?: Record<string, unknown>;
};

export const ACTION_LABELS: Record<string, string> = {
  "checkin.self": "お客様がチェックイン",
  "checkin.staff": "スタッフがチェックイン",
  "checkin.dismiss": "受付待ちを取り下げ",
  "checkin.undo": "来店を取り消し(予約状態に戻す)",
  "reservation.walk_in": "受付から当日の予約を作成",
  "reservation.menus": "当日のメニューを変更",
  "reservation.steps": "タイムラインで工程の分数を調整",
  "sale.create": "会計",
  "sale.update": "会計を修正",
  "sale.void": "会計を削除",
  "cash.add": "収入・支出を追加",
  "cash.delete": "収入・支出を削除",
  "permissions.update": "権限を変更",
  "subscription.start": "サブスクを開始",
  "subscription.suspend": "サブスクを停止（支払い未確認）",
  "subscription.resume": "サブスクを再開",
  "subscription.cancel": "サブスクを解約",
  "subscription.cancel_by_customer": "お客様がサブスクを解約",
};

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
  await exec.insert(auditLogs).values({ actor: e.actor, action: e.action, targetType: e.targetType, targetId: e.targetId ?? null, details: e.details ?? null });
}

/** 操作履歴。includeSales = false なら会計の作成・修正・削除(sale.*)と権限の変更(permissions.*)は除く(オーナー以外には見せない) */
export async function listAuditLogs(opts: { limit?: number; sinceIso?: string; includeSales?: boolean } = {}) {
  return db.query.auditLogs.findMany({
    where: and(opts.sinceIso ? gte(auditLogs.createdAt, opts.sinceIso) : undefined, opts.includeSales === false ? and(notLike(auditLogs.action, "sale.%"), notLike(auditLogs.action, "permissions.%")) : undefined),
    orderBy: [desc(auditLogs.id)],
    limit: opts.limit ?? 50,
  });
}
