// AI の接続先(LLM プロバイダー)の設定。DB には触らない純関数。
// 機能(伝票の読み取り・LP の AI 編集)ごとに、接続先とモデルを別々に選べる。
// 接続先の認証情報(API キーなど)は設定画面で入力して DB に保存する(LINE・SMS と同じ)。画面には伏せ字でだけ出す。

export const AI_PROVIDERS = ["anthropic", "bedrock", "vertex", "foundry", "openai", "gemini", "openai_compatible"] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
  anthropic: "Anthropic（Claude）",
  bedrock: "Amazon Bedrock（Claude）",
  vertex: "Google Cloud Vertex AI（Claude）",
  foundry: "Microsoft Foundry（Claude）",
  openai: "OpenAI",
  gemini: "Google Gemini",
  openai_compatible: "OpenAI 互換（ローカル LLM など）",
};

/** Claude を使う接続先(同じ書き方で呼べる) */
export const CLAUDE_PROVIDERS: AiProviderId[] = ["anthropic", "bedrock", "vertex", "foundry"];

export type AiCredentials = {
  anthropic: { apiKey: string | null };
  // API キー(Bedrock API key)か、アクセスキー + シークレットのどちらか
  bedrock: { region: string; apiKey: string | null; accessKeyId: string | null; secretAccessKey: string | null };
  // サービスアカウントの鍵(JSON)で認証する
  vertex: { projectId: string; region: string; serviceAccountJson: string | null };
  foundry: { resource: string; apiKey: string | null };
  openai: { apiKey: string | null };
  gemini: { apiKey: string | null };
  // Ollama・LM Studio・vLLM など、OpenAI と同じ形の API(…/v1)。API キーは無くてもよい
  openai_compatible: { baseUrl: string; apiKey: string | null };
};

/** 画面に値を出さない項目(伏せ字で「設定済み」とだけ出す。監査ログにも値を残さない) */
export const AI_SECRET_FIELDS: { [P in AiProviderId]: (keyof AiCredentials[P])[] } = {
  anthropic: ["apiKey"],
  bedrock: ["apiKey", "secretAccessKey"],
  vertex: ["serviceAccountJson"],
  foundry: ["apiKey"],
  openai: ["apiKey"],
  gemini: ["apiKey"],
  openai_compatible: ["apiKey"],
};

export const AI_FEATURES = ["ocr", "lp"] as const;
export type AiFeatureId = (typeof AI_FEATURES)[number];
export const AI_FEATURE_LABELS: Record<AiFeatureId, string> = { ocr: "仕入伝票の AI 読み取り", lp: "LP の AI 編集" };

export type AiFeatureConfig = { provider: AiProviderId; model: string };

export type AiSettings = {
  credentials: AiCredentials;
  features: Record<AiFeatureId, AiFeatureConfig>;
  // LP の AI 編集を使うか(LP 作成の機能がオンのときだけ意味がある)と、月の回数の上限(null = 上限なし)
  lpAi: { enabled: boolean; monthlyLimit: number | null };
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  credentials: {
    anthropic: { apiKey: null },
    bedrock: { region: "", apiKey: null, accessKeyId: null, secretAccessKey: null },
    vertex: { projectId: "", region: "global", serviceAccountJson: null },
    foundry: { resource: "", apiKey: null },
    openai: { apiKey: null },
    gemini: { apiKey: null },
    openai_compatible: { baseUrl: "", apiKey: null },
  },
  // 伝票の読み取りは、これまでどおり Anthropic の Sonnet(速さと費用を優先)
  features: { ocr: { provider: "anthropic", model: "claude-sonnet-5-5" }, lp: { provider: "anthropic", model: "claude-opus-5-5" } },
  lpAi: { enabled: false, monthlyLimit: 300 },
};

/** モデル名の入力例(画面の候補)。一覧を取得できる接続先では、取得した一覧も出す */
export const AI_MODEL_SUGGESTIONS: Record<AiProviderId, string[]> = {
  anthropic: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
  bedrock: ["anthropic.claude-opus-5-5", "anthropic.claude-sonnet-5-5", "anthropic.claude-haiku-5-5"],
  vertex: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
  foundry: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
  openai: [],
  gemini: [],
  openai_compatible: [],
};

// ---- 保存値の正規化 ----

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max = 200): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const secret = (v: unknown, max = 20000): string | null => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || null;
};
const isProvider = (v: unknown): v is AiProviderId => typeof v === "string" && (AI_PROVIDERS as readonly string[]).includes(v);

