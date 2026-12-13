// 検索と AI への表示(P9a)を、本物の Chromium で確かめる:
//  ・robots.txt・sitemap.xml・llms.txt・自動で作るシェア画像(PNG)が、設定どおりに出る
//  ・公開ページの <head>(canonical・OGP・Twitter・robots・所有確認)と JSON-LD。下書きは 404・プレビューは noindex
//  ・「検索に載せる」をオフにすると、noindex・robots.txt はすべて拒否・sitemap.xml と llms.txt は 404・3 つのスイッチは使えない表示
//  ・設定画面(/admin/settings/search): スイッチの状態・保存・所有確認コード(タグを貼っても取り出す)・幅 390 で 44px 以上・横にはみ出さない・文字の対比
// 設定(settings の lp・shop・lp-share-image・permissions・favicon・favicon_version)は、終わりに元へ戻す。このテストが作ったページ(URL 名 p9a-a・p9a-menu・p9a-draft)は、作ったときの id だけを消す(前方一致のまとめ消しはしない。
// 同じ文字(p9a-)で始まる既存のページは、始める前と終わりで 1 字も変わらない。同じ URL 名の既存のページがあるときは、上書き・削除せず、はっきり失敗する)。
// 共有のホーム用ページ(input)は、始める前の行(下書き・公開版・公開日時・ホームの印)と版の履歴をそのまま控え、終わりにそのとおりに戻す(始める前が公開済みでも未公開でも)。外へは通信しない
import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type APIRequestContext, type Page, request as pwRequest } from "@playwright/test";
import { contrast } from "@/lp/core/color";
import { buildPageKindDoc, buildTemplateDoc, getPageKind, LP_TEMPLATES } from "@/lp/templates";
import { expect, openDb, publishDirect, restorePage, snapshotPage, test, type PageSnapshot } from "./fixtures";
import { colorPng } from "./pixel";
import { dumpDb, plantExisting, runAll } from "./teardown";

const SHOTS = process.env.P9A_SHOTS ?? "";
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, name), fullPage: true });
};
const BASE = () => process.env.BROWSER_TEST_BASE!;

type Saved = { had: boolean; value: string | null };
const KEYS = ["lp", "shop", "lp-share-image", "permissions", "favicon", "favicon_version"] as const;
const none = (): Saved => ({ had: false, value: null });
type Baseline = Record<(typeof KEYS)[number], Saved>;
const noBaseline = (): Baseline => ({ lp: none(), shop: none(), "lp-share-image": none(), permissions: none(), favicon: none(), favicon_version: none() });
/** 準備と後片付けの 1 回分の状態。準備がどこまで進んだか(何を控え、何を作ったか)を覚え、後片付けは進んだ分だけを戻す */
type Run = { createdIds: number[]; markerId: number; markerSlug: string; othersBefore: string | null; homeBefore: PageSnapshot | null; baseline: Baseline; baselineTaken: boolean; draftId: number };
const newRun = (): Run => ({ createdIds: [], markerId: 0, markerSlug: "", othersBefore: null, homeBefore: null, baseline: noBaseline(), baselineTaken: false, draftId: 0 });
const R = newRun(); // このファイル全体の準備・後片付けの状態

