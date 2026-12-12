import "server-only";
import { AnthropicBedrockMantle } from "@anthropic-ai/bedrock-sdk";
import { AnthropicFoundry } from "@anthropic-ai/foundry-sdk";
import Anthropic from "@anthropic-ai/sdk";
import { AnthropicVertex } from "@anthropic-ai/vertex-sdk";
import { GoogleGenAI } from "@google/genai";
import { GoogleAuth } from "google-auth-library";
import OpenAI from "openai";
import { z } from "zod";
import { type AiFeatureId, type AiProviderId, type AiSettings, AI_PROVIDER_LABELS, baseUrlProblem, isProviderReady } from "@/lib/domain/ai";
import { getAiSettings } from "./settings";

// AI への問い合わせを、設定画面で選んだ接続先(LLM プロバイダー)に送る。
// どの接続先でも「決まった形の JSON(zod のスキーマ)」で答えを受け取り、受け取ったあとで必ずスキーマで検査する
// (接続先によっては形の指定を守らないことがあるため)。

/**
 * エラーの種類(呼び出し側が、文言ではなく種類で分けるため。付けないものもある)
 * shape = 答えが決まった形でなかった / timeout = 待つ時間の上限を超えた / aborted = 呼び出し側がやめた / setting = 接続先の設定が済んでいない
 */
export type AiErrorKind = "shape" | "timeout" | "aborted" | "setting";

/** 画面にそのまま出せるエラー */
export class AiError extends Error {
  constructor(
    message: string,
    readonly kind?: AiErrorKind,
  ) {
    super(message);
  }
}

