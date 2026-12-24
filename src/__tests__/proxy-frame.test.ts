import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// proxy が、管理画面(/admin 以下)の応答にだけ frame-ancestors を付けること。公開ページ(LP)・入口以外のパスには付けない(読みにも行かない)
const h = vi.hoisted(() => ({ conn: null as null | { enabled: boolean; url: string; gen: string | null; embed: boolean }, reads: 0 }));
vi.mock("@/lib/mycrm/store", () => ({
  getConn: async () => {
    h.reads++;
    return h.conn;
  },
}));

import { invalidateEmbedState } from "@/lib/mycrm/embed";
import { proxy } from "@/proxy";
import { createEmbedSessionToken, createSessionToken, EMBED_COOKIE, SESSION_COOKIE } from "@/lib/session";

const MYCRM = "http://crm.shop.localhost:3100";
const OWN = "http://site.shop.localhost:3101";
const req = (path: string, cookie?: string, extra: Record<string, string> = {}, method = "GET") =>
  new NextRequest(`${OWN}${path}`, { method, headers: { ...(cookie ? { cookie } : {}), ...extra } });
const passed = (res: Response) => res.headers.get("x-middleware-next") === "1";

beforeEach(() => {
  process.env.SESSION_SECRET = "test-secret-0123456789";
  process.env.ADMIN_PASSWORD = "staff-pass";
  process.env.GOD_PASSWORD = "god-pass";
  delete process.env.LP_HOST;
  h.conn = null;
  h.reads = 0;
  invalidateEmbedState();
});