async function readSetting(key: string): Promise<Saved> {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
    return r.rows.length ? { had: true, value: String(r.rows[0].value) } : { had: false, value: null };
  } finally {
    c.close();
  }
}
async function writeSetting(key: string, value: unknown) {
  const c = await openDb();
  try {
    await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, JSON.stringify(value)] });
  } finally {
    c.close();
  }
}
async function restoreSetting(key: string, saved: Saved) {
  const c = await openDb();
  try {
    if (saved.had) await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, saved.value] });
    else await c.execute({ sql: "delete from settings where key = ?", args: [key] });
  } finally {
    c.close();
  }
}
async function dropCreated(ids: number[]) {
  const c = await openDb();
  try {
    for (const id of ids) {
      await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [id] });
      await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [id] });
      await c.execute({ sql: "delete from lp_pages where id = ?", args: [id] });
    }
  } finally {
    c.close();
  }
}
/** このテストが作ったもの以外の、p9a- で始まるページ(既存のページと目印のページ)を、行ごと文字にする */
async function othersSnapshot(run: Run): Promise<string> {
  const c = await openDb();
  try {
    const rows = await c.execute("select * from lp_pages where slug like 'p9a-%' order by id");
    return JSON.stringify(rows.rows.filter((row) => !run.createdIds.includes(Number(row.id))).map((row) => ({ ...row })));
  } finally {
    c.close();
  }
}
async function insertPage(run: Run, slug: string, title: string, doc: object, published: boolean, own = true): Promise<number> {
  const c = await openDb();
  try {
    const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug] });
    if (taken.rows.length) throw new Error(`URL 名「${slug}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    const now = new Date().toISOString();
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, slug, JSON.stringify(doc), published ? JSON.stringify(doc) : null, published ? "2026-03-04T05:06:07.000Z" : null, now],
    });
    const id = Number(r.lastInsertRowid);
    if (own) run.createdIds.push(id);
    return id;
  } finally {
    c.close();
  }
}
const lpPatchOf = async (base: Baseline, patch: object) => {
  const cur = base.lp.value ? (JSON.parse(base.lp.value) as object) : {};
  await writeSetting("lp", { ...cur, ...patch });
};

type Slugs = { a: string; menu: string; draft: string };
const MAIN_SLUGS: Slugs = { a: "p9a-a", menu: "p9a-menu", draft: "p9a-draft" };

/** 準備。何かを作る前に、使う URL 名がまだ空いているか確かめる(重なっていたら、何も作らず・何も変えずに失敗する)。
 * 控え(ホーム用ページ・設定)は、取れたあとで run に覚える。failAtEnd は、途中で落ちた状態を作る確かめ用 */
async function prepare(run: Run, slugs: Slugs, opts: { failAtEnd?: boolean } = {}): Promise<void> {
  const c = await openDb();
  try {
    for (const slug of [slugs.a, slugs.menu, slugs.draft]) {
      const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug] });
      if (taken.rows.length) throw new Error(`URL 名「${slug}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    }
  } finally {
    c.close();
  }
  run.homeBefore = await snapshotPage("input");
  for (const k of KEYS) run.baseline[k] = await readSetting(k);
  run.baselineTaken = true;
  const salon = LP_TEMPLATES.find((t) => t.id === "salon-luxe")!;
  // 目印: 「p9a-」で始まる既存のページ(このテストの対象ではない)。終わりに行ごと同じで残っていることを確かめてから消す
  run.markerSlug = `p9a-existing-${Math.random().toString(36).slice(2, 8)}`;
  run.markerId = await insertPage(run, run.markerSlug, "p9a 既存の目印", buildTemplateDoc(salon), true, false);
  await insertPage(run, slugs.a, "p9a 美容室のページ", buildTemplateDoc(salon), true);
  await insertPage(run, slugs.menu, "p9a メニュー", buildPageKindDoc(getPageKind("menu")!, null), true);
  run.draftId = await insertPage(run, slugs.draft, "p9a 下書き", buildTemplateDoc(salon), false);
  run.othersBefore = await othersSnapshot(run);
  await publishDirect("input"); // ホーム(/)
  await writeSetting("shop", { ...(run.baseline.shop.value ? (JSON.parse(run.baseline.shop.value) as object) : {}), shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
  await lpPatchOf(run.baseline, { businessKind: "美容室", indexable: true, aiSearch: true, aiTraining: false, indexNow: true, llmsTxt: false, siteName: "", siteDescription: "", googleVerification: "", bingVerification: "", shareImage: null, shareImageWidth: 0, shareImageHeight: 0, schemaType: "" });
  if (opts.failAtEnd) throw new Error("確かめ用に、準備の最後で落とした");
}

/** 後片付け。準備がどこまで進んでいても、進んだ分だけを戻す。途中の確認が失敗しても、削除・ホームの復元・設定の復元は最後まで走らせ、そのあとで失敗を報告する */
async function cleanup(run: Run): Promise<void> {
  await runAll([
    ["作ったページの削除", () => dropCreated(run.createdIds)],
    [
      "同じ文字で始まる既存のページの確認",
      async () => {
        if (run.othersBefore === null) return; // 準備が控えを取る前に落ちた。比べる控えが無い(何も作っていない)
        const after = await othersSnapshot(run);
        expect(after, "p9a- で始まる既存のページが、始める前と 1 字も変わらない").toBe(run.othersBefore);
        expect(after, "目印のページが残っている").toContain(run.markerSlug);
      },
    ],
    ["目印のページの削除", () => (run.markerId ? dropCreated([run.markerId]) : Promise.resolve())],
    [
      "ホーム用ページの復元",
      async () => {
        if (!run.homeBefore) return;
        await restorePage("input", run.homeBefore);
        expect(await snapshotPage("input"), "ホーム用のページ(下書き・公開版・公開日時・版の履歴)が、始める前と同じに戻っている").toEqual(run.homeBefore);
      },
    ],
    ...KEYS.map((k): [string, () => Promise<void>] => [
      `設定 ${k} の復元`,
      async () => {
        if (!run.baselineTaken) return;
        await restoreSetting(k, run.baseline[k]);
        expect(await readSetting(k), `設定 ${k} が、始める前と同じに戻っている`).toEqual(run.baseline[k]);
      },
    ]),
  ]);
}

test.beforeAll(async () => {
  await prepare(R, MAIN_SLUGS);
});
test.afterAll(async () => {
  await cleanup(R);
});

const get = (page: Page, path: string) => page.request.get(path, { maxRedirects: 0 });
const head = async (page: Page, path: string) => {
  await page.goto(path);
  return page.evaluate(() => {
    const m = (sel: string, attr = "content") => document.head.querySelector(sel)?.getAttribute(attr) ?? null;
    return {
      title: document.title,
      canonical: m('link[rel="canonical"]', "href"),
      robots: m('meta[name="robots"]'),
      description: m('meta[name="description"]'),
      ogTitle: m('meta[property="og:title"]'),
      ogType: m('meta[property="og:type"]'),
      ogUrl: m('meta[property="og:url"]'),
      ogSiteName: m('meta[property="og:site_name"]'),
      ogLocale: m('meta[property="og:locale"]'),
      ogImage: m('meta[property="og:image"]'),
      ogImageWidth: m('meta[property="og:image:width"]'),
      ogImageHeight: m('meta[property="og:image:height"]'),
      ogImageAlt: m('meta[property="og:image:alt"]'),
      twitterCard: m('meta[name="twitter:card"]'),
      twitterImage: m('meta[name="twitter:image"]'),
      google: m('meta[name="google-site-verification"]'),
      bing: m('meta[name="msvalidate.01"]'),
      h1: document.querySelectorAll("h1").length,
      jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? ""),
    };
  });
};

