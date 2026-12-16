// MyCRM の画面の中から開く入口(POST /api/auth/mycrm/embed)と、frame-ancestors の元になる状態のテスト。
// 本物の保存(一時ファイルの SQLite にマイグレーションを流したもの)を通す。差し替えるのは、通信(fetch。MyCRM の本物には通信しない)だけ
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/mycrm-embed-${process.pid}-${Date.now()}.db`;
  process.env.SESSION_SECRET = "test-session-secret-0123456789abcdef";
  process.env.GOD_PASSWORD = "test-god-password";
  process.env.ADMIN_PASSWORD = "test-admin-password";
});
vi.mock("server-only", () => ({}));

const KEY = "mycrm_SECRETKEY0123456789abcdef";
const URL1 = "http://localhost:4010";
const TOKEN = "Q".repeat(43);
const ENTRY = "http://localhost:3000/api/auth/mycrm/embed";

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const logs: string[] = [];
const json = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "application/json" } });

let route: typeof import("../route");
let store: typeof import("@/lib/mycrm/store");
let embed: typeof import("@/lib/mycrm/embed");
let session: typeof import("@/lib/session");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lib/mycrm/store");
  embed = await import("@/lib/mycrm/embed");
  session = await import("@/lib/session");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../../drizzle") });
  route = await import("../route");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => json('{"ok":true}'));
  vi.stubGlobal("fetch", fetchMock);
  logs.length = 0;
  for (const k of ["log", "warn", "error", "info", "debug"] as const) vi.spyOn(console, k).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));
  await db.delete(schema.settings);
  await db.delete(schema.auditLogs);
  embed.resetEmbedLimiter();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function connect(opts: { enabled?: boolean; embedOn?: boolean; key?: string | null } = {}) {
  await store.saveSettings({ enabled: opts.enabled ?? true, url: URL1, key: opts.key === null ? undefined : (opts.key ?? KEY) });
  if (opts.embedOn ?? true) await store.setEmbedFlag(true);
  embed.invalidateEmbedState();
}
type Over = { origin?: string | null; type?: string | null; body?: string; cookie?: string; method?: string };
function req(o: Over = {}) {
  const headers: Record<string, string> = {};
  if (o.origin !== null) headers.origin = o.origin ?? URL1;
  if (o.type !== null) headers["content-type"] = o.type ?? "application/x-www-form-urlencoded";
  if (o.cookie) headers.cookie = o.cookie;
  const method = o.method ?? "POST";
  return new NextRequest(ENTRY, { method, headers, ...(method === "POST" || method === "PUT" ? { body: o.body ?? `token=${TOKEN}` } : {}) });
}
const audits = () => db.select().from(schema.auditLogs);
const noToken = async (res: Response) => {
  const text = await res.clone().text();
  expect(text).not.toContain(TOKEN);
  expect(text).not.toContain(KEY);
  expect(res.headers.get("location") ?? "").not.toContain(TOKEN);
  expect(JSON.stringify([...res.headers])).not.toContain(TOKEN);
  expect(JSON.stringify(await audits())).not.toContain(TOKEN);
  expect(JSON.stringify(await audits())).not.toContain(KEY);
  expect(logs.join("\n")).not.toContain(TOKEN);
  expect(logs.join("\n")).not.toContain(KEY);
};
// MyCRM への問い合わせ(embed-token)だけを数える
const outbound = () => fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/api/integration/v1/embed-token"));

describe("入口が無いのと同じになる(404)", () => {
  it("スイッチがオフ", async () => {
    await connect({ embedOn: false });
    const res = await route.POST(req());
    expect(res.status).toBe(404);
    expect(outbound()).toHaveLength(0);
    expect(res.headers.get("set-cookie")).toBeNull();
  });
  it("未接続(設定が無い)・連携オフ・キー無し", async () => {
    expect((await route.POST(req())).status).toBe(404);
    await connect({ enabled: false });
    expect((await route.POST(req())).status).toBe(404);
    await db.delete(schema.settings);
    await store.saveSettings({ enabled: true, url: URL1 });
    await store.setEmbedFlag(true);
    expect((await route.POST(req())).status).toBe(404);
    expect(outbound()).toHaveLength(0);
  });
  it("POST 以外: オフなら 404、オンなら 405", async () => {
    expect((await route.GET()).status).toBe(404);
    await connect();
    const res = await route.GET();
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });
});

describe("MyCRM に問い合わせず、開けませんでした", () => {
  it("Origin が違う・無い", async () => {
    await connect();
    for (const origin of ["https://evil.example.net", "http://localhost:4011", "null", `${URL1}/`, null]) {
      const res = await route.POST(req({ origin }));
      expect(res.status, String(origin)).toBe(403);
      expect(await res.text()).toContain("開けませんでした");
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    expect(outbound()).toHaveLength(0);
    expect(await audits()).toHaveLength(0); // ログイン前に叩ける口なので、ここまでの断りは履歴に書かない(埋められない)
  });
  it("印の形が違う(短い・長い・文字・空・無い・二重・形式違い・大きすぎる)", async () => {
    await connect();
    const bodies = ["token=", "token=abc", `token=${"Q".repeat(44)}`, `token=${"Q".repeat(42)}!`, `token=${"Q".repeat(42)}%0A`, "x=1", `token=${TOKEN}&token=${"R".repeat(43)}`, `token=${"Q".repeat(2000)}`, `${"a".repeat(1500)}=1`];
    for (const body of bodies) {
      const res = await route.POST(req({ body }));
      expect(res.status, body.slice(0, 20)).toBe(403);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    for (const type of ["application/json", "text/plain", null]) expect((await route.POST(req({ type, body: JSON.stringify({ token: TOKEN }) }))).status).toBe(403);
    expect(outbound()).toHaveLength(0);
    expect(await audits()).toHaveLength(0);
  });
  it("すでに有効なセッション(rota_session・枠の中の Cookie): 印は使わず、ログインは変えず行き先へ(Godmode のまま)", async () => {
    await connect();
    const cookies = [
      `${session.SESSION_COOKIE}=${await session.createSessionToken("god")}`,
      `${session.SESSION_COOKIE}=${await session.createSessionToken("staff")}`,
      `${session.EMBED_COOKIE}=${await session.createEmbedSessionToken(embed.EMBED_SESSION_TTL_SEC)}`,
    ];
    for (const cookie of cookies) {
      const res = await route.POST(req({ cookie }));
      expect(res.status).toBe(303);
      expect(res.headers.get("location")).toBe("/admin");
      expect(res.headers.get("set-cookie")).toBeNull(); // Cookie を変えない
      const to = await route.POST(req({ cookie, body: `token=${TOKEN}&to=lp&theme=dark` }));
      expect(to.headers.get("location")).toBe("/admin/lp?embed_theme=dark"); // すでにログイン中でも、行き先へ
    }
    expect(outbound()).toHaveLength(0);
  });
  it("量の制限を超えたら、問い合わせない", async () => {
    await connect();
    for (let i = 0; i < embed.EMBED_MAX_INFLIGHT; i++) expect(embed.acquireEmbedSlot()).toBe(true);
    const res = await route.POST(req());
    expect(res.status).toBe(429);
    expect(outbound()).toHaveLength(0);
  });
});

describe("MyCRM の返事が通らない・通らなかった", () => {
  const cases: [string, () => Promise<Response>][] = [
    ["403", async () => json('{"ok":false}', 403)],
    ["404", async () => json("{}", 404)],
    ["401", async () => json("{}", 401)],
    ["500", async () => json("{}", 500)],
    ["転送", async () => new Response(null, { status: 302, headers: { location: "https://evil.example.net/" } })],
    ["形が違う", async () => json('{"ok":"true"}')],
    ["HTML", async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } })],
    ["届かない", async () => { throw new TypeError("fetch failed"); }],
  ];
  for (const [name, impl] of cases)
    it(`${name} → Cookie を出さず、開けませんでした(監査ログに種類だけ)`, async () => {
      await connect();
      fetchMock.mockImplementation(impl);
      const res = await route.POST(req());
      expect(res.status).toBe(403);
      expect(res.headers.get("set-cookie")).toBeNull();
      expect(await res.clone().text()).toContain("開けませんでした");
      expect(outbound()).toHaveLength(1);
      const a = await audits();
      expect(a.map((r) => r.action)).toEqual(["login.mycrm_embed_failed"]);
      await noToken(res);
    });
  it("時間切れ(返事が来ない)でも終わる", async () => {
    await connect();
    fetchMock.mockImplementation((_u, init) => new Promise<Response>((_, rej) => init.signal?.addEventListener("abort", () => rej(new Error("aborted")))));
    const t0 = Date.now();
    const res = await route.POST(req());
    expect(res.status).toBe(403);
    expect(Date.now() - t0).toBeLessThan(8000);
  }, 10_000);
  it("問い合わせの枠は、終わったら戻る(失敗が続いても詰まらない)", async () => {
    await connect();
    fetchMock.mockImplementation(async () => json("{}", 403));
    for (let i = 0; i < 5; i++) await route.POST(req());
    fetchMock.mockImplementation(async () => json('{"ok":true}'));
    expect((await route.POST(req())).status).toBe(303);
  });
});

describe("成功", () => {
  it("枠の中専用の Cookie(rota_embed_session)だけを出して /admin へ。属性・期限・監査ログ・印がどこにも出ない", async () => {
    await connect();
    const before = Date.now();
    const res = await route.POST(req());
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-security-policy")).toBe(`frame-ancestors 'self' ${URL1}`);
    // MyCRM への問い合わせ: POST・キーは Authorization・本文は印
    expect(outbound()).toHaveLength(1);
    const [url, init] = outbound()[0];
    expect(url).toBe(`${URL1}/api/integration/v1/embed-token`);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(String(init.body))).toEqual({ token: TOKEN });
    // Cookie: 1 つだけ。rota_session は出さない
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    const setCookie = cookies[0];
    expect(setCookie).not.toContain(`${session.SESSION_COOKIE}=`);
    const m = new RegExp(`^${session.EMBED_COOKIE}=([^;]+)`).exec(setCookie);
    expect(m).toBeTruthy();
    for (const attr of [/; Secure/i, /; HttpOnly/i, /; SameSite=none/i, /; Partitioned/i, /; Path=\//i]) expect(setCookie).toMatch(attr);
    expect(setCookie).not.toMatch(/Domain=/i);
    expect(Number(/Max-Age=(\d+)/i.exec(setCookie)?.[1])).toBe(embed.EMBED_SESSION_TTL_SEC);
    // 役割は staff 固定。期限は短い
    const token = decodeURIComponent(m![1]);
    expect(await session.readSession((n) => (n === session.EMBED_COOKIE ? token : undefined))).toEqual({ role: "staff", via: "embed" });
    const exp = Number(token.split(".")[0]) * 1000;
    expect(exp).toBeGreaterThan(before + embed.EMBED_SESSION_TTL_SEC * 1000 - 5000);
    expect(exp).toBeLessThan(Date.now() + embed.EMBED_SESSION_TTL_SEC * 1000 + 5000);
    // 監査ログ: 成功・MyCRM から・通常
    const a = await audits();
    expect(a.map((r) => r.action)).toEqual(["login.mycrm_embed"]);
    expect(a[0].actor).toBe("staff");
    expect(JSON.stringify(a[0].details)).toContain("MyCRM");
    await noToken(res);
  });
  it("Secure は NODE_ENV に関係なく付く(Partitioned は Secure が要る)", async () => {
    await connect();
    expect((await route.POST(req())).headers.get("set-cookie") ?? "").toMatch(/Secure/i);
  });
  it("枠の中の Cookie では Godmode にならない・rota_session とは署名が別(入れ替えても通らない)", async () => {
    await connect();
    const res = await route.POST(req());
    const token = decodeURIComponent(new RegExp(`^${session.EMBED_COOKIE}=([^;]+)`).exec(res.headers.get("set-cookie") ?? "")![1]);
    expect(await session.getSessionRole(token)).toBeNull(); // rota_session としては通らない
    const normal = await session.createSessionToken("staff");
    expect(await session.readSession((n) => (n === session.EMBED_COOKIE ? normal : undefined))).toBeNull(); // 枠の中の Cookie としても通らない
    expect(await session.readSession((n) => (n === session.SESSION_COOKIE ? token : undefined))).toBeNull();
  });
});

describe("行き先(to)と見た目(theme)", () => {
  const go = async (body: string) => {
    const res = await route.POST(req({ body }));
    expect(res.status).toBe(303);
    expect(res.headers.getSetCookie()).toHaveLength(1);
    return res.headers.get("location");
  };
  it("表にある 6 つの名前は、決まった画面へ", async () => {
    await connect();
    const want = { lp: "/admin/lp", marketing: "/admin/marketing", instagram: "/admin/settings/instagram", google: "/admin/settings/google", search: "/admin/settings/search", settings: "/admin/settings" };
    for (const [to, path] of Object.entries(want)) expect(await go(`token=${TOKEN}&to=${to}`)).toBe(path);
  });
  it("無い・知らない名前・2 つ以上・URL・パスは /admin(自由な行き先は受け取らない)", async () => {
    await connect();
    for (const extra of ["", "&to=", "&to=nope", "&to=lp&to=settings", "&to=/admin/lp", "&to=https://evil.example.net/", "&to=//evil.example.net", "&to=__proto__", "&to=constructor", "&to=LP"]) {
      expect(await go(`token=${TOKEN}${extra}`), extra).toBe("/admin");
    }
  });
  it("theme は light / dark だけ。それ以外・2 つ以上は付けない", async () => {
    await connect();
    expect(await go(`token=${TOKEN}&to=lp&theme=dark`)).toBe("/admin/lp?embed_theme=dark");
    expect(await go(`token=${TOKEN}&theme=light`)).toBe("/admin?embed_theme=light");
    for (const extra of ["&theme=", "&theme=blue", "&theme=DARK", "&theme=dark&theme=light", "&theme=dark%26x=1", "&theme=%3Cscript%3E"]) {
      expect(await go(`token=${TOKEN}&to=lp${extra}`), extra).toBe("/admin/lp");
    }
  });
  it("C: to・theme が無い古い MyCRM のフォームでも、入れて /admin へ", async () => {
    await connect();
    const res = await route.POST(req({ body: `token=${TOKEN}` }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin");
    expect(res.headers.get("set-cookie") ?? "").toContain(`${session.EMBED_COOKIE}=`);
    expect(outbound()).toHaveLength(1);
  });
  it("to・theme の値は、Location 以外のどこにも出ない・印の確かめに混ぜない", async () => {
    await connect();
    const res = await route.POST(req({ body: `token=${TOKEN}&to=lp&theme=dark` }));
    expect(JSON.parse(String(outbound()[0][1].body))).toEqual({ token: TOKEN });
    expect(await res.text()).toBe("");
  });
});

describe("frame-ancestors の元になる状態", () => {
  it("オン・接続中 → その origin。オフ・未接続・連携オフ → 自分だけ。変えたら(覚えを捨てれば)すぐ変わる", async () => {
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe("frame-ancestors 'self'");
    await connect();
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe(`frame-ancestors 'self' ${URL1}`);
    await store.setEmbedFlag(false);
    embed.invalidateEmbedState();
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe("frame-ancestors 'self'");
    await store.setEmbedFlag(true);
    await store.saveSettings({ enabled: false, url: URL1 }); // 保存してもスイッチは引き継がれる
    embed.invalidateEmbedState();
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe("frame-ancestors 'self'"); // 連携オフの間は閉じる
    await store.saveSettings({ enabled: true, url: URL1 });
    embed.invalidateEmbedState();
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe(`frame-ancestors 'self' ${URL1}`);
    await store.deleteAll();
    embed.invalidateEmbedState();
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe("frame-ancestors 'self'");
  });
  it("覚えは短い(5 秒より長く続かない)・DB が読めないときは閉じる側", async () => {
    await connect();
    const t0 = 1_000_000;
    expect((await embed.getEmbedState(t0)).on).toBe(true);
    await store.setEmbedFlag(false);
    expect((await embed.getEmbedState(t0 + 4_000)).on).toBe(true); // まだ覚えている
    expect((await embed.getEmbedState(t0 + embed.EMBED_STATE_TTL_MS + 1)).on).toBe(false);
    expect(embed.EMBED_STATE_TTL_MS).toBeLessThanOrEqual(60_000);
  });
  it("embed の保存は、世代(gen)を変えない・URL とキーの保存は embed を変えない", async () => {
    await connect();
    const before = await store.getConn();
    await store.setEmbedFlag(false);
    expect((await store.getConn())?.gen).toBe(before?.gen);
    await store.setEmbedFlag(true);
    await store.saveSettings({ enabled: true, url: URL1, key: "mycrm_NEWKEY0123456789abcdefgh" });
    expect((await store.getConn())?.embed).toBe(true);
    expect(await store.setEmbedFlag(true)).toBe(true);
    await store.deleteAll();
    expect(await store.setEmbedFlag(true)).toBe(false); // 接続の行が無ければ何も作らない
  });
});