describe("proxy: 管理画面の frame-ancestors", () => {
  it("オフ・未接続: ログイン画面も、ログイン済みの管理画面も 'self' だけ", async () => {
    const cookie = `${SESSION_COOKIE}=${await createSessionToken("staff")}`;
    expect((await proxy(req("/admin/login"))).headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    expect((await proxy(req("/admin/pages", cookie))).headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    h.conn = { enabled: true, url: MYCRM, gen: "g", embed: false };
    invalidateEmbedState();
    expect((await proxy(req("/admin", cookie))).headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
  });

  it("オンで接続中: 'self' と、つないだ MyCRM の origin だけ。連携がオフなら 'self' だけ", async () => {
    const cookie = `${SESSION_COOKIE}=${await createSessionToken("staff")}`;
    h.conn = { enabled: true, url: MYCRM, gen: "g", embed: true };
    expect((await proxy(req("/admin/login"))).headers.get("content-security-policy")).toBe(`frame-ancestors 'self' ${MYCRM}`);
    expect((await proxy(req("/admin/lp", cookie))).headers.get("content-security-policy")).toBe(`frame-ancestors 'self' ${MYCRM}`);
    h.conn = { enabled: false, url: MYCRM, gen: "g", embed: true };
    invalidateEmbedState();
    expect((await proxy(req("/admin/lp", cookie))).headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
  });

  it("X-Frame-Options は付けない", async () => {
    h.conn = { enabled: true, url: MYCRM, gen: "g", embed: true };
    expect((await proxy(req("/admin/login"))).headers.get("x-frame-options")).toBeNull();
  });

  it("公開ページ(LP)・写真・予約 API には付けない。設定も読みに行かない", async () => {
    h.conn = { enabled: true, url: MYCRM, gen: "g", embed: true };
    for (const path of ["/", "/about", "/site-assets/x.png", "/api/book/slots", "/api/favicon"]) {
      const res = await proxy(req(path));
      expect(res.headers.get("content-security-policy"), path).toBeNull();
    }
    expect(h.reads).toBe(0);
  });

  it("ログインしていない人が /admin を開くと、ログイン画面へ転送(転送の応答には付けない)", async () => {
    const res = await proxy(req("/admin/pages"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/admin/login");
  });

  it("入口 /api/auth/mycrm/embed はログイン前でも通る(中で確かめる)。ほかの /api/auth は今までどおり", async () => {
    expect((await proxy(req("/api/auth/mycrm/embed"))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(req("/api/auth/mycrm/other"))).status).toBe(401);
  });

  it("設定の読み直しは短い(5 秒)ので、切り替えは数秒で効く。DB が読めないときは 'self' だけ", async () => {
    h.conn = { enabled: true, url: MYCRM, gen: "g", embed: true };
    expect((await proxy(req("/admin/login"))).headers.get("content-security-policy")).toContain(MYCRM);
    h.conn = null;
    expect((await proxy(req("/admin/login"))).headers.get("content-security-policy")).toContain(MYCRM); // 覚えている間
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 60_000);
    expect((await proxy(req("/admin/login"))).headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    vi.useRealTimers();
  });
});

describe("proxy: 枠の中の Cookie への、書き込みの Origin の確認(CSRF)", () => {
  const embedCookie = async () => `${EMBED_COOKIE}=${await createEmbedSessionToken(3600)}`;
  const WRITES = ["POST", "PUT", "PATCH", "DELETE"];

  it("MyCRM など別の origin からの書き込みは断る(Server Action の POST も、API の書き込みも)", async () => {
    const cookie = await embedCookie();
    for (const method of WRITES) {
      for (const path of ["/admin/settings", "/admin/lp/3", "/api/export/sales", "/admin/lp/setup"]) {
        for (const origin of [MYCRM, "https://evil.example.net", "null", OWN.replace("http:", "https:"), `${OWN}:1`]) {
          const res = await proxy(req(path, cookie, { origin }, method));
          expect(res.status, `${method} ${path} ${origin}`).toBe(403);
        }
      }
    }
  });
  it("Origin が無い書き込みも断る(Next の Server Action の確認は、Origin が無いものを通すため、ここで補う)", async () => {
    const res = await proxy(req("/admin/settings", await embedCookie(), {}, "POST"));
    expect(res.status).toBe(403);
  });
  it("自分の origin(Host から組み立てたもの・x-forwarded-host / proto)からの書き込みは通す", async () => {
    const cookie = await embedCookie();
    for (const method of WRITES) expect(passed(await proxy(req("/admin/settings", cookie, { origin: OWN }, method))), method).toBe(true);
    // リバースプロキシの後ろ(https で受けて、中は http)
    const fwd = { "x-forwarded-host": "cms.example.test", "x-forwarded-proto": "https" };
    expect(passed(await proxy(req("/admin/settings", cookie, { ...fwd, origin: "https://cms.example.test" }, "POST")))).toBe(true);
    expect((await proxy(req("/admin/settings", cookie, { ...fwd, origin: OWN }, "POST"))).status).toBe(403);
    expect((await proxy(req("/admin/settings", cookie, { ...fwd, origin: "http://cms.example.test" }, "POST"))).status).toBe(403);
  });
  it("読み取り(GET・HEAD)は対象外。入口とログイン不要の口も対象外(入口の Origin は MyCRM のもの)", async () => {
    const cookie = await embedCookie();
    expect(passed(await proxy(req("/admin/settings", cookie, { origin: MYCRM })))).toBe(true);
    expect(passed(await proxy(req("/admin/settings", cookie, {}, "HEAD")))).toBe(true);
    for (const path of ["/api/auth/mycrm/embed", "/api/cron/daily", "/api/sms/webhook/abc", "/api/auth/line/liff", "/api/book/slots"]) {
      expect(passed(await proxy(req(path, cookie, { origin: MYCRM }, "POST"))), path).toBe(true);
    }
  });
  it("枠の中の Cookie が無い書き込みには、この確認はしない(いつもどおり: Server Action 自身の確認に任せる)", async () => {
    const cookie = `${SESSION_COOKIE}=${await createSessionToken("staff")}`;
    expect(passed(await proxy(req("/admin/settings", cookie, { origin: MYCRM }, "POST")))).toBe(true);
  });
});

describe("proxy: 枠の中で、ログインの印が無い・使えないとき", () => {
  const FRAME = { "sec-fetch-dest": "iframe" };
  const expectPage = async (res: Response) => {
    expect(res.status).toBe(401);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain("このブラウザーでは中に表示できません");
    expect(html).toContain("新しいタブで開いてください");
    expect(html).toContain("MyCRM のこの画面を開き直してください");
    expect(html).toContain('href="/admin"');
    expect(html).toMatch(/target="_blank" rel="noopener"/);
    expect(html).not.toMatch(/<input|<form/); // パスワードの入力は出さない
  };

  it("印が無い: /admin 以下・ログイン画面とも、転送せず「新しいタブで開いてください」のページ(frame-ancestors 付き)", async () => {
    h.conn = { enabled: true, url: MYCRM, gen: "g", embed: true };
    for (const path of ["/admin", "/admin/lp", "/admin/settings/instagram", "/admin/login"]) {
      const res = await proxy(req(path, undefined, FRAME));
      await expectPage(res);
      expect(res.headers.get("content-security-policy"), path).toBe(`frame-ancestors 'self' ${MYCRM}`);
    }
  });
  it("期限切れ・壊れた・別の用途の印も同じ(入れ替えも通らない)", async () => {
    const expired = `${EMBED_COOKIE}=${await createEmbedSessionToken(-10)}`;
    const normal = `${EMBED_COOKIE}=${await createSessionToken("staff")}`; // rota_session の値を枠の中の Cookie に入れても通らない
    const swapped = `${SESSION_COOKIE}=${await createEmbedSessionToken(3600)}`; // 逆も
    for (const cookie of [expired, normal, swapped, `${EMBED_COOKIE}=garbage`]) await expectPage(await proxy(req("/admin/lp", cookie, FRAME)));
  });
  it("有効な印(枠の中の Cookie・rota_session)があれば、そのまま開く", async () => {
    for (const cookie of [`${EMBED_COOKIE}=${await createEmbedSessionToken(3600)}`, `${SESSION_COOKIE}=${await createSessionToken("god")}`]) {
      expect(passed(await proxy(req("/admin/lp", cookie, FRAME)))).toBe(true);
      expect(passed(await proxy(req("/admin/login", cookie, FRAME)))).toBe(true);
    }
  });
  it("Sec-Fetch-Dest が iframe でないとき(無い・document・empty)は、今までどおりログイン画面へ転送", async () => {
    for (const extra of [{}, { "sec-fetch-dest": "document" }, { "sec-fetch-dest": "empty" }] as Record<string, string>[]) {
      const res = await proxy(req("/admin/lp", undefined, extra));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toContain("/admin/login");
    }
    expect(passed(await proxy(req("/admin/login")))).toBe(true);
  });
  it("管理画面の外(API・公開ページ)は対象外", async () => {
    expect((await proxy(req("/api/export/sales", undefined, FRAME))).status).toBe(401); // 今までどおり JSON の 401
    expect((await proxy(req("/api/export/sales", undefined, FRAME))).headers.get("content-type")).toContain("json");
    expect(passed(await proxy(req("/api/book/slots", undefined, FRAME)))).toBe(true);
  });
  it("Godmode(rota_session)と枠の中の Cookie の両方があっても、Godmode の通常のタブは変わらない", async () => {
    const both = `${SESSION_COOKIE}=${await createSessionToken("god")}; ${EMBED_COOKIE}=${await createEmbedSessionToken(3600)}`;
    expect(passed(await proxy(req("/admin/settings", both, { origin: OWN }, "POST")))).toBe(true);
  });
});

describe("proxy: ログインなしで通す口コミの読み取り口", () => {
  it("GET・HEAD の /site-data/reviews だけを通す", async () => {
    for (const method of ["GET", "HEAD"]) expect(passed(await proxy(req("/site-data/reviews", undefined, {}, method))), method).toBe(true);
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const res = await proxy(req("/site-data/reviews", undefined, {}, method));
      expect(passed(res), method).toBe(false);
      expect([res.status, res.headers.get("allow")], method).toEqual([405, "GET, HEAD"]);
    }
  });

  it("独自ドメイン(LP_HOST)でも同じ: GET・HEAD は届き、ほかは rewrite せず 405", async () => {
    process.env.LP_HOST = "lp.shop.localhost";
    const send = (path: string, method: string) => proxy(req(path, undefined, { host: "lp.shop.localhost" }, method));
    for (const method of ["GET", "HEAD"]) expect((await send("/site-data/reviews", method)).headers.get("x-middleware-rewrite"), method).toBe(`${OWN}/site-data/reviews`);
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const res = await send("/site-data/reviews", method);
      expect([res.status, res.headers.get("allow"), res.headers.get("x-middleware-rewrite"), passed(res)], method).toEqual([405, "GET, HEAD", null, false]);
    }
    expect((await send("/site-data", "GET")).headers.get("x-middleware-rewrite")).toBe(`${OWN}/site/site-data`);
  });

  it("ほかの /site-data は、公開 LP(またはその 404)として出す", async () => {
    for (const [path, to] of [["/site-data", "/site/site-data"], ["/site-data/other", "/site/not-found/404"]]) {
      const res = await proxy(req(path));
      expect(res.headers.get("x-middleware-rewrite"), path).toBe(`${OWN}${to}`);
    }
  });
});