const sw = (page: Page, name: string) => page.locator(`[data-switch="${name}"] button[role="switch"]`);
const save = async (page: Page) => {
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /保存しました|変更はありません/ })).toBeVisible();
};
const toggle = async (page: Page, name: string, to: boolean) => {
  if ((await sw(page, name).getAttribute("aria-checked")) !== String(to)) await sw(page, name).click();
  await expect(sw(page, name)).toHaveAttribute("aria-checked", String(to));
};

test.describe.configure({ mode: "serial" });

test.describe("自動で出るファイル(既定: 検索に載せる・AI 検索に表示・AI の学習は不可)", () => {
  test("robots.txt: 管理画面と API は常に拒否。学習用の AI だけ拒否。最後に Sitemap", async ({ page }) => {
    const r = await get(page, "/robots.txt");
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("text/plain");
    const body = await r.text();
    expect(body).toContain("User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/");
    for (const bot of ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "Applebot-Extended"]) expect(body).toContain(`User-agent: ${bot}`);
    for (const bot of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Googlebot", "Bingbot"]) expect(body, `${bot} は拒否しない`).not.toContain(`User-agent: ${bot}`);
    expect(body.trimEnd().split("\n").at(-1)).toBe(`Sitemap: ${BASE()}/sitemap.xml`);
  });

  test("sitemap.xml: 公開中のページだけ。lastmod は公開した日時。priority・changefreq は無い。下書きは載らない", async ({ page }) => {
    const r = await get(page, "/sitemap.xml");
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("application/xml");
    const body = await r.text();
    expect(body).toContain(`<loc>${BASE()}/p9a-a</loc>`);
    expect(body).toContain(`<loc>${BASE()}/p9a-menu</loc>`);
    expect(body).toContain("<lastmod>2026-03-04T05:06:07.000Z</lastmod>");
    expect(body).not.toContain("p9a-draft");
    expect(body).not.toContain("<priority>");
    expect(body).not.toContain("<changefreq>");
    expect(body).not.toContain("/admin");
  });

  test("llms.txt は既定ではオフ(404)", async ({ page }) => {
    expect((await get(page, "/llms.txt")).status()).toBe(404);
  });

  test("下書きのページは公開では 404。プレビューは noindex", async ({ page }) => {
    expect((await get(page, "/p9a-draft")).status()).toBe(404);
    await page.goto(`/admin/lp-preview/${R.draftId}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("自動で作るシェア画像: PNG(1200×630)が返り、画像の URL は <head> と一致する", async ({ page }) => {
    const h = await head(page, "/p9a-a");
    expect(h.ogImage).toMatch(new RegExp(`^${BASE()}/site-assets/og/p9a-a\\?v=[0-9a-z]+$`));
    const r = await page.request.get(h.ogImage!);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("image/png");
    const png = await r.body();
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
    expect(png.length).toBeGreaterThan(5000);
    expect(r.headers()["cache-control"]).toContain("immutable");
    // 公開していないページ・存在しない名前は 404(画像を作らない)
    expect((await get(page, "/site-assets/og/p9a-draft")).status()).toBe(404);
    expect((await get(page, "/site-assets/og/no-such-page")).status()).toBe(404);
  });
});

test.describe("公開ページの <head> と JSON-LD", () => {
  test("p9a-a: 絶対の canonical・OGP・Twitter カード・h1 は 1 つ・noindex は付かない", async ({ page }) => {
    const h = await head(page, "/p9a-a");
    expect(h.canonical).toBe(`${BASE()}/p9a-a`);
    expect(h.ogUrl).toBe(`${BASE()}/p9a-a`);
    expect(h.ogType).toBe("website");
    expect(h.ogLocale).toBe("ja_JP");
    expect(h.ogSiteName).toBe("テスト美容室");
    expect(h.ogTitle).toBe(h.title);
    expect(h.ogImageWidth).toBe("1200");
    expect(h.ogImageHeight).toBe("630");
    expect(h.ogImageAlt).toBe("テスト美容室");
    expect(h.twitterCard).toBe("summary_large_image");
    expect(h.twitterImage).toBe(h.ogImage);
    expect(h.robots ?? "").not.toMatch(/noindex/);
    expect(h.google).toBeNull();
    expect(h.bing).toBeNull();
    expect(h.h1).toBe(1);
  });

  test("JSON-LD: 業種(美容室)から BeautySalon。名前・住所・電話。パンくず(2 ページ以上)。作り話の項目は入れない", async ({ page }) => {
    const h = await head(page, "/p9a-menu");
    expect(h.canonical).toBe(`${BASE()}/p9a-menu`);
    const parsed = h.jsonLd.map((t) => JSON.parse(t) as Record<string, unknown>);
    const types = parsed.map((p) => p["@type"]);
    expect(types).toContain("BeautySalon");
    expect(types).toContain("BreadcrumbList");
    const shop = parsed.find((p) => p["@type"] === "BeautySalon")!;
    expect(shop.name).toBe("テスト美容室");
    expect(shop.telephone).toBeTruthy();
    expect(shop.address).toMatchObject({ "@type": "PostalAddress", streetAddress: "東京都千代田区1-1", addressCountry: "JP" });
    const text = h.jsonLd.join("\n");
    for (const banned of ["FAQPage", "AggregateRating", "priceRange", "geo", "Article", "ProfessionalService"]) expect(text).not.toContain(banned);
    const crumbs = parsed.find((p) => p["@type"] === "BreadcrumbList")!.itemListElement as { position: number; item: string }[];
    expect(crumbs.length).toBeGreaterThanOrEqual(2);
    expect(crumbs.at(-1)!.item).toBe(`${BASE()}/p9a-menu`);
  });

  test("ホームを公開していないとき: 店の url は、そのページ自身の URL。パンくずは出さない。指す URL は 200", async ({ page }) => {
    // 公開ページのキャッシュは設定の保存で消える。ホームの公開を外す前と戻したあとで、設定を保存して(値は変えない)から読む
    const c = await openDb();
    let before: { id: number; published: unknown; publishedAt: unknown } | null = null;
    try {
      const r = await c.execute("select id, published, published_at from lp_pages where is_home = 1");
      expect(r.rows.length, "ホーム用のページが 1 つ").toBe(1);
      before = { id: Number(r.rows[0].id), published: r.rows[0].published, publishedAt: r.rows[0].published_at };
      await c.execute({ sql: "update lp_pages set published = null, published_at = null where id = ?", args: [before.id] });
    } finally {
      c.close();
    }
    try {
      await page.goto("/admin/settings/search");
      await save(page);
      const h = await head(page, "/p9a-menu");
      const parsed = h.jsonLd.map((t) => JSON.parse(t) as Record<string, unknown>);
      const shop = parsed.find((p) => p["@type"] === "BeautySalon")!;
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        writeFileSync(join(SHOTS, "jsonld-no-home.json"), `${JSON.stringify(parsed, null, 2)}\n`);
      }
      expect(h.canonical).toBe(`${BASE()}/p9a-menu`);
      expect(shop.url, "店の url は、そのページ自身の canonical").toBe(h.canonical);
      expect(parsed.map((p) => p["@type"]), "ホームが無いのでパンくずは出さない").not.toContain("BreadcrumbList");
      expect((await get(page, new URL(shop.url as string).pathname)).status(), "店の url が指す先は 200").toBe(200);
    } finally {
      if (before) {
        const c2 = await openDb();
        try {
          await c2.execute({ sql: "update lp_pages set published = ?, published_at = ? where id = ?", args: [before.published as string | null, before.publishedAt as string | null, before.id] });
        } finally {
          c2.close();
        }
      }
    }
    await page.goto("/admin/settings/search");
    await save(page);
    const back = await head(page, "/p9a-menu");
    const parsedBack = back.jsonLd.map((t) => JSON.parse(t) as Record<string, unknown>);
    if (SHOTS) writeFileSync(join(SHOTS, "jsonld-with-home.json"), `${JSON.stringify(parsedBack, null, 2)}\n`);
    expect(parsedBack.find((p) => p["@type"] === "BeautySalon")!.url, "ホームを戻すと、店の url はホーム(/)").toBe(`${BASE()}/`);
    expect(parsedBack.map((p) => p["@type"])).toContain("BreadcrumbList");
  });

  test("ホーム(/)の canonical は、サイトの URL そのもの", async ({ page }) => {
    // 公開ページのキャッシュは設定の保存で消える。ここでは、先に設定を保存して(値は変えない)から読む
    await page.goto("/admin/settings/search");
    await save(page);
    const h = await head(page, "/");
    expect(h.canonical).toBe(`${BASE()}/`);
  });
});

test.describe("設定画面(幅 1280)", () => {
  test("設定の一覧から入れる。スイッチの初期の状態(オン・オン・オフ)と文字", async ({ page }) => {
    await page.goto("/admin/settings");
    await page.getByRole("link", { name: /検索と AI への表示/ }).click();
    await expect(page).toHaveURL(/\/admin\/settings\/search$/);
    await expect(sw(page, "indexable")).toHaveAttribute("aria-checked", "true");
    await expect(sw(page, "aiSearch")).toHaveAttribute("aria-checked", "true");
    await expect(sw(page, "aiTraining")).toHaveAttribute("aria-checked", "false");
    await expect(sw(page, "aiTraining")).toContainText("オフ");
    await expect(sw(page, "indexable")).toContainText("オン");
    await expect(page.getByText("画面の名前は変わることがあります")).toHaveCount(1);
    await expect(page.getByText("画面の名前は変わることがあります")).toBeVisible();
    // 専門用語を画面に出さない
    const text = await page.locator("main").innerText();
    for (const w of ["SEO", "OGP", "クローラー", "JSON-LD", "robots.txt"]) expect(text, w).not.toContain(w);
    await shot(page, "settings-1280-light.png");
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await shot(page, "settings-1280-dark.png");
    await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  });

  test("名前・説明・所有確認コード(タグを貼ると、コードだけを取り出す)を保存すると、<head> に出る。不正な形は保存できない", async ({ page }) => {
    await page.goto("/admin/settings/search");
    await page.getByLabel("サイト名").fill("週末の美容室");
    await page.getByLabel(/^サイトの説明/).fill("丁寧なカットが自慢の美容室です。");
    await page.getByLabel("Google の所有確認コード").fill('<meta name="google-site-verification" content="abcDEF123_-xyz9876" />');
    await page.getByLabel("Bing の所有確認コード").fill("0123456789ABCDEF0123456789ABCDEF");
    await save(page);
    await page.reload();
    await expect(page.getByLabel("Google の所有確認コード")).toHaveValue("abcDEF123_-xyz9876");
    const h = await head(page, "/p9a-a");
    expect(h.google).toBe("abcDEF123_-xyz9876");
    expect(h.bing).toBe("0123456789ABCDEF0123456789ABCDEF");
    expect(h.ogSiteName).toBe("週末の美容室");
    // 不正(スクリプトを含む・短すぎる)
    await page.goto("/admin/settings/search");
    await page.getByLabel("Google の所有確認コード").fill('"><script>alert(1)</script>');
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.getByText(/Google の所有確認コードが正しい形ではありません/)).toBeVisible();
    await page.getByLabel("Google の所有確認コード").fill("short");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.getByText(/Google の所有確認コードが正しい形ではありません/)).toBeVisible();
    // 保存されていない(前の値のまま)
    expect((await head(page, "/p9a-a")).google).toBe("abcDEF123_-xyz9876");
  });

  test("シェアの画像を選ぶと <head> の画像になり、外すと自動の画像へ戻る", async ({ page }) => {
    await page.goto("/admin/settings/search");
    await page.getByLabel("シェアしたときの画像").setInputFiles({ name: "share.png", mimeType: "image/png", buffer: colorPng(200, 120, 90, 64) });
    await expect(page.locator("[data-share-preview] img")).toBeVisible();
    await save(page);
    const h = await head(page, "/p9a-a");
    expect(h.ogImage).toMatch(new RegExp(`^${BASE()}/site-assets/share/[0-9a-z]{10,40}$`));
    expect(h.ogImageWidth).toBe("64");
    expect(h.ogImageHeight).toBe("64");
    const img = await page.request.get(h.ogImage!);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/png");
    await page.goto("/admin/settings/search");
    await page.getByRole("button", { name: "画像を外す" }).click();
    await save(page);
    const after = await head(page, "/p9a-a");
    expect(after.ogImage).toContain("/site-assets/og/p9a-a");
    expect((await page.request.get(h.ogImage!)).status()).toBe(404);
    // 画像でないファイルは受け付けない
    await page.goto("/admin/settings/search");
    await page.getByLabel("シェアしたときの画像").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("[data-lp-seo-settings] p[style*='tag-red']")).toBeVisible();
  });

  test("AI の学習を許す・AI 検索を止める: robots.txt の拒否の対象が入れ替わる", async ({ page }) => {
    await page.goto("/admin/settings/search");
    await toggle(page, "aiTraining", true);
    await toggle(page, "aiSearch", false);
    await save(page);
    let body = await (await get(page, "/robots.txt")).text();
    expect(body).not.toContain("User-agent: GPTBot");
    expect(body).toContain("User-agent: OAI-SearchBot");
    expect(body).toContain("User-agent: PerplexityBot");
    await page.goto("/admin/settings/search");
    await toggle(page, "aiTraining", false);
    await toggle(page, "aiSearch", true);
    await save(page);
    body = await (await get(page, "/robots.txt")).text();
    expect(body).toContain("User-agent: GPTBot");
    expect(body).not.toContain("User-agent: OAI-SearchBot");
  });

  test("AI 向けの案内ファイル(llms.txt)をオンにすると出る。内容はお店の名前とページの一覧", async ({ page }) => {
    await page.goto("/admin/settings/search");
    await page.getByText("詳しい設定").click();
    await toggle(page, "llmsTxt", true);
    await save(page);
    const r = await get(page, "/llms.txt");
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("text/plain");
    const body = await r.text();
    expect(body.startsWith("# 週末の美容室")).toBe(true);
    expect(body).toContain(`${BASE()}/p9a-a`);
    expect(body).not.toContain("p9a-draft");
    await page.goto("/admin/settings/search");
    await page.getByText("詳しい設定").click();
    await toggle(page, "llmsTxt", false);
    await save(page);
    expect((await get(page, "/llms.txt")).status()).toBe(404);
  });

  test("「検索サービスに載せる」をオフ: 全ページ noindex・robots.txt は全部拒否・sitemap.xml と llms.txt は 404・3 つのスイッチは使えない表示。オンに戻すと元どおり", async ({ page }) => {
    await page.goto("/admin/settings/search");
    await toggle(page, "indexable", false);
    for (const n of ["aiSearch", "aiTraining"]) await expect(sw(page, n)).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText("検索に載せない設定のため、いまは使われません").first()).toBeVisible();
    await page.getByText("詳しい設定").click();
    await expect(sw(page, "indexNow")).toHaveAttribute("aria-disabled", "true");
    // 使えない間は押しても変わらない
    const before = await sw(page, "aiSearch").getAttribute("aria-checked");
    await sw(page, "aiSearch").click({ force: true }); // aria-disabled なので、Playwright は「押せない」と見る。それでも押す(何も変わらないことを確かめる)
    await expect(sw(page, "aiSearch")).toHaveAttribute("aria-checked", before!);
    await shot(page, "settings-1280-indexable-off.png");
    await save(page);

    const robots = await (await get(page, "/robots.txt")).text();
    expect(robots).toContain("User-agent: *\nDisallow: /");
    expect(robots).not.toContain("Sitemap:");
    expect((await get(page, "/sitemap.xml")).status()).toBe(404);
    expect((await get(page, "/llms.txt")).status()).toBe(404);
    const h = await head(page, "/p9a-a");
    expect(h.robots).toMatch(/noindex/);
    expect(h.canonical).toBe(`${BASE()}/p9a-a`);

    await page.goto("/admin/settings/search");
    await toggle(page, "indexable", true);
    for (const n of ["aiSearch", "aiTraining"]) await expect(sw(page, n)).not.toHaveAttribute("aria-disabled", "true");
    await save(page);
    expect((await get(page, "/sitemap.xml")).status()).toBe(200);
    expect((await head(page, "/p9a-a")).robots ?? "").not.toMatch(/noindex/);
  });
});

test.describe("設定画面(幅 390・スマホ)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("横にはみ出さない・押す場所は 44px 以上・補助の文字の対比 4.5:1(ライト・ダーク)", async ({ page }) => {
    await page.goto("/admin/settings/search");
    await page.getByText("詳しい設定").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const targets = page.locator("[data-lp-seo-settings] button, [data-lp-seo-settings] input:not([type=hidden]), [data-lp-seo-settings] select, [data-lp-seo-settings] summary");
    const n = await targets.count();
    expect(n).toBeGreaterThanOrEqual(9);
    for (let i = 0; i < n; i++) {
      const el = targets.nth(i);
      if (!(await el.isVisible())) continue;
      const box = (await el.boundingBox())!;
      const label = await el.evaluate((e) => e.getAttribute("name") ?? e.getAttribute("id") ?? e.textContent?.trim().slice(0, 20) ?? e.tagName);
      expect(box.height, `${label} の高さ`).toBeGreaterThanOrEqual(43.5);
    }
    // スイッチのトラックは 44×26
    const track = (await sw(page, "indexable").locator("span").first().boundingBox())!;
    expect(Math.round(track.width)).toBe(44);
    expect(Math.round(track.height)).toBe(26);
    await shot(page, "settings-390-light.png");

    for (const theme of ["light", "dark"] as const) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      const ratios = await page.evaluate(() => {
        const rgb = (css: string) => {
          const c = document.createElement("canvas").getContext("2d")!;
          c.fillStyle = "#000";
          c.fillStyle = css;
          c.fillRect(0, 0, 1, 1);
          const d = c.getImageData(0, 0, 1, 1).data;
          return `#${[d[0], d[1], d[2]].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
        };
        const card = document.querySelector("[data-lp-seo-settings]")!;
        const bg = rgb(getComputedStyle(card).backgroundColor);
        return [...card.querySelectorAll("p")].map((p) => ({ text: (p.textContent ?? "").slice(0, 24), fg: rgb(getComputedStyle(p).color), bg }));
      });
      expect(ratios.length).toBeGreaterThan(5);
      for (const r of ratios) expect(contrast(r.fg, r.bg), `${theme}: 「${r.text}」`).toBeGreaterThanOrEqual(4.5);
      await shot(page, `settings-390-${theme}.png`);
    }
  });
});