export type AiImage = { base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" };

export type GenerateJsonInput<T> = {
  feature: AiFeatureId;
  system: string;
  prompt: string;
  images?: AiImage[];
  schema: z.ZodType<T>;
  /** スキーマの名前(英数字と _ だけ。OpenAI が使う) */
  schemaName: string;
  maxTokens?: number;
  /** 設定画面の「接続を試す」用: 保存前の設定で試す */
  settings?: AiSettings;
  /** 呼び出し側がやめるための合図(やめると、待たずに AiError("…", "aborted") で終わる)。付けなければ、これまでどおり */
  signal?: AbortSignal;
  /** 待つ時間の上限(ミリ秒)。超えると AiError("…", "timeout")。付けなければ、これまでどおり(各社の SDK の既定) */
  timeoutMs?: number;
};

type Request = Omit<GenerateJsonInput<unknown>, "feature" | "settings" | "signal" | "timeoutMs"> & { model: string; jsonSchema: Record<string, unknown>; maxTokens: number; abort?: AbortSignal };

/** zod のスキーマを、各社に渡せる JSON Schema にする($schema の宣言は外す) */
function toJsonSchema(schema: z.ZodType<unknown>): Record<string, unknown> {
  const { $schema: _omit, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  void _omit;
  return rest;
}

/** 答えの文字から JSON を取り出して、スキーマで検査する(```json で囲まれていても読む) */
export function parseJsonAnswer<T>(text: string | null | undefined, schema: z.ZodType<T>): T {
  if (!text) throw new AiError("AI から答えが返ってきませんでした", "shape");
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = (fenced ? fenced[1] : text).trim();
  const start = body.search(/[[{]/);
  let value: unknown;
  try {
    value = JSON.parse(start > 0 ? body.slice(start) : body);
  } catch {
    throw new AiError("AI の答えを読み取れませんでした（形式が違います）", "shape");
  }
  const r = schema.safeParse(value);
  if (!r.success) throw new AiError("AI の答えが決まった形になっていませんでした。もう一度お試しください", "shape");
  return r.data;
}

/** その機能に設定した接続先に問い合わせて、スキーマどおりの答えを返す */
export async function generateJson<T>(input: GenerateJsonInput<T>): Promise<T> {
  const s = input.settings ?? (await getAiSettings());
  const { provider, model } = s.features[input.feature];
  if (!isProviderReady(s, provider, { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY })) {
    throw new AiError(`AI の接続先（${AI_PROVIDER_LABELS[provider]}）の設定が済んでいません。設定 → AI 連携 で入力してください`, "setting");
  }
  // やめる合図と時間の上限(どちらも無ければ、signal なしのこれまでの呼び出し)
  const timer = input.timeoutMs ? AbortSignal.timeout(input.timeoutMs) : undefined;
  const signals = [input.signal, timer].filter((x): x is AbortSignal => Boolean(x));
  const abort = signals.length ? AbortSignal.any(signals) : undefined;
  const req: Request = { system: input.system, prompt: input.prompt, images: input.images, schema: input.schema, schemaName: input.schemaName, model, jsonSchema: toJsonSchema(input.schema as z.ZodType<unknown>), maxTokens: input.maxTokens ?? 16000, abort };
  try {
    const text = await callProvider(provider, s, req);
    return parseJsonAnswer(text, input.schema);
  } catch (e) {
    if (abort?.aborted) throw new AiError(timer?.aborted ? "AI の答えが時間内に返りませんでした" : "AI の答えを待つのをやめました", timer?.aborted ? "timeout" : "aborted");
    throw toAiError(e, provider);
  }
}

async function callProvider(provider: AiProviderId, s: AiSettings, req: Request): Promise<string | null> {
  const c = s.credentials;
  switch (provider) {
    case "anthropic":
      return callClaude(new Anthropic({ apiKey: c.anthropic.apiKey ?? process.env.ANTHROPIC_API_KEY }), req, { serverFallback: true });
    case "bedrock":
      return callClaude(
        new AnthropicBedrockMantle({
          awsRegion: c.bedrock.region,
          ...(c.bedrock.apiKey ? { apiKey: c.bedrock.apiKey } : { awsAccessKey: c.bedrock.accessKeyId, awsSecretAccessKey: c.bedrock.secretAccessKey }),
        }),
        req,
      );
    case "vertex": {
      const googleAuth = new GoogleAuth({ credentials: JSON.parse(c.vertex.serviceAccountJson ?? "{}"), scopes: "https://www.googleapis.com/auth/cloud-platform" });
      return callClaude(new AnthropicVertex({ projectId: c.vertex.projectId, region: c.vertex.region, googleAuth }), req);
    }
    case "foundry":
      return callClaude(new AnthropicFoundry({ resource: c.foundry.resource, apiKey: c.foundry.apiKey ?? undefined }), req);
    case "openai":
      return callOpenAi(new OpenAI({ apiKey: c.openai.apiKey ?? "" }), req, { compatible: false });
    case "openai_compatible": {
      const problem = baseUrlProblem(c.openai_compatible.baseUrl);
      if (problem) throw new AiError(problem);
      // ローカルの LLM は API キーが要らないことが多い。SDK は空のキーを受け付けないので、仮の値を入れる
      return callOpenAi(new OpenAI({ baseURL: c.openai_compatible.baseUrl, apiKey: c.openai_compatible.apiKey ?? "not-needed" }), req, { compatible: true });
    }
    case "gemini":
      return callGemini(new GoogleGenAI({ apiKey: c.gemini.apiKey ?? "" }), req);
  }
}

// ---- Claude(Anthropic・Bedrock・Vertex・Foundry) ----

/** モデル名(Bedrock の「anthropic.」は外す) */
const baseModel = (m: string) => m.replace(/^(?:[a-z]+\.)?anthropic\./, "");
/** 思考の深さ(effort)を指定できるモデル(Claude 4.6 以降) */
const supportsEffort = (m: string) => /^claude-(?:(?:opus|sonnet|haiku|fable|mythos)-[5-9]|opus-4-[6-9]|sonnet-4-6)/.test(baseModel(m));
/** 安全のための判定で断られたとき、Anthropic のサーバー側で別のモデルに引き継げるモデル */
const SERVER_FALLBACK_MODELS = ["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"];

type ClaudeLikeResponse = { stop_reason: string | null; content: { type: string; text?: string }[] };
type ClaudeLikeClient = { messages: { create(params: never, options?: { signal: AbortSignal }): Promise<unknown> }; beta?: unknown };

async function callClaude(client: ClaudeLikeClient, req: Request, opts: { serverFallback?: boolean } = {}): Promise<string | null> {
  const params = {
    model: req.model,
    max_tokens: req.maxTokens,
    system: req.system,
    messages: [
      {
        role: "user",
        content: [
          ...(req.images ?? []).map((img) => ({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } })),
          { type: "text", text: req.prompt },
        ],
      },
    ],
    output_config: { format: { type: "json_schema", schema: req.jsonSchema }, ...(supportsEffort(req.model) ? { effort: "medium" } : {}) },
  };
  const useFallback = opts.serverFallback && SERVER_FALLBACK_MODELS.includes(baseModel(req.model));
  // Anthropic に直接つなぐときは、断られた場合にサーバー側で別のモデルへ引き継ぐ(これまでの伝票の読み取りと同じ)
  const res = (
    useFallback
      ? await (client as unknown as Anthropic).beta.messages.create({ ...(params as object), betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } as never, req.abort ? { signal: req.abort } : undefined)
      : await (client.messages.create as (p: never, o?: { signal: AbortSignal }) => Promise<unknown>)(params as never, req.abort ? { signal: req.abort } : undefined)
  ) as ClaudeLikeResponse;
  if (res.stop_reason === "refusal") throw new AiError("この内容は AI が対応できませんでした。言い方を変えてお試しください");
  if (res.stop_reason === "max_tokens") throw new AiError("AI の答えが長すぎて途中で切れました", "shape");
  return res.content.find((b) => b.type === "text")?.text ?? null;
}

// ---- OpenAI・OpenAI 互換 ----

async function callOpenAi(client: OpenAI, req: Request, opts: { compatible: boolean }): Promise<string | null> {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: req.system },
    {
      role: "user",
      content: [
        ...(req.images ?? []).map((img) => ({ type: "image_url" as const, image_url: { url: `data:${img.mediaType};base64,${img.base64}` } })),
        { type: "text" as const, text: req.prompt },
      ],
    },
  ];
  const format = { type: "json_schema" as const, json_schema: { name: req.schemaName, schema: req.jsonSchema, strict: true } };
  const limits = opts.compatible ? { max_tokens: req.maxTokens } : { max_completion_tokens: req.maxTokens };
  try {
    const res = await client.chat.completions.create({ model: req.model, messages, response_format: format, ...limits }, req.abort ? { signal: req.abort } : undefined);
    return res.choices[0]?.message?.content ?? null;
  } catch (e) {
    // ローカルの LLM には、答えの形(json_schema)の指定に対応していないものがある。そのときは指示文で形を伝えて、もう一度だけ試す
    if (!opts.compatible || !(e instanceof OpenAI.BadRequestError)) throw e;
    const withSchema: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: `${req.system}\n\n答えは次の JSON Schema に合う JSON だけを返してください。説明の文章は付けないこと。\n${JSON.stringify(req.jsonSchema)}` },
      messages[1],
    ];
    const res = await client.chat.completions.create({ model: req.model, messages: withSchema, ...limits }, req.abort ? { signal: req.abort } : undefined);
    return res.choices[0]?.message?.content ?? null;
  }
}

