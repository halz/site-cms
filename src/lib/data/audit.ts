import "server-only";
import { desc, gte } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema";

type Exec = Pick<typeof db, "insert">;

export type AuditEntry = {
  actor: string; // "owner" | "customer:{id}"
  action: string; // checkin.self / checkin.staff / checkin.dismiss / reservation.walk_in / reservation.menus ...
  targetType: "reservation" | "checkin" | "customer";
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
};

/** 操作履歴を 1 件記録する(トランザクション内でも使えるよう exec を受け取る) */
export async function logAudit(e: AuditEntry, exec: Exec = db): Promise<void> {
  await exec.insert(auditLogs).values({ actor: e.actor, action: e.action, targetType: e.targetType, targetId: e.targetId ?? null, details: e.details ?? null });
}

export async function listAuditLogs(opts: { limit?: number; sinceIso?: string } = {}) {
  return db.query.auditLogs.findMany({
    where: opts.sinceIso ? gte(auditLogs.createdAt, opts.sinceIso) : undefined,
    orderBy: [desc(auditLogs.id)],
    limit: opts.limit ?? 50,
  });
}
