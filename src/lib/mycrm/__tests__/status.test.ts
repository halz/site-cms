import { describe, expect, it } from "vitest";
import type { LpPageBrief } from "@/lp/public";
import { buildStatusPayload, serializeStatusPayload, STATUS_MAX_BYTES, STATUS_MAX_PAGES, STATUS_MAX_TITLE, STATUS_MAX_URL, truncateTitle } from "../status";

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
      embed: false,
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
    expect(Object.keys(p).sort()).toEqual(["adminUrl", "embed", "pages", "pagesTotal", "siteEnabled", "siteUrl", "version"]);
    expect(Object.keys(p.pages[0]).sort()).toEqual(["home", "published", "title", "updatedAt", "url"]);
  });
});

describe("serializeStatusPayload: 送る文字列は 32,000 バイト以下(UTF-8)", () => {
  const bytes = (t: string) => new TextEncoder().encode(t).length;
  const many = (n: number, title: (i: number) => string, slug: (i: number) => string = (i) => `p${i}`) =>
    Array.from({ length: n }, (_, i) =>
      page({ slug: slug(i), title: title(i), isHome: i === 0, updatedAt: new Date(Date.UTC(2026, 0, 1) - i * 60_000).toISOString() }),
    );
  const check = (pages: LpPageBrief[], opts: Partial<typeof base> = {}) => {
    const payload = buildStatusPayload({ ...base, ...opts, pages });
    const text = serializeStatusPayload(payload);
    const parsed = JSON.parse(text) as typeof payload;
    expect(bytes(text)).toBeLessThanOrEqual(STATUS_MAX_BYTES);
    expect(parsed.pages.length).toBeGreaterThanOrEqual(1);
    expect(parsed.pagesTotal).toBe(pages.length); // 全体の数のまま
    expect(parsed.pages).toEqual(payload.pages.slice(0, parsed.pages.length)); // 並びはそのまま・前から残る(ホームが先、新しい順)
    return { text, parsed, payload };
  };

  it("100 件 × 日本語 100 字: 41,716 バイトあったものが、上限以下に収まる(件数は減るが、1 件以上残る)", () => {
    const pages = many(100, () => "あ".repeat(100));
    const full = buildStatusPayload({ ...base, pages });
    expect(bytes(JSON.stringify(full))).toBeGreaterThan(STATUS_MAX_BYTES); // 直す前の送る文字列は上限を超えていた
    const { parsed } = check(pages);
    expect(parsed.pages.length).toBeLessThan(100);
    expect(parsed.pages[0].home).toBe(true);
  });

  it("100 件 × 日本語 200 字・絵文字だけの名前(1 文字 4 バイト・UTF-16 で 2)・長い URL との組み合わせ", () => {
    check(many(100, () => "あ".repeat(STATUS_MAX_TITLE)));
    check(many(100, () => "😀".repeat(STATUS_MAX_TITLE / 2)));
    // 2048 文字に近い公開 URL(ホストの長さと slug の長さで)
    const longSlug = "s".repeat(1900);
    const { parsed } = check(many(100, () => "あ".repeat(STATUS_MAX_TITLE), (i) => `${longSlug}${i}`), { lpHosts: ["www.example.org"] });
    expect(parsed.pages.every((p) => !p.url || p.url.length <= STATUS_MAX_URL)).toBe(true);
    // 日本語の名前 + 長い URL + 絵文字の混在
    check(many(100, (i) => (i % 2 ? "😀".repeat(100) : "あ".repeat(200)), (i) => `${"s".repeat(1500)}${i}`));
  });

  it("小さい一覧は 1 件も減らず、今までと同じ文字列(JSON.stringify と一致)", () => {
    const payload = buildStatusPayload({ ...base, pages: many(5, (i) => `ページ${i}`) });
    expect(serializeStatusPayload(payload)).toBe(JSON.stringify(payload));
    const empty = buildStatusPayload({ ...base, pages: [] });
    expect(serializeStatusPayload(empty)).toBe(JSON.stringify(empty));
  });

  it("上限ちょうど・1 バイト超えの境目: 収まる最大の件数まで残す(後ろから減らす)", () => {
    const payload = buildStatusPayload({ ...base, pages: many(40, (i) => `ページ${i}`) });
    const full = JSON.stringify(payload);
    expect(serializeStatusPayload(payload, bytes(full))).toBe(full); // ちょうど: 減らさない
    const less = JSON.parse(serializeStatusPayload(payload, bytes(full) - 1)) as typeof payload;
    expect(less.pages).toHaveLength(39); // 1 バイト足りなければ、最後の 1 件だけ減る
    expect(less.pagesTotal).toBe(40);
  });
});
