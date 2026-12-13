import "server-only";
import { and, count, gte, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema";

/**
 * 今月(日本時間)に「LP の AI 編集」の枠を使った回数。
 * 監査ログの「lp.ai_edit」(LP の AI 編集)・「lp.ai_draft」(タイトル・説明・写真の説明の AI 下書き)・「lp.ai_setup」(かんたん開設の AI 下書き)・「social.review_ai」(口コミの返信の AI 下書き)・「social.publish.ai」(SNS投稿のAI下書き)を数える(同じ月の上限を分け合う)
 */
export async function countLpAiThisMonth(now = new Date()): Promise<number> {
  const jst = new Date(now.getTime() + 9 * 3600_000);
  const monthStartUtc = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), 1) - 9 * 3600_000).toISOString();
  const [{ n }] = await db.select({ n: count() }).from(auditLogs).where(and(inArray(auditLogs.action, ["lp.ai_edit", "lp.ai_draft", "lp.ai_setup", "social.review_ai", "social.publish.ai"]), gte(auditLogs.createdAt, monthStartUtc)));
  return n;
}
