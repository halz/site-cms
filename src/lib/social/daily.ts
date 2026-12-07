import "server-only";
import { getLpSettings } from "@/lp/public";
import { syncGoogleReviews } from "./google";
import { syncInstagram } from "./instagram";
import { getConnection } from "./store";

/**
 * 毎朝の定期処理(cron)から呼ぶ。LP 作成がオンのときだけ。
 * Instagram の投稿の取り込み・Google の口コミの取り込み。失敗しても例外は投げない
 */
export async function runDailySocial(): Promise<Record<string, unknown>> {
  if (!(await getLpSettings()).enabled) return { skipped: "lp_off" };
  const out: Record<string, unknown> = {};
  const [ig, google] = await Promise.all([getConnection("instagram"), getConnection("google")]);
  if (ig) out.instagram = await syncInstagram({ force: true }).catch((e) => ({ ok: false, error: String(e) }));
  if (google?.locationName) {
    out.googleReviews = await syncGoogleReviews({ force: true }).catch((e) => ({ ok: false, error: String(e) }));
  }
  return out;
}