export function normalizeAiSettings(v: unknown): AiSettings {
  const o = obj(v);
  const c = obj(o.credentials);
  const f = obj(o.features);
  const d = DEFAULT_AI_SETTINGS;
  const feature = (id: AiFeatureId): AiFeatureConfig => {
    const x = obj(f[id]);
    return isProvider(x.provider) ? { provider: x.provider, model: str(x.model) || d.features[id].model } : { ...d.features[id] };
  };
  const bedrock = obj(c.bedrock);
  const vertex = obj(c.vertex);
  const foundry = obj(c.foundry);
  const compat = obj(c.openai_compatible);
  const lp = obj(o.lpAi);
  const limit = lp.monthlyLimit;
  return {
    credentials: {
      anthropic: { apiKey: secret(obj(c.anthropic).apiKey) },
      bedrock: { region: str(bedrock.region, 40), apiKey: secret(bedrock.apiKey), accessKeyId: secret(bedrock.accessKeyId, 200), secretAccessKey: secret(bedrock.secretAccessKey) },
      vertex: { projectId: str(vertex.projectId, 100), region: str(vertex.region, 40) || "global", serviceAccountJson: secret(vertex.serviceAccountJson) },
      foundry: { resource: str(foundry.resource, 100), apiKey: secret(foundry.apiKey) },
      openai: { apiKey: secret(obj(c.openai).apiKey) },
      gemini: { apiKey: secret(obj(c.gemini).apiKey) },
      openai_compatible: { baseUrl: str(compat.baseUrl, 500), apiKey: secret(compat.apiKey) },
    },
    features: { ocr: feature("ocr"), lp: feature("lp") },
    lpAi: {
      enabled: lp.enabled === true,
      monthlyLimit: limit === null ? null : Number.isInteger(limit) && (limit as number) >= 0 ? Math.min(limit as number, 100000) : d.lpAi.monthlyLimit,
    },
  };
}

// ---- 入力のチェック ----

/** その接続先を使う準備ができているか(必要な項目が入っているか)。env = 環境変数(Anthropic は ANTHROPIC_API_KEY でもよい) */
export function isProviderReady(s: AiSettings, p: AiProviderId, env: { ANTHROPIC_API_KEY?: string } = {}): boolean {
  const c = s.credentials;
  switch (p) {
    case "anthropic":
      return Boolean(c.anthropic.apiKey || env.ANTHROPIC_API_KEY);
    case "bedrock":
      return Boolean(c.bedrock.region && (c.bedrock.apiKey || (c.bedrock.accessKeyId && c.bedrock.secretAccessKey)));
    case "vertex":
      return Boolean(c.vertex.projectId && c.vertex.region && c.vertex.serviceAccountJson);
    case "foundry":
      return Boolean(c.foundry.resource && c.foundry.apiKey);
    case "openai":
      return Boolean(c.openai.apiKey);
    case "gemini":
      return Boolean(c.gemini.apiKey);
    case "openai_compatible":
      return Boolean(c.openai_compatible.baseUrl) && baseUrlProblem(c.openai_compatible.baseUrl) === null;
  }
}

/** モデル名の入力エラー。問題なければ null */
export function modelProblem(model: string): string | null {
  if (!model.trim()) return "モデル名を入力してください";
  if (model.length > 200 || /\s/.test(model)) return "モデル名に空白は使えません（例: claude-sonnet-5-5）";
  return null;
}

/**
 * OpenAI 互換の接続先 URL のエラー。問題なければ null。
 * http(s) だけ。URL に ID・パスワードを埋め込む書き方と、クラウドの内部情報の場所(169.254.x.x など)は断る
 * (このサーバーから、その URL に AI のリクエストを送るため)。
 */
export function baseUrlProblem(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return "URL の形式が正しくありません（例: https://llm.example.com/v1）";
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "http:// か https:// で始まる URL を入力してください";
  if (u.username || u.password) return "URL に ID やパスワードを含めないでください（API キーの欄に入力してください）";
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (/^169\.254\./.test(host) || host === "metadata.google.internal" || host === "metadata" || host.startsWith("fe80:") || host === "fd00:ec2::254") {
    return "この URL には接続できません";
  }
  return null;
}

/** ローカル(この PC・社内ネットワーク)の URL か。Vercel など外のサーバーからは届かないので、画面で注意を出す */
export function isLocalUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return h === "localhost" || h.endsWith(".local") || h === "::1" || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  } catch {
    return false;
  }
}

/** 伏せ字(末尾 4 文字だけ見せる) */
export function maskSecret(s: string | null): string | null {
  if (!s) return null;
  return s.length <= 8 ? "••••" : `••••${s.slice(-4)}`;
}

/** Vertex のサービスアカウントの鍵(JSON)のエラー。問題なければ null */
export function serviceAccountProblem(json: string): string | null {
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    if (o.type !== "service_account" || typeof o.client_email !== "string" || typeof o.private_key !== "string") return "サービスアカウントの鍵（JSON）を貼り付けてください";
    return null;
  } catch {
    return "JSON の形式が正しくありません。ダウンロードした鍵のファイルの中身をそのまま貼り付けてください";
  }
}

// ---- 月の上限 ----

/** LP の AI 編集を、今月あと何回使えるか(null = 上限なし) */
export function lpAiRemaining(s: AiSettings, usedThisMonth: number): number | null {
  return s.lpAi.monthlyLimit === null ? null : Math.max(0, s.lpAi.monthlyLimit - usedThisMonth);
}
