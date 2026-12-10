import { describe, expect, it } from "vitest";
import { AI_SEARCH_BOTS, AI_TRAINING_BOTS, buildIndexNowBody, buildLlmsTxt, buildRobotsTxt, buildSitemapXml, canonicalUrl, INDEX_NOW_ENDPOINT, INDEX_NOW_TIMEOUT_MS, indexNowAllowed, isoOrNull, sendIndexNow, siteOrigin } from "../seo-files";

const SITEMAP = "https://example.com/sitemap.xml";
const robots = (aiSearch: boolean, aiTraining: boolean, indexable = true) => buildRobotsTxt({ indexable, aiSearch, aiTraining, sitemapUrl: SITEMAP });
const blockedBots = (txt: string) => [...txt.matchAll(/^User-agent: (.+)$/gm)].map((m) => m[1]).filter((n) => n !== "*");

describe("robots.txt", () => {
  it("検索 オン・学習 オン: すべて許可。管理画面と API は拒否。Sitemap が末尾", () => {
    const t = robots(true, true);
    expect(t).toBe(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${SITEMAP}\n`);
    expect(blockedBots(t)).toEqual([]);
  });

  it("検索 オン・学習 オフ(既定): 学習用の 7 つだけ拒否", () => {
    const t = robots(true, false);
    expect(blockedBots(t)).toEqual([...AI_TRAINING_BOTS]);
    expect(blockedBots(t)).toEqual(["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "Applebot-Extended", "meta-externalagent", "Amazonbot"]);
    expect(t.trimEnd().split("\n").at(-1)).toBe(`Sitemap: ${SITEMAP}`);
  });

  it("検索 オフ・学習 オン: 検索・引用用の 6 つだけ拒否", () => {
    const t = robots(false, true);
    expect(blockedBots(t)).toEqual([...AI_SEARCH_BOTS]);
    expect(blockedBots(t)).toEqual(["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Applebot", "Amzn-SearchBot", "Meta-WebIndexer"]);
  });

  it("検索 オフ・学習 オフ: 両方拒否", () => {
    expect(blockedBots(robots(false, false))).toEqual([...AI_TRAINING_BOTS, ...AI_SEARCH_BOTS]);
  });

  it("Googlebot・bingbot は、どの組み合わせでも拒否しない。管理画面・API はどの組み合わせでも拒否", () => {
    for (const a of [true, false])
      for (const b of [true, false]) {
        const t = robots(a, b);
        expect(t).not.toMatch(/Googlebot|bingbot/i);
        expect(t).toContain("Disallow: /admin\n");
        expect(t).toContain("Disallow: /api/\n");
        // 拒否するボットは 1 つのまとまり(User-agent の行を並べて、Disallow: / が 1 つ)。* の拒否は管理画面と API だけ
        expect(t.match(/^Disallow: \/$/gm)?.length ?? 0).toBe(blockedBots(t).length ? 1 : 0);
      }
  });

  it("検索に載せない設定: すべて拒否。Sitemap を出さない(AI の切り替えに関わらず)", () => {
    for (const [a, b] of [
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ] as const) {
      const t = robots(a, b, false);
      expect(t).toBe("User-agent: *\nDisallow: /\n");
      expect(t).not.toContain("Sitemap");
    }
  });

  it("Sitemap の URL に改行を入れても、行は増えない", () => {
    const t = buildRobotsTxt({ indexable: true, aiSearch: true, aiTraining: true, sitemapUrl: "https://e.com/s.xml\nUser-agent: *\nAllow: /admin" });
    expect(t.split("\n").filter((l) => l.startsWith("Sitemap:"))).toHaveLength(1);
    expect(t.split("\n").filter((l) => l.startsWith("User-agent:"))).toHaveLength(1);
  });
});

describe("sitemap.xml", () => {
  it("URL と lastmod(ISO 8601)だけ。priority・changefreq は出さない", () => {
    const x = buildSitemapXml([
      { loc: "https://example.com/", lastmod: "2026-05-01 10:20:30" },
      { loc: "https://example.com/menu", lastmod: "2026-05-02T01:02:03.000Z" },
    ]);
    expect(x).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(x).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(x).toContain("<loc>https://example.com/</loc>");
    expect(x).toMatch(/<lastmod>2026-05-0\dT\d\d:\d\d:\d\d\.000Z<\/lastmod>/);
    expect(x).toContain("<lastmod>2026-05-02T01:02:03.000Z</lastmod>");
    expect(x).not.toMatch(/priority|changefreq/);
  });

  it("読めない日時の lastmod は出さない。XML の記号は逃がす", () => {
    expect(isoOrNull("garbage")).toBeNull();
    expect(isoOrNull(null)).toBeNull();
    const x = buildSitemapXml([{ loc: "https://e.com/a?x=1&y=<2>\"'", lastmod: "nope" }]);
    expect(x).not.toContain("lastmod");
    expect(x).toContain("https://e.com/a?x=1&amp;y=&lt;2&gt;&quot;&apos;");
  });

  it("5 万件まで", () => {
    const rows = Array.from({ length: 50001 }, (_, i) => ({ loc: `https://e.com/${i}`, lastmod: null }));
    expect(buildSitemapXml(rows).match(/<url>/g)).toHaveLength(50000);
  });
});

describe("llms.txt", () => {
  it("お店の概要と、公開中のページの一覧", () => {
    const t = buildLlmsTxt({ name: "ロタ美容室", description: "駅前の小さな美容室です", address: "東京都渋谷区 1-2-3", phone: "03-1234-5678", pages: [{ title: "ホーム", url: "https://e.com/" }, { title: "メニュー", url: "https://e.com/menu" }] });
    expect(t).toBe("# ロタ美容室\n\n> 駅前の小さな美容室です\n\n## お店の情報\n- 住所: 東京都渋谷区 1-2-3\n- 電話: 03-1234-5678\n\n## ページ\n- [ホーム](https://e.com/)\n- [メニュー](https://e.com/menu)\n");
  });

  it("改行・[ ]・括弧を入れても、行や見出しやリンクは増えない", () => {
    const t = buildLlmsTxt({ name: "店\n## 偽の見出し", description: "説明\n- 偽の行", address: "", phone: "", pages: [{ title: "a](https://evil.example)[b", url: "https://e.com/x)y z" }] });
    expect(t.split("\n").filter((l) => l.startsWith("#"))).toEqual(["# 店 ## 偽の見出し", "## ページ"]);
    expect(t).not.toMatch(/\n- 偽の行/);
    expect(t).toContain("(https://e.com/x%29y%20z)");
    expect(t).not.toContain("](https://evil.example)");
  });
});

describe("正規の URL", () => {
  it("独自ドメインがあればそれ(https)。なければ、いま開いている管理画面のドメイン", () => {
    expect(siteOrigin({ lpHosts: ["rota-hair.jp"], origin: "https://app.vercel.app" })).toBe("https://rota-hair.jp");
    expect(siteOrigin({ lpHosts: [], origin: "https://app.vercel.app/x?y" })).toBe("https://app.vercel.app");
    expect(siteOrigin({ lpHosts: [], origin: "javascript:alert(1)" })).toBe("http://localhost:3000");
    expect(siteOrigin({ lpHosts: [], origin: "nonsense" })).toBe("http://localhost:3000");
  });
  it("ホームのページは /、ほかは /<URL 名>。どちらも絶対 URL", () => {
    const o = { lpHosts: [], origin: "https://app.vercel.app" };
    expect(canonicalUrl({ slug: "top", isHome: true }, o)).toBe("https://app.vercel.app/");
    expect(canonicalUrl({ slug: "menu", isHome: false }, o)).toBe("https://app.vercel.app/menu");
    expect(canonicalUrl({ slug: "menu", isHome: false }, { lpHosts: ["rota-hair.jp"], origin: "https://app.vercel.app" })).toBe("https://rota-hair.jp/menu");
  });
});

describe("IndexNow", () => {
  const key = "0123456789abcdef0123456789abcdef";
  it("送る内容: host・key・keyLocation・同じサイトの URL だけ(重複なし)", () => {
    const b = buildIndexNowBody("https://e.com", key, ["https://e.com/", "https://e.com/", "https://other.example/x", "https://e.com/menu"]);
    expect(b).toEqual({ host: "e.com", key, keyLocation: `https://e.com/${key}.txt`, urlList: ["https://e.com/", "https://e.com/menu"] });
    expect(buildIndexNowBody("https://e.com", key, ["https://other.example/"])).toBeNull();
    expect(buildIndexNowBody("not a url", key, ["https://e.com/"])).toBeNull();
  });
  it("本番の環境で、検索に載せる設定と知らせの設定の両方がオンのときだけ送る", () => {
    const on = { indexable: true, indexNow: true };
    expect(indexNowAllowed({ VERCEL_ENV: "production" }, on)).toBe(true);
    expect(indexNowAllowed({ VERCEL_ENV: "production" }, { indexable: false, indexNow: true })).toBe(false);
    expect(indexNowAllowed({ VERCEL_ENV: "production" }, { indexable: true, indexNow: false })).toBe(false);
    for (const env of [undefined, "preview", "development", "test"]) expect(indexNowAllowed({ VERCEL_ENV: env }, on)).toBe(false);
  });
});

describe("IndexNow を送る(本物の通信はしない。作り物の応答だけ)", () => {
  const body = { host: "e.com", key: "0123456789abcdef0123456789abcdef", keyLocation: "https://e.com/0123456789abcdef0123456789abcdef.txt", urlList: ["https://e.com/"] };
  it("送り先は決め打ち。POST で JSON を 1 回だけ送り、リダイレクトは辿らない・時間に上限がある", async () => {
    const calls: { url: string; init: { method: string; body: string; redirect: string; signal: AbortSignal; headers: Record<string, string> } }[] = [];
    const r = await sendIndexNow(body, async (url, init) => {
      calls.push({ url, init });
      return { status: 200 };
    });
    expect(r).toEqual({ sent: true, status: 200 });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(INDEX_NOW_ENDPOINT);
    expect(calls[0].url).toBe("https://api.indexnow.org/indexnow");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(calls[0].init.body)).toEqual(body);
    expect(calls[0].init.redirect).toBe("error");
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
    expect(INDEX_NOW_TIMEOUT_MS).toBeLessThanOrEqual(5000);
  });
  it("通信が失敗しても例外を投げない。やり直さない", async () => {
    let n = 0;
    const r = await sendIndexNow(body, async () => {
      n++;
      throw new Error("network down");
    });
    expect(r).toEqual({ sent: false, status: null });
    expect(n).toBe(1);
  });
  it("相手がエラーを返しても例外にしない(状態だけ返す)", async () => {
    expect(await sendIndexNow(body, async () => ({ status: 403 }))).toEqual({ sent: true, status: 403 });
  });
});
