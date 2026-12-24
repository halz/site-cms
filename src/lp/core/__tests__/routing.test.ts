import { describe, expect, it } from "vitest";
import { isLpHost, LP_ASSET_PATH, lpIconUrl, lpPublicUrl, lpRewritePath, normalizeHost, parseLpHosts, seoRewritePath, slugInPath } from "../routing";

const HOSTS = parseLpHosts("Rota-Hair.jp, www.rota-hair.jp");

describe("LP の独自ドメイン", () => {
  it("LP_HOST はカンマ区切り。大文字・空白・ポートを揃える", () => {
    expect(HOSTS).toEqual(["rota-hair.jp", "www.rota-hair.jp"]);
    expect(parseLpHosts(undefined)).toEqual([]);
    expect(parseLpHosts(" , ")).toEqual([]);
    expect(normalizeHost("Rota-Hair.jp:443")).toBe("rota-hair.jp");
    expect(isLpHost("WWW.rota-hair.jp", HOSTS)).toBe(true);
    expect(isLpHost("app.rota-hair.jp", HOSTS)).toBe(false);
    expect(isLpHost(null, HOSTS)).toBe(false);
    expect(isLpHost("", [])).toBe(false);
  });

  it("独自ドメインのトップは「ホーム」の LP、/<URL 名> はその LP", () => {
    expect(lpRewritePath("rota-hair.jp", "/", HOSTS)).toBe("/site");
    expect(lpRewritePath("rota-hair.jp", "/spring-campaign", HOSTS)).toBe("/site/spring-campaign");
    expect(lpRewritePath("www.rota-hair.jp:443", "/spring/", HOSTS)).toBe("/site/spring");
  });

  it("独自ドメインでは管理画面・予約ページ・API を出さない(LP の 404)", () => {
    for (const p of ["/admin/login", "/admin/reservations/12", "/book/form", "/api/export/customers", "/admin/settings/permissions", "/Spring", "/a_b", "/admin/lp-preview/1", "/admin/lp-editor/1"]) {
      const to = lpRewritePath("rota-hair.jp", p, HOSTS);
      // 1 階層の英小文字のパス(/login など)は LP の URL 名として探し、無ければ 404。それ以外は必ず 404
      expect(to === "/site/not-found/404" || to === `/site${p}`).toBe(true);
      expect(to).not.toBe(p);
    }
    expect(lpRewritePath("rota-hair.jp", "/admin/reservations/12", HOSTS)).toBe("/site/not-found/404");
    expect(lpRewritePath("rota-hair.jp", "/site", HOSTS)).toBe("/site/site"); // 「site」は URL 名に使えないので 404 になる
  });

  it("独自ドメインでも LP の写真はそのまま出す", () => {
    expect(lpRewritePath("rota-hair.jp", "/site-assets/0123abcd", HOSTS)).toBe("/site-assets/0123abcd");
    expect(lpRewritePath("rota-hair.jp", "/site-data/reviews", HOSTS)).toBe("/site-data/reviews"); // 公開ページが読む口
    expect(lpRewritePath("rota-hair.jp", "/site-data", HOSTS)).toBe("/site/site-data"); // ふつうの LP の URL 名
    expect(lpRewritePath("rota-hair.jp", "/site-data/other", HOSTS)).toBe("/site/not-found/404");
    expect(lpRewritePath("rota-hair.jp", "/site-assets", HOSTS)).toBe("/site/site-assets"); // 「site-assets」は URL 名に使えないので 404
  });

  it("独自ドメイン以外(管理画面のドメイン)は、これまでどおり", () => {
    expect(lpRewritePath("rota-hairsalon.vercel.app", "/", HOSTS)).toBeNull();
    expect(lpRewritePath("rota-hairsalon.vercel.app", "/spring", HOSTS)).toBeNull();
    expect(lpRewritePath("rota-hair.jp", "/", [])).toBeNull(); // LP_HOST が未設定
  });

  it("1 階層の URL 名の形のパスだけを URL 名として取り出す", () => {
    expect(slugInPath("/spring")).toBe("spring");
    expect(slugInPath("/spring-sale/")).toBe("spring-sale");
    for (const p of ["/", "/Spring", "/a_b", "/a/b", "/-a", "/robots.txt"]) expect(slugInPath(p)).toBeNull();
  });

  it("公開ページの URL", () => {
    const admin = { lpHosts: [], origin: "https://app.example.com/" };
    // 独自ドメインが無ければ、管理画面のドメインのトップと /<URL 名>
    expect(lpPublicUrl({ slug: "spring", isHome: false }, admin)).toBe("https://app.example.com/spring");
    expect(lpPublicUrl({ slug: "top", isHome: true }, admin)).toBe("https://app.example.com/");
    const custom = { lpHosts: HOSTS, origin: "https://app.example.com" };
    expect(lpPublicUrl({ slug: "spring", isHome: false }, custom)).toBe("https://rota-hair.jp/spring");
    expect(lpPublicUrl({ slug: "top", isHome: true }, custom)).toBe("https://rota-hair.jp/");
  });
});

describe("検索・AI 向けのファイルのパス", () => {
  const KEY = "0123456789abcdef0123456789abcdef";
  it("サイトの根の sitemap.xml・robots.txt・llms.txt・<キー>.txt を、内部のルートへ振り向ける", () => {
    expect(seoRewritePath("/sitemap.xml")).toBe("/site-seo/sitemap");
    expect(seoRewritePath("/robots.txt")).toBe("/site-seo/robots");
    expect(seoRewritePath("/llms.txt")).toBe("/site-seo/llms");
    expect(seoRewritePath(`/${KEY}.txt`)).toBe(`/site-seo/key/${KEY}`);
  });
  it("それ以外は振り向けない(階層が深い・大文字・キーの形でないもの)", () => {
    for (const p of ["/", "/sitemap", "/robots.txt/", "/a/robots.txt", "/Sitemap.xml", "/abc.txt", `/${KEY.toUpperCase()}.txt`, `/${KEY}0.txt`, "/site-seo/robots", "/admin/robots.txt"]) expect(seoRewritePath(p)).toBeNull();
  });
  it("独自ドメインでも、同じファイルを出す", () => {
    expect(lpRewritePath("rota-hair.jp", "/robots.txt", HOSTS)).toBe("/site-seo/robots");
    expect(lpRewritePath("rota-hair.jp", "/sitemap.xml", HOSTS)).toBe("/site-seo/sitemap");
    expect(lpRewritePath("rota-hair.jp", `/${KEY}.txt`, HOSTS)).toBe(`/site-seo/key/${KEY}`);
    expect(lpRewritePath("rota-hairsalon.vercel.app", "/robots.txt", HOSTS)).toBeNull();
  });
});

describe("サイトのアイコンの URL", () => {
  it("設定していなければ既定の /icon.svg。設定していれば /site-assets/ の下の公開用の URL(版が入る。/api/ ではない)", () => {
    expect(lpIconUrl(null)).toBe("/icon.svg");
    const u = lpIconUrl("2026-12-10T00:00:01.000Z");
    expect(u).toBe("/site-assets/icon/2026-12-10T00%3A00%3A01.000Z");
    expect(u.startsWith(`${LP_ASSET_PATH}/`)).toBe(true);
    expect(u).not.toContain("/api/");
    // 独自ドメインでも、そのまま通る(写真と同じ扱い)
    expect(lpRewritePath("shop.example.com", u, ["shop.example.com"])).toBe(u);
  });
});
