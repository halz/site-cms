import { describe, expect, it } from "vitest";
import { baseUrlProblem, DEFAULT_AI_SETTINGS, isLocalUrl, isProviderReady, lpAiRemaining, maskSecret, modelProblem, normalizeAiSettings, serviceAccountProblem } from "../ai";

describe("AI の接続先の設定", () => {
  it("既定: 伝票は Anthropic の Sonnet(これまでどおり)、LP は Anthropic の Opus。LP の AI 編集はオフ", () => {
    expect(normalizeAiSettings(undefined)).toEqual(DEFAULT_AI_SETTINGS);
    expect(DEFAULT_AI_SETTINGS.features.ocr).toEqual({ provider: "anthropic", model: "claude-sonnet-5-5" });
    expect(DEFAULT_AI_SETTINGS.lpAi.enabled).toBe(false);
  });

  it("機能ごとに別の接続先・モデルを持てる。知らない接続先は既定に戻す", () => {
    const s = normalizeAiSettings({ features: { ocr: { provider: "gemini", model: "gemini-x" }, lp: { provider: "nope", model: "m" } } });
    expect(s.features.ocr).toEqual({ provider: "gemini", model: "gemini-x" });
    expect(s.features.lp).toEqual(DEFAULT_AI_SETTINGS.features.lp);
  });

  it("空の秘密の値は null。空白は削る", () => {
    const s = normalizeAiSettings({ credentials: { openai: { apiKey: "  " }, gemini: { apiKey: " key " } } });
    expect(s.credentials.openai.apiKey).toBeNull();
    expect(s.credentials.gemini.apiKey).toBe("key");
  });

  it("月の上限: 0 以上の整数か null(上限なし)。不正な値は既定", () => {
    expect(normalizeAiSettings({ lpAi: { enabled: true, monthlyLimit: null } }).lpAi).toEqual({ enabled: true, monthlyLimit: null });
    expect(normalizeAiSettings({ lpAi: { monthlyLimit: -1 } }).lpAi.monthlyLimit).toBe(300);
    expect(normalizeAiSettings({ lpAi: { monthlyLimit: 1.5 } }).lpAi.monthlyLimit).toBe(300);
    expect(lpAiRemaining({ ...DEFAULT_AI_SETTINGS, lpAi: { enabled: true, monthlyLimit: 10 } }, 12)).toBe(0);
    expect(lpAiRemaining({ ...DEFAULT_AI_SETTINGS, lpAi: { enabled: true, monthlyLimit: null } }, 12)).toBeNull();
  });
});

describe("接続の準備ができているか", () => {
  const s = (credentials: object) => normalizeAiSettings({ credentials });
  it("Anthropic は設定画面のキーか、環境変数 ANTHROPIC_API_KEY", () => {
    expect(isProviderReady(s({}), "anthropic")).toBe(false);
    expect(isProviderReady(s({}), "anthropic", { ANTHROPIC_API_KEY: "k" })).toBe(true);
    expect(isProviderReady(s({ anthropic: { apiKey: "k" } }), "anthropic")).toBe(true);
  });
  it("Bedrock はリージョン + (API キー か アクセスキー・シークレットの組)", () => {
    expect(isProviderReady(s({ bedrock: { region: "us-east-1", apiKey: "k" } }), "bedrock")).toBe(true);
    expect(isProviderReady(s({ bedrock: { region: "us-east-1", accessKeyId: "a" } }), "bedrock")).toBe(false);
    expect(isProviderReady(s({ bedrock: { region: "us-east-1", accessKeyId: "a", secretAccessKey: "b" } }), "bedrock")).toBe(true);
    expect(isProviderReady(s({ bedrock: { apiKey: "k" } }), "bedrock")).toBe(false);
  });
  it("Vertex・Foundry・OpenAI・Gemini・OpenAI 互換", () => {
    expect(isProviderReady(s({ vertex: { projectId: "p", serviceAccountJson: "{}" } }), "vertex")).toBe(true);
    expect(isProviderReady(s({ foundry: { resource: "r" } }), "foundry")).toBe(false);
    expect(isProviderReady(s({ openai: { apiKey: "k" } }), "openai")).toBe(true);
    expect(isProviderReady(s({ gemini: {} }), "gemini")).toBe(false);
    expect(isProviderReady(s({ openai_compatible: { baseUrl: "http://localhost:11434/v1" } }), "openai_compatible")).toBe(true);
    expect(isProviderReady(s({ openai_compatible: { baseUrl: "ftp://x" } }), "openai_compatible")).toBe(false);
  });
});

describe("入力のチェック", () => {
  it("モデル名", () => {
    expect(modelProblem("claude-sonnet-5-5")).toBeNull();
    expect(modelProblem("")).toMatch("入力");
    expect(modelProblem("a b")).toMatch("空白");
  });
  it("OpenAI 互換の URL: http(s) だけ。ID・パスワード入りとクラウドの内部情報の場所は断る", () => {
    expect(baseUrlProblem("http://localhost:11434/v1")).toBeNull();
    expect(baseUrlProblem("https://llm.example.com/v1")).toBeNull();
    expect(baseUrlProblem("llm.example.com")).toMatch("形式");
    expect(baseUrlProblem("file:///etc/passwd")).toMatch("http");
    expect(baseUrlProblem("https://user:pw@llm.example.com/v1")).toMatch("ID やパスワード");
    expect(baseUrlProblem("http://169.254.169.254/latest")).toMatch("接続できません");
    expect(baseUrlProblem("http://metadata.google.internal/")).toMatch("接続できません");
  });
  it("ローカルの URL を見分ける(外のサーバーからは届かない)", () => {
    expect(isLocalUrl("http://localhost:11434/v1")).toBe(true);
    expect(isLocalUrl("http://192.168.1.20:1234/v1")).toBe(true);
    expect(isLocalUrl("http://172.20.0.1/v1")).toBe(true);
    expect(isLocalUrl("https://llm.example.com/v1")).toBe(false);
  });
  it("伏せ字", () => {
    expect(maskSecret("sk-abcdefghijkl1234")).toBe("••••1234");
    expect(maskSecret("short")).toBe("••••");
    expect(maskSecret(null)).toBeNull();
  });
  it("サービスアカウントの鍵", () => {
    expect(serviceAccountProblem(JSON.stringify({ type: "service_account", client_email: "a@b", private_key: "k" }))).toBeNull();
    expect(serviceAccountProblem("{")).toMatch("JSON");
    expect(serviceAccountProblem("{}")).toMatch("サービスアカウント");
  });
});
