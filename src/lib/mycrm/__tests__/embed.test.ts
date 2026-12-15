// 「MyCRM の中に表示する」の部品のテスト(通信・DB は偽物。MyCRM の本物には通信しない)
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { verifyEmbedToken } from "../client";
import { acquireEmbedSlot, EMBED_MAX_INFLIGHT, EMBED_MAX_PER_MINUTE, frameAncestorsValue, isEmbedTokenShape, refusalHtml, releaseEmbedSlot, resetEmbedLimiter } from "../embed";
import { buildStatusPayload, serializeStatusPayload } from "../status";

const ORIGIN = "https://crm.example.com";
const KEY = "mycrm_TESTKEY0123456789abcdef";
const TOKEN = "T".repeat(43);
const publicDns = async () => ["93.184.216.34"];
const run = (f: unknown, extra: Parameters<typeof verifyEmbedToken>[2] = {}) => verifyEmbedToken({ url: ORIGIN, key: KEY }, TOKEN, { fetch: f as typeof fetch, resolve: publicDns, allowLocal: false, ...extra });
const reply = (body: string, init: ResponseInit = {}) => new Response(body, { status: 200, headers: { "content-type": "application/json" }, ...init });

describe("frame-ancestors", () => {
  it("オンで接続中 → 自分と MyCRM の origin だけ。それ以外 → 自分だけ", () => {
    expect(frameAncestorsValue({ on: true, origin: "https://crm.example.com" })).toBe("frame-ancestors 'self' https://crm.example.com");
    expect(frameAncestorsValue({ on: false, origin: null })).toBe("frame-ancestors 'self'");
    expect(frameAncestorsValue({ on: true, origin: null })).toBe("frame-ancestors 'self'");
    expect(frameAncestorsValue({ on: true, origin: "https://crm.example.com:8443" })).toBe("frame-ancestors 'self' https://crm.example.com:8443");
    expect(frameAncestorsValue({ on: true, origin: "http://localhost:4010" })).toBe("frame-ancestors 'self' http://localhost:4010");
  });
  it("保存されている宛先が「ちょうど 1 つの origin」でなければ、そのままは入れず、自分だけ('self')にする", () => {
    for (const origin of [
      "https://a.example.com https://b.example.com",
      "https://a.example.com,https://b.example.com",
      "https://a.example.com;script-src *",
      "https://*.example.com",
      "https://*",
      "*",
      "https://a.example.com/path",
      "https://a.example.com?x=1",
      "https://u:p@a.example.com",
      "https://a.example.com\r\nX-Evil: 1",
      "https://a.example.com'",
      "https://a.example.com\"",
      "https://a.example.com:443",
      "",
    ]) {
      const v = frameAncestorsValue({ on: true, origin });
      expect(v, JSON.stringify(origin)).toBe("frame-ancestors 'self'");
    }
  });
});

describe("印の形", () => {
  it("43 文字の base64url だけ通す", () => {
    expect(isEmbedTokenShape(TOKEN)).toBe(true);
    expect(isEmbedTokenShape("a-_Z09".padEnd(43, "x"))).toBe(true);
    for (const bad of ["", "x".repeat(42), "x".repeat(44), `${"x".repeat(42)}=`, `${"x".repeat(42)} `, `${"x".repeat(42)}/`, `${"x".repeat(42)}\n`, null, undefined, 1, ["x".repeat(43)]]) expect(isEmbedTokenShape(bad)).toBe(false);
  });
});

describe("問い合わせの量の制限", () => {
  it("同時に 3 つまで。終わったら空く", () => {
    resetEmbedLimiter();
    for (let i = 0; i < EMBED_MAX_INFLIGHT; i++) expect(acquireEmbedSlot(1000)).toBe(true);
    expect(acquireEmbedSlot(1000)).toBe(false);
    releaseEmbedSlot();
    expect(acquireEmbedSlot(1000)).toBe(true);
  });
  it("1 分に 30 回まで。1 分たてば空く", () => {
    resetEmbedLimiter();
    for (let i = 0; i < EMBED_MAX_PER_MINUTE; i++) {
      expect(acquireEmbedSlot(5000 + i)).toBe(true);
      releaseEmbedSlot();
    }
    expect(acquireEmbedSlot(5000 + 30)).toBe(false);
    expect(acquireEmbedSlot(5000 + 61_000)).toBe(true);
  });
});

