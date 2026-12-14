// 1-1: 確かめた公開のアドレスにだけ繋ぐ(接続のときに名前を引き直さない)/ 1-2: 5 秒の締め切りは名前を引く所から。名前を引く所が終わらなければ、通信は始めない
// 本物の DNS・ネットワークは使わない(名前を引く所と https の通信を、差し替える)
import { EventEmitter } from "node:events";
import type { RequestOptions } from "node:https";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { fetchSiteData, pinnedHttpsFetch } from "../client";

const HOST = "crm.example.com";
const ORIGIN = `https://${HOST}`;
const KEY = "mycrm_TESTKEY0123456789abcdef";
const PUBLIC_IP = "93.184.216.34";
const INNER_IP = "10.0.0.5";
const good = {
  version: 1,
  menus: [{ id: 1, name: "カット", category: "cut", price: 4000, durationMin: 60, description: null }],
  staff: [],
  promotions: [],
  booking: { enabled: true, url: `${ORIGIN}/book` },
};

type LookupFn = (host: string, opts: { all?: boolean }, cb: (...a: unknown[]) => void) => void;

/** https.request の代わり。接続は「lookup が返したアドレスへ」だけ起きる(本物の node と同じ)。接続先と受け取った設定を記録する */
function fakeNet(opts: { dnsAtConnect?: () => string; status?: number; body?: string; headers?: Record<string, string> } = {}) {
  const connectedTo: string[] = [];
  const calls: RequestOptions[] = [];
  const request = ((o: RequestOptions, cb: (res: unknown) => void) => {
    calls.push(o);
    const req = new EventEmitter() as EventEmitter & { end: () => void };
    req.end = () => {
      const lookup = o.lookup as unknown as LookupFn | undefined;
      const connect = (address: string) => {
        connectedTo.push(address);
        const res = Readable.from([Buffer.from(opts.body ?? JSON.stringify(good))]) as Readable & { statusCode: number; headers: Record<string, string> };
        res.statusCode = opts.status ?? 200;
        res.headers = opts.headers ?? { "content-type": "application/json" };
        cb(res);
      };
      // 本物の node: lookup があればそれで名前を引き、無ければ(別の)DNS で引き直す
      if (lookup) lookup(String(o.host), {}, (_e: unknown, address: unknown) => connect(String(address)));
      else connect(opts.dnsAtConnect?.() ?? INNER_IP);
    };
    return req;
  }) as unknown as typeof import("node:https").request;
  return { request, connectedTo, calls };
}

describe("1-1: 確かめた公開のアドレスに固定して繋ぐ", () => {
  it("確かめるときは公開・繋ぐときに引き直すと内側になる DNS でも、内側には 1 回も繋がない(引くのは 1 回・繋ぐ先は確かめたアドレスだけ)", async () => {
    let n = 0;
    const resolve = vi.fn(async () => [n++ === 0 ? PUBLIC_IP : INNER_IP]); // 2 回目に引くと内側
    const net = fakeNet({ dnsAtConnect: () => INNER_IP });
    const r = await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve, allowLocal: false, httpsRequest: net.request });
    expect(r.ok).toBe(true);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(net.connectedTo).toEqual([PUBLIC_IP]);
    expect(net.connectedTo.includes(INNER_IP)).toBe(false);
  });

  it("lookup は、確かめたアドレスだけを返す(all の有無どちらでも)。ホスト名・TLS の名前(servername)・Host は元のホスト名のまま。証明書の確認は切らない", async () => {
    const net = fakeNet();
    await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: async () => [PUBLIC_IP], allowLocal: false, httpsRequest: net.request });
    const o = net.calls[0];
    expect(o.host).toBe(HOST);
    expect(o.servername).toBe(HOST);
    expect(o.port).toBe(443);
    expect(o.path).toBe("/api/integration/v1/site-data");
    expect(o.method).toBe("GET");
    expect(o.rejectUnauthorized).toBeUndefined(); // 初期設定(確認する)のまま
    expect(o.agent).toBe(false);
    const h = o.headers as Record<string, string>;
    expect(h.authorization).toBe(`Bearer ${KEY}`);
    expect(Object.keys(h).filter((k) => k.toLowerCase() === "host")).toHaveLength(0); // Host は node が元のホスト名から付ける
    expect(JSON.stringify({ ...o, headers: undefined, lookup: undefined })).not.toContain(KEY); // キーは Authorization 以外のどこにも無い
    const lookup = o.lookup as unknown as LookupFn;
    const single = vi.fn();
    lookup(HOST, {}, single);
    expect(single).toHaveBeenCalledWith(null, PUBLIC_IP, 4);
    const all = vi.fn();
    lookup(HOST, { all: true }, all);
    expect(all).toHaveBeenCalledWith(null, [{ address: PUBLIC_IP, family: 4 }]);
  });

  it("IPv6 の公開アドレスも、そのアドレスに固定する(family 6)", async () => {
    const net = fakeNet();
    const v6 = "2606:2800:220:1:248:1893:25c8:1946";
    const r = await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: async () => [v6], allowLocal: false, httpsRequest: net.request });
    expect(r.ok).toBe(true);
    expect(net.connectedTo).toEqual([v6]);
  });

  it("内側のアドレスが 1 つでも混じる・何も引けない・IP でない答えのときは、1 回も通信しない", async () => {
    for (const addrs of [[PUBLIC_IP, INNER_IP], [], ["not-an-ip"]]) {
      const net = fakeNet();
      const r = await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: async () => addrs, allowLocal: false, httpsRequest: net.request });
      expect(r).toMatchObject({ ok: false, kind: "url" });
      expect(net.calls).toHaveLength(0);
    }
  });

  it("リダイレクトは追わず失敗・JSON でないものは失敗・1MB を超える本文は失敗(固定した通信でも同じ)", async () => {
    const run = (o: Parameters<typeof fakeNet>[0]) => {
      const net = fakeNet(o);
      return fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: async () => [PUBLIC_IP], allowLocal: false, httpsRequest: net.request, maxBytes: 200 }).then((r) => ({ r, net }));
    };
    const redirect = await run({ status: 302, headers: { location: "http://10.0.0.5/x" } });
    expect(redirect.r).toMatchObject({ ok: false, kind: "redirect", status: 302 });
    expect(redirect.net.connectedTo).toEqual([PUBLIC_IP]); // 追いかけての 2 回目の通信は無い
    expect((await run({ headers: { "content-type": "text/html" } })).r).toMatchObject({ ok: false, kind: "invalid" });
    expect((await run({ body: JSON.stringify({ ...good, pad: "x".repeat(500) }) })).r).toMatchObject({ ok: false, kind: "invalid" });
    expect((await run({ status: 401 })).r).toMatchObject({ ok: false, kind: "unauthorized" });
  });

  it("接続エラー(証明書が合わない・繋がらない)は unreachable。キーは出ない", async () => {
    const request = (() => {
      const req = new EventEmitter() as EventEmitter & { end: () => void };
      req.end = () => req.emit("error", Object.assign(new Error(`certificate mismatch ${KEY}`), { code: "ERR_TLS_CERT_ALTNAME_INVALID" }));
      return req;
    }) as unknown as typeof import("node:https").request;
    const r = await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: async () => [PUBLIC_IP], allowLocal: false, httpsRequest: request });
    expect(r).toEqual({ ok: false, kind: "unreachable" });
    expect(JSON.stringify(r).includes(KEY)).toBe(false);
  });

  it("pinnedHttpsFetch: 204 は本文なしの Response・本文は Response から読める", async () => {
    const f = pinnedHttpsFetch(fakeNet({ status: 204, body: "" }).request);
    const res = await f(`${ORIGIN}/x`, { method: "GET" }, { address: PUBLIC_IP, family: 4, hostname: HOST });
    expect(res.status).toBe(204);
    expect(res.body).toBeNull();
    const ok = await pinnedHttpsFetch(fakeNet({ body: "hello" }).request)(`${ORIGIN}/x`, {}, { address: PUBLIC_IP, family: 4, hostname: HOST });
    expect(await ok.text()).toBe("hello");
    await expect(pinnedHttpsFetch(fakeNet().request)(`${ORIGIN}/x`, {})).rejects.toBeTruthy(); // 固定するアドレスが無いときは、通信しない
  });
});