// ---- Google Gemini ----

async function callGemini(ai: GoogleGenAI, req: Request): Promise<string | null> {
  const res = await ai.models.generateContent({
    model: req.model,
    contents: [
      {
        role: "user",
        parts: [...(req.images ?? []).map((img) => ({ inlineData: { mimeType: img.mediaType, data: img.base64 } })), { text: req.prompt }],
      },
    ],
    config: { systemInstruction: req.system, responseMimeType: "application/json", responseJsonSchema: req.jsonSchema, maxOutputTokens: req.maxTokens, ...(req.abort ? { abortSignal: req.abort } : {}) },
  });
  return res.text ?? null;
}

// ---- エラー ----

/** 各社の SDK のエラーを、画面に出せる文言にする */
function toAiError(e: unknown, provider: AiProviderId): AiError {
  if (e instanceof AiError) return e;
  const name = AI_PROVIDER_LABELS[provider];
  const status = typeof e === "object" && e && "status" in e && typeof (e as { status: unknown }).status === "number" ? (e as { status: number }).status : null;
  if (status === 401 || status === 403) return new AiError(`${name} の認証に失敗しました。API キーなどの設定を確認してください`);
  if (status === 404) return new AiError(`${name} にそのモデルが見つかりません。モデル名を確認してください`);
  if (status === 429) return new AiError(`${name} が混み合っているか、利用の上限に達しています。少し待ってからお試しください`);
  if (status === 400) return new AiError(`${name} がリクエストを受け付けませんでした（モデルが画像や答えの形の指定に対応していない可能性があります）`);
  if (status !== null) return new AiError(`${name} でエラーが起きました（${status}）`);
  if (e instanceof Anthropic.APIConnectionError || e instanceof OpenAI.APIConnectionError || (e instanceof TypeError && /fetch/i.test(e.message))) {
    return new AiError(`${name} に接続できませんでした。URL や通信の状態を確認してください`);
  }
  console.error("[ai] unexpected error", provider, e);
  return new AiError(`${name} への問い合わせに失敗しました`);
}

