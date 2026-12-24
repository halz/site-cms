import { describe, expect, it } from "vitest";
import { LP_RESERVED_SLUGS } from "@/lp/public-edge";
import { adminHomeFor, LEGACY_ADMIN_ROOTS, siteRoute } from "../site-routes";

describe("管理画面のドメインの URL の振り分け", () => {
  it("トップは「ホーム」の LP、/<URL 名> はその LP", () => {
    expect(siteRoute("/")).toEqual({ kind: "lp", to: "/site" });
    expect(siteRoute("/spring")).toEqual({ kind: "lp", to: "/site/spring" });
    expect(siteRoute("/spring-sale/")).toEqual({ kind: "lp", to: "/site/spring-sale" });
  });

  it("管理画面・API・予約ページ・LP の写真は、そのまま", () => {
    for (const p of ["/admin", "/admin/", "/admin/reservations/12", "/admin/login", "/api/cron/daily", "/api/book/slots", "/book", "/book/form", "/site-assets/0123abcd", "/site-assets/ig/1", "/site-data/reviews"]) {
      expect(siteRoute(p)).toEqual({ kind: "app" });
    }
  });

  it("アプリに渡すのは /site-data/reviews だけ。1 階層の /site-data は LP の URL 名", () => {
    expect(siteRoute("/site-data")).toEqual({ kind: "lp", to: "/site/site-data" });
    for (const p of ["/site-data/other", "/site-data/reviews/x"]) expect(siteRoute(p)).toEqual({ kind: "lp", to: "/site/not-found/404" });
  });

  it("管理画面の以前の URL は /admin/… へ(下の階層もそのまま)", () => {
    expect(siteRoute("/login")).toEqual({ kind: "redirect", to: "/admin/login" });
    expect(siteRoute("/reservations")).toEqual({ kind: "redirect", to: "/admin/reservations" });
    expect(siteRoute("/customers/3/edit")).toEqual({ kind: "redirect", to: "/admin/customers/3/edit" });
    expect(siteRoute("/lp-editor/5")).toEqual({ kind: "redirect", to: "/admin/lp-editor/5" });
    expect(siteRoute("/settings/menus")).toEqual({ kind: "redirect", to: "/admin/settings/menus" });
  });

  it("公開 LP の以前の URL(/site/…)は、新しい URL へ", () => {
    expect(siteRoute("/site")).toEqual({ kind: "redirect", to: "/" });
    expect(siteRoute("/site/")).toEqual({ kind: "redirect", to: "/" });
    expect(siteRoute("/site/spring")).toEqual({ kind: "redirect", to: "/spring" });
  });

  it("URL 名の形でないパスは、公開 LP の 404", () => {
    for (const p of ["/Spring", "/a_b", "/spring/x", "/foo.txt", "/site-seo/robots"]) expect(siteRoute(p)).toEqual({ kind: "lp", to: "/site/not-found/404" });
  });

  it("sitemap.xml・robots.txt・llms.txt・IndexNow のキーは、検索・AI 向けのファイルを返す内部のルートへ", () => {
    expect(siteRoute("/sitemap.xml")).toEqual({ kind: "lp", to: "/site-seo/sitemap" });
    expect(siteRoute("/robots.txt")).toEqual({ kind: "lp", to: "/site-seo/robots" });
    expect(siteRoute("/llms.txt")).toEqual({ kind: "lp", to: "/site-seo/llms" });
    expect(siteRoute("/0123456789abcdef0123456789abcdef.txt")).toEqual({ kind: "lp", to: "/site-seo/key/0123456789abcdef0123456789abcdef" });
  });

  it("以前の管理画面の名前と、アプリが使う名前は、URL 名に使えない", () => {
    for (const r of [...LEGACY_ADMIN_ROOTS, "admin", "api", "book", "site", "site-assets"]) expect(LP_RESERVED_SLUGS).toContain(r);
  });
});

describe("管理画面のトップの行き先(権限の無いスタッフでリダイレクトを繰り返さない)", () => {
  it("LP を開ける人は LP 作成、開けない人は設定", () => {
    expect(adminHomeFor(true)).toBe("/admin/lp");
    expect(adminHomeFor(false)).toBe("/admin/settings");
  });
});