test.describe("権限が足りない人(スタッフ: LP の編集だけ許可・公開は不許可)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("画面は開けるが、見るだけ(入力・スイッチ・保存は押せない)。公開できる権限があれば、押せる", async ({ page }) => {
    const staffPassword = process.env.BROWSER_TEST_STAFF_PASSWORD;
    if (!staffPassword) throw new Error("npm run test:browser で動かしてください");
    const login = async () => {
      await page.context().clearCookies();
      await page.goto("/admin/login");
      await page.getByLabel("パスワード").fill(staffPassword);
      await page.getByRole("button", { name: "ログイン" }).click();
      await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));
    };
    await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: false });
    await login();
    await page.goto("/admin/settings/search");
    await expect(page.getByText("見るだけです")).toBeVisible();
    await expect(page.locator("[data-lp-seo-settings] fieldset")).toHaveAttribute("disabled", "");
    for (const n of ["indexable", "aiSearch", "aiTraining"]) await expect(sw(page, n)).toBeDisabled();
    await expect(page.getByRole("button", { name: "保存", exact: true })).toBeDisabled();
    await expect(page.getByLabel("サイト名")).toBeDisabled();
    await shot(page, "settings-1280-readonly.png");

    await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
    await page.goto("/admin/settings/search");
    await expect(page.getByText("見るだけです")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "保存", exact: true })).toBeEnabled();

    // 権限が無い人は、画面を開けない(設定の一覧へ戻る)
    await writeSetting("permissions", { staffCanEditLp: false, staffCanPublishLp: false });
    await page.goto("/admin/settings/search");
    await expect(page).toHaveURL(/\/admin(\/settings)?\/?$|\/admin\/[a-z-]+$/);
    await expect(page).not.toHaveURL(/\/settings\/search/);
  });
});