describe("1-2: 5 秒の締め切りは、名前を引く所から(終わらなければ、通信は始めない)", () => {
  it("名前を引く所が終わらない: 届かなかった(unreachable)・通信 0 回", async () => {
    const net = fakeNet();
    const fetchSpy = vi.fn();
    const t0 = Date.now();
    const r = await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: () => new Promise<string[]>(() => {}), allowLocal: false, timeoutMs: 40, httpsRequest: net.request, fetch: fetchSpy });
    expect(r).toEqual({ ok: false, kind: "unreachable" });
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(net.calls).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("締め切りのあとで名前が引けても、通信は始めない", async () => {
    const net = fakeNet();
    let late!: (a: string[]) => void;
    const r = await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: () => new Promise<string[]>((res) => (late = res)), allowLocal: false, timeoutMs: 30, httpsRequest: net.request });
    expect(r).toEqual({ ok: false, kind: "unreachable" });
    late([PUBLIC_IP]);
    await new Promise((r2) => setTimeout(r2, 30));
    expect(net.calls).toHaveLength(0);
  });

  it("名前を引くのに時間を使った分、あとの通信に残る時間は短くなる(締め切りは 1 つ)", async () => {
    let signal: AbortSignal | undefined;
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      signal = init.signal as AbortSignal;
      return new Response(JSON.stringify(good), { status: 200, headers: { "content-type": "application/json" } });
    });
    const r = await fetchSiteData(
      { url: ORIGIN, key: KEY },
      { resolve: async () => (await new Promise((x) => setTimeout(x, 60)), [PUBLIC_IP]), allowLocal: false, timeoutMs: 50, fetch: f },
    );
    expect(r).toEqual({ ok: false, kind: "unreachable" }); // 引くだけで 60ms > 50ms
    expect(f).not.toHaveBeenCalled();
    expect(signal).toBeUndefined();
  });

  it("本文を読む途中で締め切りを過ぎても、届かなかった(unreachable)で終わる", async () => {
    const body = new ReadableStream<Uint8Array>({ start: (c) => void c.enqueue(new TextEncoder().encode('{"version":')) }); // 続きが来ない
    const f = async () => new Response(body, { status: 200, headers: { "content-type": "application/json" } });
    const t0 = Date.now();
    const r = await fetchSiteData({ url: ORIGIN, key: KEY }, { resolve: async () => [PUBLIC_IP], allowLocal: false, timeoutMs: 50, fetch: f });
    expect(r).toEqual({ ok: false, kind: "unreachable" });
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it("本番でない確認用(allowLocal)は、名前を引かず・固定もせず、これまでどおり", async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit, pin?: unknown) => {
      expect(pin).toBeUndefined();
      return new Response(JSON.stringify(good), { status: 200, headers: { "content-type": "application/json" } });
    });
    const resolve = vi.fn(async () => [INNER_IP]);
    const r = await fetchSiteData({ url: "http://localhost:4010", key: KEY }, { allowLocal: true, fetch: f, resolve });
    expect(r.ok).toBe(true);
    expect(resolve).not.toHaveBeenCalled();
  });
});