/** 接続を試す(設定画面): 短い問い合わせを 1 回送って、答えが返るか確かめる */
export async function testAiFeature(feature: AiFeatureId, s: AiSettings): Promise<{ ok: true; ms: number } | { ok: false; error: string }> {
  const started = Date.now();
  try {
    await generateJson({
      feature,
      settings: s,
      system: "You are a connectivity check. Reply with the requested JSON only.",
      prompt: 'Return {"ok": true}.',
      schema: z.object({ ok: z.boolean() }),
      schemaName: "connectivity_check",
      maxTokens: 1024,
    });
    return { ok: true, ms: Date.now() - started };
  } catch (e) {
    return { ok: false, error: e instanceof AiError ? e.message : "接続を確かめられませんでした" };
  }
}

/** モデルの一覧(一覧を出せる接続先だけ)。取れなければ空 */
export async function listAiModels(provider: AiProviderId, s: AiSettings): Promise<string[]> {
  const c = s.credentials;
  try {
    if (provider === "anthropic") {
      const out: string[] = [];
      for await (const m of new Anthropic({ apiKey: c.anthropic.apiKey ?? process.env.ANTHROPIC_API_KEY }).models.list()) out.push(m.id);
      return out;
    }
    if (provider === "openai" || provider === "openai_compatible") {
      if (provider === "openai_compatible" && baseUrlProblem(c.openai_compatible.baseUrl)) return [];
      const client =
        provider === "openai"
          ? new OpenAI({ apiKey: c.openai.apiKey ?? "" })
          : new OpenAI({ baseURL: c.openai_compatible.baseUrl, apiKey: c.openai_compatible.apiKey ?? "not-needed" });
      const out: string[] = [];
      for await (const m of client.models.list()) out.push(m.id);
      return out.sort();
    }
    if (provider === "gemini") {
      const out: string[] = [];
      const pager = await new GoogleGenAI({ apiKey: c.gemini.apiKey ?? "" }).models.list();
      for await (const m of pager) if (m.name) out.push(m.name.replace(/^models\//, ""));
      return out;
    }
  } catch (e) {
    console.error("[ai] list models failed", provider, e);
  }
  return [];
}