describe("verifyEmbedToken", () => {
  it("POST・宛先は origin + /api/integration/v1/embed-token・キーは Authorization だけ・本文は {token}・転送を追わない", async () => {
    const f = vi.fn(async () => reply('{"ok":true}'));
    expect(await run(f)).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${ORIGIN}/api/integration/v1/embed-token`);
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    expect(init.cache).toBe("no-store");
    expect(JSON.parse(String(init.body))).toEqual({ token: TOKEN });
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(url).not.toContain(TOKEN);
  });
  it("200 でも、本文が {\"ok\":true} そのものでなければ通さない", async () => {
    for (const body of ['{"ok":false}', "{}", "[]", "null", "true", '{"ok":"true"}', '{"ok":1}', "not json", "", "x".repeat(300)])
      expect(await run(async () => reply(body)), body).toMatchObject({ ok: false });
    expect(await run(async () => new Response('{"ok":true}', { status: 200, headers: { "content-type": "text/html" } }))).toMatchObject({ ok: false, kind: "invalid" });
  });
  it("403・400・500・401・404・405・転送・届かない・時間切れは、どれも通さない(種類だけ)", async () => {
    expect(await run(async () => reply('{"ok":false}', { status: 403 }))).toEqual({ ok: false, kind: "refused" });
    expect(await run(async () => reply("{}", { status: 400 }))).toEqual({ ok: false, kind: "refused" });
    expect(await run(async () => reply("{}", { status: 500 }))).toEqual({ ok: false, kind: "refused" });
    expect(await run(async () => reply("{}", { status: 401 }))).toEqual({ ok: false, kind: "unauthorized" });
    expect(await run(async () => reply("{}", { status: 404 }))).toEqual({ ok: false, kind: "unsupported" });
    expect(await run(async () => reply("{}", { status: 405 }))).toEqual({ ok: false, kind: "unsupported" });
    for (const status of [301, 302, 307, 308]) expect(await run(async () => new Response(null, { status, headers: { location: "https://evil.example.net/" } }))).toEqual({ ok: false, kind: "redirect" });
    expect(await run(async () => { throw new TypeError("fetch failed"); })).toEqual({ ok: false, kind: "unreachable" });
    const slow = (_u: string, init: RequestInit) => new Promise<Response>((_, rej) => init.signal?.addEventListener("abort", () => rej(new Error("aborted"))));
    expect(await run(slow, { timeoutMs: 30 })).toEqual({ ok: false, kind: "unreachable" });
  });
  it("内側のアドレスを指す名前・使えない URL には、通信しない", async () => {
    const f = vi.fn(async () => reply('{"ok":true}'));
    expect(await run(f, { resolve: async () => ["10.0.0.5"] })).toEqual({ ok: false, kind: "url" });
    expect(await verifyEmbedToken({ url: "http://crm.example.com", key: KEY }, TOKEN, { fetch: f as unknown as typeof fetch, resolve: publicDns, allowLocal: false })).toEqual({ ok: false, kind: "url" });
    expect(f).not.toHaveBeenCalled();
  });
  it("失敗の結果に、印・キーが入らない", async () => {
    const r = JSON.stringify(await run(async () => reply('{"ok":false}', { status: 403 })));
    expect(r).not.toContain(TOKEN);
    expect(r).not.toContain(KEY);
  });
});

describe("状態の通知の embed", () => {
  const base = { pages: [], lpHosts: [], adminOrigin: "https://cms.example.com", siteEnabled: true };
  it("既定は false。true を渡したときだけ true", () => {
    expect(buildStatusPayload(base).embed).toBe(false);
    expect(buildStatusPayload({ ...base, embed: false }).embed).toBe(false);
    expect(buildStatusPayload({ ...base, embed: true }).embed).toBe(true);
    expect(JSON.parse(serializeStatusPayload(buildStatusPayload({ ...base, embed: true }))).embed).toBe(true);
  });
});

describe("入れなかった場合の画面", () => {
  it("理由・印・キーを含まない短いページ", () => {
    const h = refusalHtml();
    expect(h).toContain("開けませんでした");
    expect(h).toContain("MyCRM の画面を開き直してください");
    expect(h.length).toBeLessThan(2000);
  });
});
