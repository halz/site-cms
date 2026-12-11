import "server-only";
import { getLpSettings } from "@/lp/public";
import { syncGoogleReviews } from "./google";
import { syncInstagram } from "./instagram";
import { getConnection, pruneReviews } from "./store";

/**
 * 毎朝の定期処理(cron)から呼ぶ。
 *  - 保存期間(30 日)を過ぎた Google の口コミを消す。LP 作成がオフでも、お店を選んでいなくても、取り込みが失敗しても行う(行が無ければ何も起きない)。消せなくても、あとの処理は止めない
 *  - LP 作成がオンのときだけ、Instagram の投稿の取り込み・Google の口コミの取り込み。失敗しても例外は投げない
 */
export async function runDailySocial(now: Date = new Date()): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  out.reviewsPruned = await pruneReviews(now).catch((e) => (console.error("口コミの保存期間の処理に失敗", e instanceof Error ? e.message : e), "failed"));
  if (!(await getLpSettings()).enabled) return { ...out, skipped: "lp_off" };
  const [ig, google] = await Promise.all([getConnection("instagram"), getConnection("google")]);
  if (ig) out.instagram = await syncInstagram({ force: true }).catch((e) => ({ ok: false, error: String(e) }));
  if (google?.locationName) {
    out.googleReviews = await syncGoogleReviews({ force: true }).catch((e) => ({ ok: false, error: String(e) }));
  }
  return out;
}
