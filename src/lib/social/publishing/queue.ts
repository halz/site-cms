import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { publishingPosts as posts } from "@/db/schema";
import { accountForDispatch } from "./store";
import { publishPost, refreshAccount } from "./providers";

const uncertain = "送信結果が不明です。重複を防ぐため、投稿先で確認してください";

// 同じ送信先のトークン更新が重ならないように、送信先ごとに1件だけ確保。
// API 呼び出し中は DB のトランザクションを保持しない。
async function dispatch(now: string) {
  const [job] = await db.update(posts).set({ status: "publishing", claimedAt: now })
    .where(sql`id = (
      SELECT q.id FROM publishing_posts q
      WHERE q.status = 'scheduled' AND q.scheduled_at <= ${now}
      AND NOT EXISTS (SELECT 1 FROM publishing_posts busy
        WHERE busy.provider = q.provider AND busy.account_id = q.account_id AND busy.status = 'publishing')
      ORDER BY q.scheduled_at, q.id LIMIT 1
    ) AND status = 'scheduled'`).returning();
  if (!job) return;
  const claimed = and(eq(posts.id, job.id), eq(posts.status, "publishing"), eq(posts.claimedAt, now));
  let sending = false;
  try {
    const account = await accountForDispatch(job.provider, job.accountId, refreshAccount);
    sending = true;
    const result = await publishPost(account, { text: job.text, imageUrl: job.imageUrl });
    if (!result.id) throw new Error();
    await db.update(posts).set({ status: "published", remoteId: result.id }).where(claimed);
    return "published";
  } catch {
    // 外部の例外に秘密情報が混ざる場合がある。結果が曖昧な場合も自動再送はしない。
    const error = sending ? uncertain : "認可を確認できませんでした。接続し直してください";
    await db.update(posts).set({ status: "review", error }).where(claimed);
    return "review";
  }
}

export async function runDue() {
  const now = new Date();
  // 関数の強制終了などで残ったジョブは、再実行せず手動確認へ。
  const stale = await db.update(posts).set({ status: "review", error: uncertain })
    .where(and(eq(posts.status, "publishing"), lt(posts.claimedAt, new Date(+now - 15 * 60000).toISOString())));
  const results = await Promise.all(Array.from({ length: 3 }, () => dispatch(now.toISOString())));
  return {
    published: results.filter((r) => r === "published").length,
    review: stale.rowsAffected + results.filter((r) => r === "review").length,
  };
}
