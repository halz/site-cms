import "server-only";
import { eq } from "drizzle-orm";
import { db, settings } from "@/lp/host/db";
import { normalizeLpSettings, type LpSettings } from "@/lp/core/doc";
import { parseLpHosts } from "@/lp/core/routing";
import { lpFeatures } from "@/lp/host/features";

// LP 機能のオン・オフと、オフの間の転送先。ほかの設定と同じ settings テーブルに持つ
const LP_KEY = "lp";

export async function getLpSettings(): Promise<LpSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, LP_KEY) });
  const s = normalizeLpSettings(row?.value);
  // LP がアプリの中心のとき(CMS モード)は、オン・オフを持たない(いつもオン)
  return lpFeatures().alwaysOn ? { ...s, enabled: true } : s;
}

export async function saveLpSettings(value: LpSettings): Promise<void> {
  await db.insert(settings).values({ key: LP_KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

/** LP を出す独自ドメイン(環境変数 LP_HOST。カンマ区切りで複数可)。未設定なら空 */
export const lpHosts = () => parseLpHosts(process.env.LP_HOST);
