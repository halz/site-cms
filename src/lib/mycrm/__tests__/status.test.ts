import { describe, expect, it } from "vitest";
import type { LpPageBrief } from "@/lp/public";
import { buildStatusPayload, STATUS_MAX_PAGES, STATUS_MAX_TITLE, truncateTitle } from "../status";

const page = (over: Partial<LpPageBrief> = {}): LpPageBrief => ({ slug: "about", title: "会社案内", isHome: false, published: true, updatedAt: "2026-03-04T05:06:07.000Z", ...over });
const base = { lpHosts: [] as string[], adminOrigin: "https://cms.example.com", siteEnabled: true };

describe("buildStatusPayload: 送る内容", () => {
  it("公開中のページ・ホーム・非公開: URL は公開中のものだけ。siteUrl はホームの URL", () => {
    const p = buildStatusPayload({
      ...base,
      pages: [page({ slug: "home", title: "ホーム", isHome: true }), page(), page({ slug: "draft", title: "下書き", published: false })],
    });
    expect(p).toEqual({
      version: 1,
      adminUrl: "https://cms.example.com",
      siteEnabled: true,
      siteUrl: "https://cms.example.com/",
      pagesTotal: 3,
      pages: [
        { title: "ホーム", home: true, published: true, url: "https://cms.example.com/", updatedAt: "2026-03-04T05:06:07.000Z" },
        { title: "会社案内", home: false, published: true, url: "https://cms.example.com/about", updatedAt: "2026-03-04T05:06:07.000Z" },
        { title: "下書き", home: false, published: false, url: null, updatedAt: "2026-03-04T05:06:07.000Z" },
      ],
    });
  });

  it("独自ドメイン(LP_HOST)があれば、公開 URL はそのドメイン", () => {
    const p = buildStatusPayload({ ...base, lpHosts: ["www.example.org"], pages: [page({ slug: "home", isHome: true }), page()] });
    expect(p.siteUrl).toBe("https://www.example.org/");
    expect(p.pages[1].url).toBe("https://www.example.org/about");
  });

  it("ホームが非公開なら siteUrl は null(ほかのページが公開中でも)", () => {
    const p = buildStatusPayload({ ...base, pages: [page({ slug: "home", isHome: true, published: false }), page()] });
    expect(p.siteUrl).toBeNull();
    expect(p.pages[0].url).toBeNull();
    expect(p.pages[1].url).toBe("https://cms.example.com/about");
  });

  it("ホームが無いときも siteUrl は null", () => {
    expect(buildStatusPayload({ ...base, pages: [page()] }).siteUrl).toBeNull();
  });

  it("管理画面の住所が未保存・独自ドメインも無い: 住所と公開 URL は null(推測しない)。名前と公開の状態は送る", () => {
    const p = buildStatusPayload({ lpHosts: [], adminOrigin: null, siteEnabled: true, pages: [page({ slug: "home", isHome: true }), page({ published: false })] });
    expect(p.adminUrl).toBeNull();
    expect(p.siteUrl).toBeNull();
    expect(p.pages.map((x) => [x.title, x.published, x.url])).toEqual([["会社案内", true, null], ["会社案内", false, null]]);
  });

  it("管理画面の住所は origin だけ(パス・認証情報・http(s) 以外は通さない)", () => {
    expect(buildStatusPayload({ ...base, adminOrigin: "https://cms.example.com/admin/x?y=1", pages: [] }).adminUrl).toBe("https://cms.example.com");
    expect(buildStatusPayload({ ...base, adminOrigin: "https://user:pass@cms.example.com", pages: [] }).adminUrl).toBeNull();
    expect(buildStatusPayload({ ...base, adminOrigin: "javascript:alert(1)", pages: [] }).adminUrl).toBeNull();
    expect(buildStatusPayload({ ...base, adminOrigin: "", pages: [] }).adminUrl).toBeNull();
  });

  it("100 件を超えたら先頭の 100 件だけ。pagesTotal は全体の数(送れなかった分も数える)", () => {
    const pages = Array.from({ length: 130 }, (_, i) => page({ slug: `p${i}`, title: `ページ${i}` }));
    const p = buildStatusPayload({ ...base, pages });
    expect(p.pages).toHaveLength(STATUS_MAX_PAGES);
    expect(p.pagesTotal).toBe(130);
    expect(p.pages[0].title).toBe("ページ0");
  });

  it("長い名前は 200 文字(UTF-16)までに切る。絵文字を途中で割らない", () => {
    expect(truncateTitle("a".repeat(500))).toHaveLength(STATUS_MAX_TITLE);
    const emoji = "😀".repeat(150); // 1 つ 2 単位 → 100 個まで
    const cut = truncateTitle(emoji);
    expect(cut.length).toBeLessThanOrEqual(STATUS_MAX_TITLE);
    expect(cut).toBe("😀".repeat(100));
    expect(() => encodeURIComponent(cut)).not.toThrow(); // 割れたサロゲートがあると URIError
    const p = buildStatusPayload({ ...base, pages: [page({ title: "長".repeat(300) })] });
    expect(p.pages[0].title).toHaveLength(STATUS_MAX_TITLE);
  });

  it("siteEnabled はそのまま。updatedAt は ISO(Z)にそろえる。読めない日時は 1970 年", () => {
    const p = buildStatusPayload({ ...base, siteEnabled: false, pages: [page({ updatedAt: "2026-03-04T14:06:07+09:00" }), page({ updatedAt: "not a date" })] });
    expect(p.siteEnabled).toBe(false);
    expect(p.pages[0].updatedAt).toBe("2026-03-04T05:06:07.000Z");
    expect(p.pages[1].updatedAt).toBe("1970-01-01T00:00:00.000Z");
  });

  it("本文・お客様の情報になりうる項目(slug 以外の中身)は載らない: 載る項目は決まっている", () => {
    const p = buildStatusPayload({ ...base, pages: [page()] });
    expect(Object.keys(p).sort()).toEqual(["adminUrl", "pages", "pagesTotal", "siteEnabled", "siteUrl", "version"]);
    expect(Object.keys(p.pages[0]).sort()).toEqual(["home", "published", "title", "updatedAt", "url"]);
  });
});
