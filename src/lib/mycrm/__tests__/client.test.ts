import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { FAIL_MESSAGES, fetchSiteData, MAX_BODY_BYTES, putSiteStatus } from "../client";

const ORIGIN = "https://crm.example.com";
const KEY = "mycrm_TESTKEY0123456789abcdef";
const good = {
  version: 1,
  menus: [{ id: 1, name: "カット", category: "cut", price: 4000, durationMin: 60, description: null }],
  staff: [],
  promotions: [],
  booking: { enabled: true, url: `${ORIGIN}/book` },
};
const json = (body: unknown, init: ResponseInit = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
const publicDns = async () => ["93.184.216.34"];
const run = (f: typeof fetch, extra: Parameters<typeof fetchSiteData>[1] = {}) => fetchSiteData({ url: ORIGIN, key: KEY }, { fetch: f, resolve: publicDns, allowLocal: false, ...extra });

describe("fetchSiteData: 通信のきまり", () => {
  it("宛先は origin + /api/integration/v1/site-data。キーは Authorization だけ。リダイレクトは追わない・キャッシュしない・打ち切りの合図つき", async () => {
    const f = vi.fn(async () => json(good));
    const r = await run(f as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${ORIGIN}/api/integration/v1/site-data`);
    expect(init.method).toBe("GET");
    expect(init.redirect).toBe("manual");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(url).not.toContain(KEY);
  });

  it("リダイレクト(301/302/307/308)は追わず、失敗にする", async () => {
    for (const status of [301, 302, 307, 308]) {
      const f = vi.fn(async () => new Response(null, { status, headers: { location: "https://evil.example.net/" } }));
      const r = await run(f as unknown as typeof fetch);
      expect(r, String(status)).toMatchObject({ ok: false, kind: "redirect" });
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it("401 / 404 / その他の HTTP エラー / 届かない を、決まった種類で返す", async () => {
    expect(await run((async () => new Response("{}", { status: 401 })) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "unauthorized", status: 401 });
    expect(await run((async () => new Response("{}", { status: 404 })) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "not_found", status: 404 });
    expect(await run((async () => new Response("{}", { status: 500 })) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "http_error", status: 500 });
    expect(await run((async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "unreachable" });
  });

  it("5 秒(の指定)で打ち切る: 返事が来ないときは unreachable", async () => {
    const f = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_res, rej) => init.signal?.addEventListener("abort", () => rej(new DOMException("timeout", "TimeoutError")))));
    const r = await run(f as unknown as typeof fetch, { timeoutMs: 30 });
    expect(r).toMatchObject({ ok: false, kind: "unreachable" });
  });

  it("1MB を超える本文は失敗(content-length が大きいとき・流れてくる量が超えたとき)", async () => {
    const big = "x".repeat(MAX_BODY_BYTES + 10);
    const byHeader = await run((async () => json("{}", { headers: { "content-type": "application/json", "content-length": String(big.length) } })) as unknown as typeof fetch);
    expect(byHeader).toMatchObject({ ok: false, kind: "invalid" });
    const stream = new ReadableStream({
      start(c) {
        const chunk = new TextEncoder().encode("x".repeat(64 * 1024));
        for (let i = 0; i < 20; i++) c.enqueue(chunk);
        c.close();
      },
    });
    const byBody = await run((async () => new Response(stream, { status: 200, headers: { "content-type": "application/json" } })) as unknown as typeof fetch);
    expect(byBody).toMatchObject({ ok: false, kind: "invalid" });
  });

  it("JSON でない(content-type・本文)・形や version が違うものは失敗", async () => {
    expect(await run((async () => new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } })) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "invalid" });
    expect(await run((async () => json("not json")) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "invalid" });
    expect(await run((async () => json({ ...good, version: 2 })) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "invalid" });
    expect(await run((async () => json({ version: 1 })) as unknown as typeof fetch)).toMatchObject({ ok: false, kind: "invalid" });
  });

  it("失敗の文面は、決まった文(キー・URL・応答の中身を含まない)", async () => {
    const r = await run((async () => json(`{"secret":"${KEY}"`)) as unknown as typeof fetch);
    expect(JSON.stringify(r)).not.toContain(KEY);
    expect(FAIL_MESSAGES.unauthorized).toBe("キーが違うか、MyCRM 側で取り消されています。MyCRM の「連携の設定」でキーを確かめてください(URL の間違いでも同じ表示になります)");
    expect(FAIL_MESSAGES.not_found).toBe("MyCRM 側の連携がオフか、キーがまだ発行されていません(URL の間違いでも同じ表示になります)");
    expect(FAIL_MESSAGES.unreachable).toBe("MyCRM に届きませんでした。URL を確かめて、MyCRM が動いているかも確かめてください");
    expect(FAIL_MESSAGES.http_error).toBe(FAIL_MESSAGES.unreachable);
    expect(FAIL_MESSAGES.invalid).toBe("MyCRM から受け取った内容を読めませんでした");
  });
});

describe("fetchSiteData: 宛先の制限", () => {
  it("URL の決まりに合わなければ、通信しない(http・経路つき・内側の IP)", async () => {
    for (const url of ["http://crm.example.com", "https://crm.example.com/x", "https://localhost", "https://10.0.0.1"]) {
      const f = vi.fn();
      const r = await fetchSiteData({ url, key: KEY }, { fetch: f as unknown as typeof fetch, resolve: publicDns, allowLocal: false });
      expect(r, url).toMatchObject({ ok: false, kind: "url" });
      expect(f, url).not.toHaveBeenCalled();
    }
  });

  it("名前を引いた先が内側のアドレスなら、通信しない(本番)", async () => {
    const f = vi.fn();
    const r = await run(f as unknown as typeof fetch, { resolve: async () => ["10.0.0.5"] });
    expect(r).toMatchObject({ ok: false, kind: "url" });
    expect(f).not.toHaveBeenCalled();
  });

  it("手元の確認用(allowLocal)では、http://localhost に通信できる", async () => {
    const f = vi.fn(async () => json(good));
    const r = await fetchSiteData({ url: "http://localhost:4010", key: KEY }, { fetch: f as unknown as typeof fetch, allowLocal: true });
    expect(r.ok).toBe(true);
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("http://localhost:4010/api/integration/v1/site-data");
  });
});

describe("putSiteStatus: 状態の通知(PUT)", () => {
  const payloadObj = { version: 1, adminUrl: null, siteEnabled: true, siteUrl: null, pagesTotal: 0, pages: [] };
  const payload = JSON.stringify(payloadObj); // putSiteStatus は、組み立て済みの文字列をそのまま送る
  const put = (f: typeof fetch, extra: Parameters<typeof putSiteStatus>[2] = {}) => putSiteStatus({ url: ORIGIN, key: KEY }, payload, { fetch: f, resolve: publicDns, allowLocal: false, ...extra });
  const status = (n: number) => (async () => new Response('{"secret":"x"}', { status: n })) as unknown as typeof fetch;

  it("宛先は origin + /api/integration/v1/site-status。PUT・JSON・キーは Authorization だけ。リダイレクトは追わない・キャッシュしない・打ち切りの合図つき", async () => {
    const f = vi.fn(async () => json({ ok: true }));
    expect(await put(f as unknown as typeof fetch)).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${ORIGIN}/api/integration/v1/site-status`);
    expect(init.method).toBe("PUT");
    expect(init.redirect).toBe("manual");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe(`Bearer ${KEY}`);
    expect(h["Content-Type"]).toBe("application/json");
    expect(String(init.body)).toBe(payload);
    expect(JSON.parse(String(init.body))).toEqual(payloadObj);
    expect(url).not.toContain(KEY);
    expect(String(init.body)).not.toContain(KEY);
  });

  it("返事の本文は読まない(閉じるだけ)", async () => {
    const cancel = vi.fn(async () => {});
    const text = vi.fn();
    const res = { status: 200, headers: new Headers(), body: { cancel }, text, json: text, arrayBuffer: text } as unknown as Response;
    expect(await put((async () => res) as unknown as typeof fetch)).toEqual({ ok: true });
    expect(cancel).toHaveBeenCalled();
    expect(text).not.toHaveBeenCalled();
  });

  it("200 以外は、決まった種類: 404・405 = unsupported / 401 = unauthorized / 3xx = redirect / 500 = http_error / 届かない = unreachable", async () => {
    expect(await put(status(404))).toEqual({ ok: false, kind: "unsupported", status: 404 });
    expect(await put(status(405))).toEqual({ ok: false, kind: "unsupported", status: 405 });
    expect(await put(status(401))).toEqual({ ok: false, kind: "unauthorized", status: 401 });
    for (const s of [301, 302, 307, 308]) expect(await put(status(s)), String(s)).toEqual({ ok: false, kind: "redirect", status: s });
    expect(await put(status(500))).toEqual({ ok: false, kind: "http_error", status: 500 });
    expect(await put(status(413))).toEqual({ ok: false, kind: "http_error", status: 413 });
    expect(await put((async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch)).toEqual({ ok: false, kind: "unreachable" });
  });

  it("返事が来なければ打ち切って unreachable", async () => {
    const f = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_res, rej) => init.signal?.addEventListener("abort", () => rej(new DOMException("timeout", "TimeoutError")))));
    expect(await put(f as unknown as typeof fetch, { timeoutMs: 30 })).toEqual({ ok: false, kind: "unreachable" });
  });

  it("URL の決まりに合わなければ、通信しない(http・内側の IP)。結果にキー・返事の中身は入らない", async () => {
    for (const url of ["http://crm.example.com", "https://10.0.0.1"]) {
      const f = vi.fn();
      const r = await putSiteStatus({ url, key: KEY }, payload, { fetch: f as unknown as typeof fetch, resolve: publicDns, allowLocal: false });
      expect(r, url).toMatchObject({ ok: false, kind: "url" });
      expect(f, url).not.toHaveBeenCalled();
    }
    expect(JSON.stringify(await put(status(500)))).not.toContain("secret");
  });

  it("手元の確認用(allowLocal)では、http://localhost に送れる", async () => {
    const f = vi.fn(async () => json({ ok: true }));
    expect(await putSiteStatus({ url: "http://localhost:4010", key: KEY }, payload, { fetch: f as unknown as typeof fetch, allowLocal: true })).toEqual({ ok: true });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("http://localhost:4010/api/integration/v1/site-status");
  });
});
