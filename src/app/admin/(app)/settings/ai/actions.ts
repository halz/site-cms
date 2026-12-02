"use server";

import { revalidatePath } from "next/cache";
import { requireGod } from "@/lib/auth";
import { listAiModels, testAiFeature } from "@/lib/ai/client";
import { getAiSettings, saveAiSettings } from "@/lib/ai/settings";
import { audit } from "@/lib/data/audit";
import {
  AI_FEATURES,
  AI_PROVIDERS,
  AI_SECRET_FIELDS,
  type AiCredentials,
  type AiFeatureId,
  type AiProviderId,
  type AiSettings,
  baseUrlProblem,
  modelProblem,
  serviceAccountProblem,
} from "@/lib/domain/ai";

export type AiFormState = { error?: string; ok?: string } | null;

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();
const isProvider = (v: string): v is AiProviderId => (AI_PROVIDERS as readonly string[]).includes(v);
const isFeature = (v: string): v is AiFeatureId => (AI_FEATURES as readonly string[]).includes(v);

/**
 * 接続先の認証情報を保存する(Godmode だけ)。
 * 秘密の値(API キーなど)は、入力したときだけ置き換える。空欄なら今の値のまま、「削除」にチェックすると消す
 */
export async function saveAiCredentials(provider: string, _: AiFormState, fd: FormData): Promise<AiFormState> {
  await requireGod();
  if (!isProvider(provider)) return { error: "接続先が正しくありません" };
  const s = await getAiSettings();
  const before = s.credentials[provider] as Record<string, string | null>;
  const next: Record<string, string | null> = { ...before };
  const secrets = AI_SECRET_FIELDS[provider] as string[];
  for (const key of Object.keys(before)) {
    const v = text(fd, key);
    if (secrets.includes(key)) {
      if (fd.get(`clear_${key}`) === "on") next[key] = null;
      else if (v) next[key] = v;
    } else {
      next[key] = v;
    }
  }
  // 入力のチェック
  if (provider === "openai_compatible" && next.baseUrl) {
    const problem = baseUrlProblem(next.baseUrl);
    if (problem) return { error: problem };
  }
  if (provider === "vertex" && next.serviceAccountJson && next.serviceAccountJson !== before.serviceAccountJson) {
    const problem = serviceAccountProblem(next.serviceAccountJson);
    if (problem) return { error: problem };
  }
  if (provider === "bedrock" && next.accessKeyId && !next.secretAccessKey && !next.apiKey) return { error: "アクセスキーを使う場合は、シークレットアクセスキーも入力してください" };

  const changed = Object.keys(next).filter((k) => next[k] !== before[k]);
  if (!changed.length) return { ok: "変更はありません" };
  await saveAiSettings({ ...s, credentials: { ...s.credentials, [provider]: next } as AiCredentials });
  // 値は残さず、どの項目を変えたかだけ記録する
  await audit("settings.ai_credentials", { actor: "owner", targetType: "settings", details: { provider, changed } });
  revalidatePath("/", "layout");
  return { ok: "保存しました" };
}

function readFeature(feature: AiFeatureId, fd: FormData): { provider: AiProviderId; model: string } | { error: string } {
  const provider = text(fd, "provider");
  const model = text(fd, "model");
  if (!isProvider(provider)) return { error: "接続先を選んでください" };
  const problem = modelProblem(model);
  if (problem) return { error: problem };
  void feature;
  return { provider, model };
}

/** 機能ごとの接続先・モデル(と、LP の AI 編集のオン・オフ・月の上限)を保存する */
export async function saveAiFeature(feature: string, _: AiFormState, fd: FormData): Promise<AiFormState> {
  await requireGod();
  if (!isFeature(feature)) return { error: "機能が正しくありません" };
  const r = readFeature(feature, fd);
  if ("error" in r) return r;
  const s = await getAiSettings();
  const next: AiSettings = { ...s, features: { ...s.features, [feature]: r } };
  if (feature === "lp") {
    const limitText = text(fd, "monthlyLimit");
    const limit = limitText === "" ? null : Number(limitText);
    if (limit !== null && !(Number.isInteger(limit) && limit >= 0 && limit <= 100000)) return { error: "月の上限は 0 以上の整数で入力してください（空欄で上限なし）" };
    next.lpAi = { enabled: fd.get("enabled") === "on", monthlyLimit: limit };
  }
  const before = { ...s.features[feature], ...(feature === "lp" ? s.lpAi : {}) };
  const after = { ...next.features[feature], ...(feature === "lp" ? next.lpAi : {}) };
  if (JSON.stringify(before) === JSON.stringify(after)) return { ok: "変更はありません" };
  await saveAiSettings(next);
  await audit("settings.ai_feature", { actor: "owner", targetType: "settings", details: { feature, before, after } });
  revalidatePath("/", "layout");
  return { ok: "保存しました" };
}

/** 接続を試す(保存前の接続先・モデルでも試せる)。短い問い合わせを 1 回送る */
export async function testAiConnection(feature: string, provider: string, model: string): Promise<AiFormState> {
  await requireGod();
  if (!isFeature(feature) || !isProvider(provider)) return { error: "接続先が正しくありません" };
  const problem = modelProblem(model);
  if (problem) return { error: problem };
  const s = await getAiSettings();
  const r = await testAiFeature(feature, { ...s, features: { ...s.features, [feature]: { provider, model: model.trim() } } });
  await audit("settings.ai_test", { actor: "owner", targetType: "settings", details: { feature, provider, model, ok: r.ok, ...(r.ok ? {} : { error: r.error }) } });
  return r.ok ? { ok: `つながりました（${(r.ms / 1000).toFixed(1)} 秒）` } : { error: r.error };
}

/** モデルの一覧(Anthropic・OpenAI・OpenAI 互換・Gemini だけ) */
export async function fetchAiModels(provider: string): Promise<string[]> {
  await requireGod();
  if (!isProvider(provider)) return [];
  return listAiModels(provider, await getAiSettings());
}
