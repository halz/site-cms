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
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";

const MYCRM = "http://crm.shop.localhost:3100";
const req = (path: string, cookie?: string) => new NextRequest(`http://site.shop.localhost:3101${path}`, { headers: cookie ? { cookie } : {} });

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