// ---- サイトのアイコン(ファビコン): 検索サービスが取れる URL を公開ページが指す ----
// 公開ページの <head> の icon・apple-touch-icon が指す URL が、(設定した・していない)×(独自ドメインあり・なし)の 4 通りで 200 の画像を返し、
// その URL が、同じ側の robots.txt の拒否に当たらない。独自ドメインは、LP_HOST を付けた 2 つめのサーバー(同じ DB・同じビルド)へ、x-forwarded-host を付けて確かめる
const LP_DOMAIN = "shop.example.test";
/** robots.txt の「User-agent: *」の拒否(Disallow)に、そのパスが当たるか(前方一致。空の Disallow は何も拒否しない) */
function robotsDisallows(robots: string, path: string): boolean {
  let inStar = false;
  let prevWasAgent = false;
  for (const raw of robots.split("\n")) {
    const line = raw.trim();
    const [k, ...rest] = line.split(":");
    const key = k.trim().toLowerCase();
    const val = rest.join(":").trim();
    if (key === "user-agent") {
      inStar = prevWasAgent ? inStar || val === "*" : val === "*";
      prevWasAgent = true;
      continue;
    }
    prevWasAgent = false;
    if (inStar && key === "disallow" && val && path.startsWith(val)) return true;
  }
  return false;
}

