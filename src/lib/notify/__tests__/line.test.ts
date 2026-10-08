import { afterEach, describe, expect, it, vi } from "vitest";
import { lineErrorMessage, pushLine } from "../line";

afterEach(() => vi.unstubAllGlobals());

describe("pushLine", () => {
  it("宛先・本文・Retry-Key を付けて push API を呼ぶ", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await pushLine("tok", "U1", "  こんにちは  ", "key-1");
    expect(r).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.line.me/v2/bot/message/push");
    expect(init.headers).toMatchObject({ Authorization: "Bearer tok", "X-Line-Retry-Key": "key-1" });
    expect(JSON.parse(String(init.body))).toEqual({ to: "U1", messages: [{ type: "text", text: "こんにちは" }] });
  });

  it("失敗はオーナー向けの文言にする", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "Authentication failed" }, { status: 401 })));
    expect(await pushLine("bad", "U1", "x")).toEqual({ ok: false, error: "アクセストークンが無効です。設定を確認してください" });
  });

  it("通信エラー・空の本文", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("net"))));
    expect(await pushLine("t", "U1", "x")).toEqual({ ok: false, error: "LINE に接続できませんでした" });
    expect(await pushLine("t", "U1", "  ")).toEqual({ ok: false, error: "本文が空です" });
  });
});

describe("lineErrorMessage", () => {
  it("月の上限と一時的な混雑を分ける", () => {
    expect(lineErrorMessage(429, "You have reached your monthly limit.")).toBe("今月の送信数の上限に達しました");
    expect(lineErrorMessage(429, "Too Many Requests")).toContain("少し待って");
  });
  it("宛先の問題", () => {
    expect(lineErrorMessage(400, "The property, 'to', in the request body is invalid")).toContain("このお客様には送れません");
  });
});
