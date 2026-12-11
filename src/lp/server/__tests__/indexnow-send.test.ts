// IndexNow を送る処理(src/lp/server/indexnow-send.ts)。本物の通信はしない: 作り物の fetch を渡して確かめる
import { describe, expect, it, vi } from "vitest";
import { INDEX_NOW_ENDPOINT, INDEX_NOW_TIMEOUT_MS } from "@/lp/core/seo-files";
import { sendIndexNow } from "../indexnow-send";

vi.mock("server-only", () => ({}));

describe("IndexNow を送る(本物の通信はしない。作り物の応答だけ)", () => {
  const body = { host: "e.com", key: "0123456789abcdef0123456789abcdef", keyLocation: "https://e.com/0123456789abcdef0123456789abcdef.txt", urlList: ["https://e.com/"] };
  it("送り先は決め打ち。POST で JSON を 1 回だけ送り、リダイレクトは辿らない・時間に上限がある", async () => {
    const calls: { url: string; init: { method: string; body: string; redirect: string; signal: AbortSignal; headers: Record<string, string> } }[] = [];
    const r = await sendIndexNow(body, async (url, init) => {
      calls.push({ url, init });
      return { status: 200 };
    });
    expect(r).toEqual({ sent: true, status: 200 });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(INDEX_NOW_ENDPOINT);
    expect(calls[0].url).toBe("https://api.indexnow.org/indexnow");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(calls[0].init.body)).toEqual(body);
    expect(calls[0].init.redirect).toBe("error");
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
    expect(INDEX_NOW_TIMEOUT_MS).toBeLessThanOrEqual(5000);
  });
  it("通信が失敗しても例外を投げない。やり直さない", async () => {
    let n = 0;
    const r = await sendIndexNow(body, async () => {
      n++;
      throw new Error("network down");
    });
    expect(r).toEqual({ sent: false, status: null });
    expect(n).toBe(1);
  });
  it("相手がエラーを返しても例外にしない(状態だけ返す)", async () => {
    expect(await sendIndexNow(body, async () => ({ status: 403 }))).toEqual({ sent: true, status: 403 });
  });
});