test.describe("アイコン: 公開ページが指す URL は、独自ドメインでも 200 で、robots.txt に拒否されない", () => {
  let lpServer: ChildProcess | null = null;
  let adminApi: APIRequestContext;
  let lpApi: APIRequestContext;
  const ICON = colorPng(200, 30, 60, 16);

  test.beforeAll(async () => {
    const port = Number(new URL(BASE()).port) + 1;
    const env = { ...process.env, TURSO_DATABASE_URL: `file:${process.env.BROWSER_TEST_DB}`, LP_HOST: LP_DOMAIN, VERCEL_ENV: "" };
    lpServer = spawn(process.execPath, [join(process.cwd(), "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "localhost"], { cwd: process.cwd(), env, stdio: ["ignore", "ignore", "inherit"] });
    const lpBase = `http://localhost:${port}`;
    let ready = false;
    for (let i = 0; i < 120 && !ready; i++) {
      try {
        ready = (await fetch(`${lpBase}/admin/login`, { headers: { "x-forwarded-host": "localhost" } })).ok;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    expect(ready, "独自ドメイン用のサーバーが起動した").toBe(true);
    adminApi = await pwRequest.newContext({ baseURL: BASE() });
    lpApi = await pwRequest.newContext({ baseURL: lpBase, extraHTTPHeaders: { "x-forwarded-host": LP_DOMAIN } });
  });
  test.afterAll(async () => {
    await adminApi?.dispose();
    await lpApi?.dispose();
    lpServer?.kill("SIGTERM");
    lpServer = null;
  });

  const linkHref = (html: string, rel: string): string[] =>
    [...html.matchAll(/<link\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((t) => new RegExp(`\\brel="${rel}"`).test(t))
      .map((t) => /\bhref="([^"]*)"/.exec(t)?.[1] ?? "");

  for (const customDomain of [false, true]) {
    for (const configured of [true, false]) {
      test(`${configured ? "アイコンを設定した" : "アイコンを設定していない"}・${customDomain ? "独自ドメイン" : "管理画面のドメイン"}`, async () => {
        const version = `2026-12-1${customDomain ? 1 : 0}T00:00:0${configured ? 1 : 0}.000Z`;
        if (configured) {
          await writeSetting("favicon", { data: ICON.toString("base64"), updatedAt: version });
          await writeSetting("favicon_version", version);
        } else {
          await restoreSetting("favicon", none());
          await restoreSetting("favicon_version", none());
        }
        const api = customDomain ? lpApi : adminApi;
        // 公開ページ・存在しないページ(404 の画面)のどちらも、同じアイコンを指す
        for (const path of ["/p9a-a", "/p9a-no-such-page"]) {
          const res = await api.get(path, { maxRedirects: 0 });
          expect(res.status(), path).toBe(path === "/p9a-a" ? 200 : 404);
          const html = await res.text();
          const icons = linkHref(html, "icon");
          const apple = linkHref(html, "apple-touch-icon");
          expect(icons, `${path}: icon が 1 つ以上`).not.toHaveLength(0);
          if (configured) expect(apple, `${path}: apple-touch-icon`).toHaveLength(1);
          const robots = await (await api.get("/robots.txt")).text();
          expect(robots).toContain("Disallow: /api/"); // 拒否は変えていない
          for (const href of [...icons, ...apple]) {
            expect(href, "管理画面用の /api/favicon を指さない").not.toContain("/api/");
            const u = new URL(href, "http://localhost");
            expect(u.origin, "同じ側(相対の URL)").toBe("http://localhost");
            const img = await api.get(u.pathname + u.search, { maxRedirects: 0 });
            expect(img.status(), `${path}: ${href}`).toBe(200);
            if (configured) {
              expect(href).toContain("/site-assets/icon/");
              expect(img.headers()["content-type"]).toBe("image/png");
              expect((await img.body()).equals(ICON), "設定した画像そのもの").toBe(true);
            } else {
              expect(href).toBe("/icon.svg");
              expect(img.headers()["content-type"]).toContain("image/svg+xml");
            }
            expect(robotsDisallows(robots, u.pathname), `${href} は robots.txt で拒否されない`).toBe(false);
          }
        }
        // 管理画面のアイコン(/api/favicon)は、いまのまま(消していない)。ここは拒否のまま
        if (!customDomain) {
          const r = await adminApi.get("/api/favicon", { maxRedirects: 0 });
          if (configured) expect(r.status()).toBe(200);
          else expect(r.status()).toBe(307); // 未設定は既定の /icon.svg へ
          expect(robotsDisallows(await (await adminApi.get("/robots.txt")).text(), "/api/favicon")).toBe(true);
        }
      });
    }
  }

  test("古い版の URL は、画像は返すが長く持たせない。今の版の URL は長く持たせる。設定していないとき、余計な値は返さない", async () => {
    const v = "2026-12-20T00:00:00.000Z";
    await writeSetting("favicon", { data: ICON.toString("base64"), updatedAt: v });
    await writeSetting("favicon_version", v);
    const now = await adminApi.get(`/site-assets/icon/${encodeURIComponent(v)}`, { maxRedirects: 0 });
    expect(now.headers()["cache-control"]).toContain("immutable");
    const old = await adminApi.get(`/site-assets/icon/${encodeURIComponent("2020-01-01T00:00:00.000Z")}`, { maxRedirects: 0 });
    expect(old.status()).toBe(200);
    expect(old.headers()["cache-control"]).toBe("no-cache");
    await restoreSetting("favicon", none());
    await restoreSetting("favicon_version", none());
    const gone = await adminApi.get(`/site-assets/icon/${encodeURIComponent(v)}`, { maxRedirects: 0 });
    expect(gone.status()).toBe(307);
    expect(gone.headers().location).toContain("/icon.svg");
  });
});

test.describe("共有のホーム用ページの控えと復元(始める前が公開済みでも未公開でも、終わりに同じ状態へ戻る)", () => {
  test("公開済み(版の履歴あり)・未公開(履歴なし)のどちらから始めても、変更したあとに戻すと同じ", async () => {
    const entry = await snapshotPage("input");
    const run = async (label: string, setup: () => Promise<void>) => {
      await setup();
      const before = await snapshotPage("input");
      // このテストがするのと同じ変更(公開・版の追加・下書きの書き換え・未公開へ)をして、控えから戻す
      await publishDirect("input");
      const c = await openDb();
      try {
        await c.execute({ sql: "insert into lp_page_versions (page_id, doc, actor, kind, created_at) values (?, ?, 'owner', 'publish', ?)", args: [before.row.id as number, JSON.stringify({ sections: [] }), new Date().toISOString()] });
        await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify({ sections: [] }), before.row.id as number] });
        await c.execute({ sql: "delete from lp_page_versions where page_id = ? and id = (select min(id) from lp_page_versions where page_id = ?)", args: [before.row.id as number, before.row.id as number] });
      } finally {
        c.close();
      }
      expect(await snapshotPage("input"), `${label}: 変更した状態は控えと違う`).not.toEqual(before);
      await restorePage("input", before);
      expect(await snapshotPage("input"), `${label}: 戻すと始める前と同じ`).toEqual(before);
    };
    await run("公開済み", async () => {
      await restorePage("input", entry);
      await publishDirect("input");
      const c = await openDb();
      try {
        await c.execute({ sql: "insert into lp_page_versions (page_id, doc, actor, kind, created_at) values (?, ?, 'owner', 'publish', ?)", args: [entry.row.id as number, JSON.stringify({ sections: [], seed: 1 }), new Date().toISOString()] });
      } finally {
        c.close();
      }
    });
    await run("未公開", async () => {
      const c = await openDb();
      try {
        await c.execute({ sql: "update lp_pages set published = null, published_at = null where id = ?", args: [entry.row.id as number] });
        await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [entry.row.id as number] });
      } finally {
        c.close();
      }
    });
    await restorePage("input", entry);
    expect(await snapshotPage("input")).toEqual(entry);
  });
});

// 後片付けの確かめ(修正 4)。準備が途中で落ちても、後片付けを通ると、ページ(下書き・公開版・日時・版の履歴)・素材・設定の全部が、始める前と同じ
test.describe("準備が失敗したあとの後片付け", () => {
  const nest = () => {
    const tag = Math.random().toString(36).slice(2, 8);
    return { a: `p9a-nest-${tag}-a`, menu: `p9a-nest-${tag}-menu`, draft: `p9a-nest-${tag}-draft` } satisfies Slugs;
  };
  test("同じ URL 名の既存のページがあると、準備は何も作らずに失敗し、後片付けのあとも全部同じ", async () => {
    const slugs = nest();
    const existingId = await plantExisting(slugs.menu); // 公開済み・版の履歴・素材つきの既存のページ
    const before = await dumpDb();
    const run = newRun();
    try {
      await expect(prepare(run, slugs)).rejects.toThrow(/すでにある/);
      expect(run.markerId, "目印も作っていない").toBe(0);
      expect(run.createdIds).toEqual([]);
      await cleanup(run); // 控えが取れていない状態でも、確認で失敗せず最後まで走る
      expect(await dumpDb(), "ページ・版の履歴・素材・設定の全部が、始める前と同じ").toBe(before);
    } finally {
      await dropCreated([existingId]);
    }
  });
  test("準備が作ったあとの最後で落ちても、後片付けのあと全部同じ(作ったページ・目印・ホームの公開・設定が戻る)", async () => {
    const before = await dumpDb();
    const run = newRun();
    await expect(prepare(run, nest(), { failAtEnd: true })).rejects.toThrow(/確かめ用/);
    expect(await dumpDb(), "準備は実際に途中まで進んでいる").not.toBe(before);
    await cleanup(run);
    expect(await dumpDb(), "ページ・版の履歴・素材・設定の全部が、始める前と同じ").toBe(before);
  });
  test("後片付けの途中の確認が失敗しても、削除・ホームの復元・設定の復元は最後まで走り、そのあとで失敗を報告する", async () => {
    const before = await dumpDb();
    const run = newRun();
    await prepare(run, nest());
    expect(await dumpDb()).not.toBe(before);
    run.othersBefore = "[]"; // 「既存のページの確認」を、わざと失敗させる
    await expect(cleanup(run)).rejects.toThrow(/既存のページの確認/);
    expect(await dumpDb(), "確認が失敗しても、全部戻っている").toBe(before);
  });
});

// 最後に置く。ここまでのテストで、同じ文字(p9a-)で始まる既存のページ(目印)が、1 字も変わらず残っている
test("同じ文字で始まる既存のページは、テストの前後で変わらない", async () => {
  expect(R.markerId, "目印のページを置いた").toBeGreaterThan(0);
  const now = await othersSnapshot(R);
  expect(now, "p9a- で始まる既存のページが、始める前と 1 字も変わらない").toBe(R.othersBefore);
  expect(now).toContain(R.markerSlug);
});
