import "server-only";
import { isCmsMode } from "@/lib/app-mode";
import { getLpSettings } from "@/lp/public";
import { audit } from "@/lib/data/audit";
import { applyGoogleHours } from "./google-sync";
import { syncGoogleReviews } from "./google";
import { syncInstagram } from "./instagram";
import { getConnection, getSocialSettings } from "./store";

/**
 * 毎朝の定期処理(cron)から呼ぶ。LP 作成がオンのときだけ。
 * Instagram の投稿の取り込み・Google の口コミの取り込み・(オンなら)営業時間の反映。失敗しても例外は投げない
 */
export async function runDailySocial(): Promise<Record<string, unknown>> {
  if (!(await getLpSettings()).enabled) return { skipped: "lp_off" };
  const out: Record<string, unknown> = {};
  const [ig, google, s] = await Promise.all([getConnection("instagram"), getConnection("google"), getSocialSettings()]);
  if (ig) out.instagram = await syncInstagram({ force: true }).catch((e) => ({ ok: false, error: String(e) }));
  if (google?.locationName) {
    out.googleReviews = await syncGoogleReviews({ force: true }).catch((e) => ({ ok: false, error: String(e) }));
    // 営業時間の反映はサロンの管理画面だけ(CMS モードでは設定の欄も出さない)
    if (s.gbpAutoSync && !isCmsMode()) {
      try {
        const r = await applyGoogleHours();
        out.googleHours = r;
        if (r.changed) await audit("social.google_hours", { actor: "system", targetType: "system", details: { regularChanged: r.regularChanged, specialAdd: r.specialAdd, specialRemove: r.specialRemove, auto: true } });
      } catch (e) {
        out.googleHours = { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    }
  }
  return out;
}
