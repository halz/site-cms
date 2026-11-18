import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import { type AiFeatureId, type AiSettings, isProviderReady, normalizeAiSettings } from "@/lib/domain/ai";

// AI の接続先の設定(認証情報を含む)。settings テーブルに持つ。読み書きできるのは Godmode の画面と、サーバー側の処理だけ
const AI_KEY = "ai";

export async function getAiSettings(): Promise<AiSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, AI_KEY) });
  return normalizeAiSettings(row?.value);
}

export async function saveAiSettings(value: AiSettings): Promise<void> {
  await db.insert(settings).values({ key: AI_KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

/** その機能の接続先の準備ができているか(認証情報が入っているか) */
export async function isAiFeatureReady(feature: AiFeatureId, s?: AiSettings): Promise<boolean> {
  const cfg = s ?? (await getAiSettings());
  return isProviderReady(cfg, cfg.features[feature].provider, { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY });
}
