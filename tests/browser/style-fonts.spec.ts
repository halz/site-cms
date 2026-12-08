// Web フォント(P5b)を、本物の Chromium で確かめる:
//  ・スタイルがあり書体が「スタイルの書体」のページ(公開・プレビュー・編集画面)は、そのスタイルのフォントだけを自分のサイトから読み込み、その書体で描く(5 スタイル × 幅 1100・390)
//  ・従来方式・書体がゴシック/明朝のページは、フォントの CSS もファイルも読み込まない(<link> も無い)
//  ・日本語のフォントは字を分割して配るので、そのページに要る分のファイルだけ読む(全部は読まない)
//  ・フォントのファイルが遅れても、文字は消えない(font-display: swap)。読み込めなくても端末標準の書体で読める
//  ・ライセンスの全文が決まった URL で開く。編集画面からリンクをたどれる
//  ・選択肢の組(スタイル・色の決め方・プリセット・余白の密度・書体)は、ラジオグループで、矢印キーで動く
// 外へは通信しない: ブラウザは localhost 以外への通信を止める(fixtures.ts の blocked)。ここでは、読み込んだフォントのファイルの数・大きさも集める(FONT_REPORT=1 で表示)
import { writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { LP_FONT_LICENSE_PATH, LP_WEB_FONT_BASE, LP_WEB_PLAN, lpWebFaceDir, lpWebFaces, lpWebFontCssHref } from "@/lp/core/fonts";
import { LP_STYLE_IDS, LP_STYLES, type LpStyleId } from "@/lp/core/style";
import { expect, openDb, openEditor, publishDirect, resetPage, test } from "./fixtures";
import { PAGE_ID, PAGE_SLUG } from "./docs";

type Theme = Record<string, unknown>;
async function setTheme(patch: Theme, kind: "styleAll" | "style" = "styleAll") {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID[kind]] });
  const doc = JSON.parse(String(r.rows[0].draft)) as { theme: Theme };
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify({ ...doc, theme: { ...doc.theme, ...patch } }), PAGE_ID[kind]] });
  c.close();
}
/** 公開ページは 60 秒キャッシュされるので、URL 名を毎回変えて(キャッシュに当たらない)公開する */
async function publishAs(slug: string) {
  await publishDirect("styleAll");
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set slug = ? where id = ?", args: [slug, PAGE_ID.styleAll] });
  c.close();
}
async function restoreSlug() {
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set slug = ? where id = ?", args: [PAGE_SLUG.styleAll, PAGE_ID.styleAll] });
  c.close();
}

type FontFile = { url: string; bytes: number };
/** フォント関連のリクエスト(CSS・ファイル)を集める。フォントのファイルの大きさは、返ってきた本体の大きさ */
function watchFonts(page: Page) {
  const css: string[] = [];
  const files: FontFile[] = [];
  const pending: Promise<void>[] = [];
  page.on("response", (res) => {
    const u = new URL(res.url());
    if (!u.pathname.startsWith(`${LP_WEB_FONT_BASE}/`)) return;
    if (u.pathname.endsWith(".css")) css.push(u.pathname);
    else if (u.pathname.endsWith(".woff2")) pending.push(res.body().then((b) => void files.push({ url: u.pathname, bytes: b.length })));
  });
  return {
    css,
    files,
    async settle() {
      await page.evaluate(() => document.fonts.ready);
      await Promise.all(pending);
    },
    total: () => files.reduce((n, f) => n + f.bytes, 0),
  };
}

const root = (page: Page) => page.locator("[data-lp-root]");
/** 読み込み済みのフォントの名前(document.fonts) */
const ALL_FAMILIES = [...new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]).map((f) => f.family)))];
async function loadedFamilies(page: Page): Promise<string[]> {
  const all = await page.evaluate(() => [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/^["']|["']$/g, "")))]);
  return all.filter((f) => ALL_FAMILIES.includes(f)).sort(); // 管理画面そのものの書体(Geist)は除く
}
const planFamilies = (style: LpStyleId) => [...new Set(lpWebFaces(LP_WEB_PLAN[style]).map((f) => f.family))].sort();
/** その要素の文字を、実際にどのフォントで描いたか(Chromium の CSS.getPlatformFontsForNode) */
async function platformFonts(page: Page, selector: string): Promise<{ name: string; custom: boolean }[]> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root: doc } = await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: doc.nodeId, selector });
    const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
    return fonts.map((f) => ({ name: f.familyName, custom: f.isCustomFont }));
  } finally {
    await cdp.detach();
  }
}

const REPORT: string[] = [];
test.afterAll(() => {
  if (process.env.FONT_REPORT) writeFileSync(process.env.FONT_REPORT, REPORT.join("\n") + "\n");
});

test.describe("スタイルのページは、そのスタイルのフォントだけを自分のサイトから読む", () => {
  for (const style of LP_STYLE_IDS) {
    for (const width of [1100, 390]) {
      test(`公開ページ ${style} × 幅 ${width}`, async ({ page }) => {
        test.setTimeout(60_000);
        await resetPage("styleAll");
        await setTheme({ style, color: { kind: "style" }, font: "style" });
        const slug = `t-fonts-${style}-${width}`;
        await publishAs(slug);
        try {
          await page.setViewportSize({ width, height: 900 });
          const w = watchFonts(page);
          const t0 = Date.now();
          await page.goto(`/${slug}`, { waitUntil: "networkidle" });
          await expect(root(page)).toHaveAttribute("data-lp-style", style);
          await w.settle();
          const ms = Date.now() - t0;

          // 読み込んだ CSS は、そのスタイルの 1 本だけ。<link> も 1 本だけ(ほかのスタイルの CSS は無い)
          expect(w.css).toEqual([lpWebFontCssHref(style)]);
          const links = await page.locator('link[rel="stylesheet"]').evaluateAll((els) => els.map((e) => new URL((e as HTMLLinkElement).href).pathname).filter((p) => p.includes("/site-assets/fonts/")));
          expect(links).toEqual([lpWebFontCssHref(style)]);

          // フォントのファイルは、そのスタイルのフォントのフォルダーだけ。日本語は、要る分だけ(1 本の全部ではない)
          const dirs = lpWebFaces(LP_WEB_PLAN[style]).map(lpWebFaceDir);
          expect(w.files.length).toBeGreaterThan(0);
          for (const f of w.files) expect(dirs.some((d) => f.url.startsWith(`${d}/`)), f.url).toBe(true);
          const allOfHead = LP_WEB_PLAN[style].head ? lpWebFaceDir(LP_WEB_PLAN[style].head!) : "";
          const headFiles = w.files.filter((f) => f.url.startsWith(`${allOfHead}/`)).length;
          expect(headFiles).toBeLessThan(40); // 1 本の日本語フォントは 120 ファイルほど。このページ(全部の種類)に要るのは一部
          // 読み込み済みのフォントは、このスタイルの名前だけ。見出し・英字のフォントを実際に使っている
          const loaded = await loadedFamilies(page);
          for (const fam of loaded) expect(planFamilies(style), fam).toContain(fam);
          expect(loaded).toContain(LP_STYLES[style].web.head);
          expect(loaded).toContain(LP_STYLES[style].web.latin);
          // 実際にその書体で描いている(見出し = 見出しの書体・カスタムフォント)
          const used = await platformFonts(page, "[data-lp-root] h2");
          expect(used.some((f) => f.custom && f.name.startsWith(LP_STYLES[style].web.head)), JSON.stringify(used)).toBe(true);
          // 本文: 本文のフォントを読む(読まない)と決めたスタイルのとおり
          const bodyUsed = await platformFonts(page, "[data-lp-root] .lp-body");
          const bodyWeb = LP_WEB_PLAN[style].body ? LP_STYLES[style].web.body : null;
          if (bodyWeb) expect(bodyUsed.some((f) => f.custom && f.name.startsWith(bodyWeb)), JSON.stringify(bodyUsed)).toBe(true);
          else expect(bodyUsed.some((f) => f.custom)).toBe(false);

          const kb = (n: number) => `${(n / 1024).toFixed(1)}KB`;
          REPORT.push(`${style}\t${width}\tfiles=${w.files.length}\ttransfer=${kb(w.total())}\tbytes=${w.total()}\tcss=${w.css.length}\tms=${ms}\tfamilies=${loaded.join("/")}`);
          expect(w.total(), "見本のページのフォント転送量は 1MB 以内").toBeLessThan(1024 * 1024);
        } finally {
          await restoreSlug();
        }
      });
    }
  }

  test("プレビューも同じ(別のスタイルの CSS・ファイルは読まない)", async ({ page }) => {
    await resetPage("styleAll");
    await setTheme({ style: "classic", color: { kind: "style" }, font: "style" });
    const w = watchFonts(page);
    await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`, { waitUntil: "networkidle" });
    await expect(root(page)).toHaveAttribute("data-lp-style", "classic");
    await w.settle();
    expect(w.css).toEqual([lpWebFontCssHref("classic")]);
    const loaded = await loadedFamilies(page);
    for (const fam of loaded) expect(planFamilies("classic"), fam).toContain(fam);
    await expect(root(page)).toHaveAttribute("data-lp-webfont", "");
  });
});

test.describe("Web フォントを使わないページは、何も読み込まない(HTML も変わらない)", () => {
  const cases: { name: string; theme: Theme }[] = [
    { name: "従来方式(スタイルなし)・ゴシック", theme: { style: undefined, color: undefined, density: undefined, font: "sans" } },
    { name: "従来方式(スタイルなし)・明朝", theme: { style: undefined, color: undefined, density: undefined, font: "serif" } },
    { name: "スタイルあり・書体 = ゴシック体", theme: { style: "bold", color: { kind: "style" }, font: "sans" } },
    { name: "スタイルあり・書体 = 明朝体", theme: { style: "natural", color: { kind: "style" }, font: "serif" } },
  ];
  for (const c of cases) {
    test(`公開ページ: ${c.name}`, async ({ page }) => {
      await resetPage("styleAll");
      await setTheme(c.theme);
      const slug = `t-fonts-none-${cases.indexOf(c)}`;
      await publishAs(slug);
      try {
        const w = watchFonts(page);
        await page.goto(`/${slug}`, { waitUntil: "networkidle" });
        await expect(root(page)).toBeVisible();
        await w.settle();
        expect(w.css).toEqual([]);
        expect(w.files).toEqual([]);
        expect(await page.locator('link[href*="/site-assets/fonts/"]').count()).toBe(0);
        await expect(root(page)).not.toHaveAttribute("data-lp-webfont", /.*/);
        expect(await loadedFamilies(page)).toEqual([]);
        const html = await page.content();
        expect(html).not.toContain("/site-assets/fonts/");
      } finally {
        await restoreSlug();
      }
    });
  }
});

test.describe("フォントが遅い・読み込めないときも、文字は読める", () => {
  test("ファイルが遅れても、文字は端末の書体で先に出る(消えない)。届いたら入れ替わる", async ({ page }) => {
    await resetPage("styleAll");
    await setTheme({ style: "natural", color: { kind: "style" }, font: "style" });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route("**/site-assets/fonts/v1/**", async (route) => {
      await gate;
      await route.fallback();
    });
    await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`, { waitUntil: "domcontentloaded" });
    await expect(root(page)).toHaveAttribute("data-lp-style", "natural");
    // ファイルはまだ届いていないが、見出しの文字は見えている(font-display: swap。透明にして待たない)
    const h2 = page.locator("[data-lp-root] h2").first();
    await expect(h2).toBeVisible();
    expect(await h2.evaluate((el) => el.textContent?.trim().length ?? 0)).toBeGreaterThan(0);
    const early = await platformFonts(page, "[data-lp-root] h2");
    expect(early.some((f) => f.custom), "まだ Web フォントは届いていない").toBe(false);
    const display = await page.evaluate(async () => {
      const r = await fetch("/site-assets/fonts/v1-natural.css");
      return (await r.text()).match(/font-display:\s*(\w+)/g)?.every((x) => x.endsWith("swap")) ?? false;
    });
    expect(display).toBe(true);
    release();
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom && f.name.startsWith(LP_STYLES.natural.web.head))).toBe(true);
  });

  test("ファイルが読み込めなくても、端末の書体で表示される(欠けた字・空白にならない)", async ({ page }) => {
    await resetPage("styleAll");
    await setTheme({ style: "classic", color: { kind: "style" }, font: "style" });
    await page.route("**/site-assets/fonts/v1/**", (route) => route.abort());
    await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`, { waitUntil: "networkidle" });
    const h2 = page.locator("[data-lp-root] h2").first();
    await expect(h2).toBeVisible();
    const used = await platformFonts(page, "[data-lp-root] h2");
    expect(used.length).toBeGreaterThan(0);
    expect(used.some((f) => f.custom)).toBe(false);
    const box = await h2.boundingBox();
    expect(box && box.width > 20 && box.height > 10).toBe(true);
  });
});

test.describe("フォントが遅れて届いても、レイアウトのずれ(CLS)が小さい", () => {
  for (const style of LP_STYLE_IDS) {
    for (const width of [1100, 390]) {
      test(`${style} × 幅 ${width}: フォントを 1 秒遅らせて、端末の書体 → Web フォントに入れ替わるときのずれ`, async ({ page }) => {
        test.setTimeout(60_000);
        await resetPage("styleAll");
        await setTheme({ style, color: { kind: "style" }, font: "style" });
        const slug = `t-fonts-cls-${style}-${width}`;
        await publishAs(slug);
        try {
          await page.setViewportSize({ width, height: 900 });
          await page.route("**/site-assets/fonts/v1/**", async (route) => {
            await new Promise((r) => setTimeout(r, 1000));
            await route.fallback();
          });
          await page.addInitScript(() => {
            (window as unknown as { __cls: number }).__cls = 0;
            new PerformanceObserver((list) => {
              for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
            }).observe({ type: "layout-shift", buffered: true });
          });
          await page.goto(`/${slug}`, { waitUntil: "load" });
          await expect(root(page)).toHaveAttribute("data-lp-style", style);
          await page.waitForTimeout(300);
          const before = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
          await page.evaluate(() => document.fonts.ready);
          await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom), { timeout: 15_000 }).toBe(true);
          await page.waitForTimeout(500);
          const after = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
          REPORT.push(`cls\t${style}\t${width}\tbefore-swap=${before.toFixed(4)}\ttotal=${after.toFixed(4)}\tswap=${(after - before).toFixed(4)}`);
          expect(after - before, "入れ替わるときのずれ").toBeLessThan(0.01);
        } finally {
          await restoreSlug();
        }
      });
    }
  }
});

test.describe("ライセンス", () => {
  test("全文が決まった URL で開く(各フォントの著作権表示 + OFL 1.1)。フォントのファイルは長くキャッシュできる", async ({ request }) => {
    const r = await request.get(LP_FONT_LICENSE_PATH);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("text/plain");
    expect(r.headers()["content-type"]).toContain("utf-8");
    const text = await r.text();
    const fams = new Set(LP_STYLE_IDS.flatMap((s) => planFamilies(s)));
    for (const f of fams) expect(text, f).toContain(f);
    expect(text).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect((text.match(/SIL OPEN FONT LICENSE Version 1\.1/g) ?? []).length).toBeGreaterThanOrEqual(fams.size);
    expect(text).toMatch(/Copyright/);
    expect(text).toContain("https://github.com/google/fonts");
    for (const url of [lpWebFontCssHref("pop"), `${lpWebFaceDir(LP_WEB_PLAN.pop.head!)}/0.woff2`]) {
      const f = await request.get(url);
      expect(f.status(), url).toBe(200);
      expect(f.headers()["cache-control"], url).toContain("immutable");
    }
  });

  test("編集画面の書体の欄から、ライセンスのページをたどれる(別のタブ)", async ({ page, context }) => {
    await resetPage("style");
    await openEditor(page, "style");
    const link = page.locator("[data-font-license]");
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", LP_FONT_LICENSE_PATH);
    await expect(link).toHaveAttribute("target", "_blank");
    const [tab] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await tab.waitForLoadState();
    expect(new URL(tab.url()).pathname).toBe(LP_FONT_LICENSE_PATH);
    await expect(tab.locator("body")).toContainText("SIL OPEN FONT LICENSE");
    await tab.close();
  });

  test("公開ページのフッターには、既定では出さない", async ({ page }) => {
    await resetPage("styleAll");
    await setTheme({ style: "natural", color: { kind: "style" }, font: "style" });
    await publishAs("t-fonts-footer");
    try {
      await page.goto("/t-fonts-footer");
      await expect(root(page)).toBeVisible();
      expect(await page.locator(`a[href*="${LP_FONT_LICENSE_PATH}"]`).count()).toBe(0);
    } finally {
      await restoreSlug();
    }
  });
});

test.describe("編集画面: スタイル・書体を切り替えると、すぐそのフォントで描く", () => {
  test.beforeEach(async ({ page }) => {
    await resetPage("style");
    await openEditor(page, "style");
  });

  test("スタイルを替える → 新しいスタイルのフォント。書体をゴシック体にする → Web フォントは使わない", async ({ page }) => {
    // 最初はナチュラル(新しい空のページの既定)= 明朝の見出し
    await expect(root(page)).toHaveAttribute("data-lp-webfont", "");
    await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom && f.name.startsWith(LP_STYLES.natural.web.head))).toBe(true);
    // ボールド → Noto Sans JP(見出し・本文)
    await page.locator('[data-style-option="bold"]').click();
    await expect(root(page)).toHaveAttribute("data-lp-style", "bold");
    await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom && f.name.startsWith("Noto Sans JP"))).toBe(true);
    // ポップ → 丸ゴシック
    await page.locator('[data-style-option="pop"]').click();
    await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom && f.name.startsWith("Zen Maru Gothic"))).toBe(true);
    // 書体を「ゴシック体」にする → 端末の書体(Web フォントの属性も外れる)
    await page.locator('[data-font="sans"]').click();
    await expect(root(page)).not.toHaveAttribute("data-lp-webfont", /.*/);
    await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom)).toBe(false);
    // 「スタイルの書体」へ戻す
    await page.locator('[data-font="style"]').click();
    await expect(root(page)).toHaveAttribute("data-lp-webfont", "");
    await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom && f.name.startsWith("Zen Maru Gothic"))).toBe(true);
    // 「これまでの見た目」(従来方式)へ戻すと、Web フォントは使わない
    await page.locator('[data-style-option="legacy"]').click();
    await expect(root(page)).not.toHaveAttribute("data-lp-style", /.+/);
    await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom)).toBe(false);
  });

  test("スタイルの小さな見本は、パネルを開いただけでは、どのスタイルのフォントも読み込まない(端末の書体)", async ({ page }) => {
    // 編集画面を開いた時点で読んだフォントのファイルは、いま選んでいるスタイル(ナチュラル)の分だけ
    const loaded = await loadedFamilies(page);
    for (const fam of loaded) expect(planFamilies("natural"), fam).toContain(fam);
  });
});

// ---- 選択肢の組: ラジオグループ(矢印キー) ----

test.describe("選択肢の組は、ラジオグループ(矢印キーで動く)", () => {
  test.beforeEach(async ({ page }) => {
    await resetPage("style");
    await openEditor(page, "style");
  });
  const checked = (page: Page, label: string) => page.getByRole("radiogroup", { name: label }).getByRole("radio", { checked: true });

  test("スタイル: Tab で入るのは選んでいる 1 つだけ。→ ↓ で次、← ↑ で前、Home・End、端で回る。動かすとすぐ選ぶ", async ({ page }) => {
    const group = page.getByRole("radiogroup", { name: "スタイル" });
    await expect(group.getByRole("radio")).toHaveCount(LP_STYLE_IDS.length + 1);
    await expect(group.locator('[tabindex="0"]')).toHaveCount(1);
    await expect(group.locator('[data-style-option="natural"]')).toHaveAttribute("tabindex", "0");
    await expect(group.locator('[data-style-option="minimal"]')).toHaveAttribute("tabindex", "-1");
    await expect(checked(page, "スタイル")).toHaveAttribute("data-style-option", "natural");

    await group.locator('[data-style-option="natural"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(root(page)).toHaveAttribute("data-lp-style", "pop");
    await expect(checked(page, "スタイル")).toHaveAttribute("data-style-option", "pop");
    await expect(group.locator('[data-style-option="pop"]')).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(root(page)).toHaveAttribute("data-lp-style", "classic");
    await page.keyboard.press("ArrowLeft");
    await expect(root(page)).toHaveAttribute("data-lp-style", "pop");
    await page.keyboard.press("ArrowUp");
    await expect(root(page)).toHaveAttribute("data-lp-style", "natural");
    await page.keyboard.press("Home");
    await expect(root(page)).toHaveAttribute("data-lp-style", "minimal");
    await page.keyboard.press("ArrowLeft"); // 先頭の前 = 末尾(これまでの見た目)
    await expect(group.locator('[data-style-option="legacy"]')).toBeFocused();
    await expect(root(page)).not.toHaveAttribute("data-lp-style", /.+/);
    await expect(checked(page, "スタイル")).toHaveAttribute("data-style-option", "legacy");
    await page.keyboard.press("ArrowRight"); // 末尾の次 = 先頭
    await expect(root(page)).toHaveAttribute("data-lp-style", "minimal");
    await page.keyboard.press("End");
    await expect(group.locator('[data-style-option="legacy"]')).toBeFocused();
    // Tab で組を出る(組の中の別の選択肢には止まらない)
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest('[role="radiogroup"]')?.getAttribute("aria-label"))).not.toBe("スタイル");
  });

  test("色の決め方・プリセット・余白の密度・書体も同じ", async ({ page }) => {
    // 色の決め方: スタイルの色 → (→) プリセット → (→) お店の色
    await page.locator('[data-color-kind="style"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(checked(page, "色の決め方")).toHaveAttribute("data-color-kind", "preset");
    await expect(page.locator('[data-preset="linen"]')).toBeVisible();
    // プリセット: 先頭の選びは、スタイルの標準色(ナチュラル = リネン)
    const presets = page.getByRole("radiogroup", { name: "プリセットの配色" });
    await expect(presets.getByRole("radio")).toHaveCount(8);
    await expect(checked(page, "プリセットの配色")).toHaveAttribute("data-preset", "linen");
    await presets.locator('[data-preset="linen"]').focus();
    await page.keyboard.press("ArrowDown");
    const next = await checked(page, "プリセットの配色").getAttribute("data-preset");
    expect(next).not.toBe("linen");
    await expect(presets.locator(`[data-preset="${next}"]`)).toBeFocused();
    await page.locator('[data-color-kind="preset"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(checked(page, "色の決め方")).toHaveAttribute("data-color-kind", "brand");
    await expect(page.locator("[data-brand-color]")).toBeVisible();

    // 余白の密度
    const cur = await checked(page, "余白の密度").getAttribute("data-density");
    expect(cur).toBe(LP_STYLES.natural.density);
    await page.locator(`[data-density="${cur}"]`).focus();
    await page.keyboard.press("ArrowRight");
    await expect(checked(page, "余白の密度")).toHaveAttribute("data-density", "airy");
    await expect(root(page)).toHaveAttribute("data-lp-density", "airy");
    await page.keyboard.press("Home");
    await expect(root(page)).toHaveAttribute("data-lp-density", "tight");

    // 書体: スタイルの書体 → ゴシック体 → 明朝体 → (回る)スタイルの書体
    await page.locator('[data-font="style"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(checked(page, "書体")).toHaveAttribute("data-font", "sans");
    await expect(root(page)).not.toHaveAttribute("data-lp-webfont", /.*/);
    await page.keyboard.press("ArrowRight");
    await expect(checked(page, "書体")).toHaveAttribute("data-font", "serif");
    await page.keyboard.press("ArrowRight");
    await expect(checked(page, "書体")).toHaveAttribute("data-font", "style");
    await expect(root(page)).toHaveAttribute("data-lp-webfont", "");
  });

  test("これまでの見た目: 配色・書体の組も、矢印キーで動く", async ({ page }) => {
    await page.locator('[data-style-option="legacy"]').click();
    const pal = page.getByRole("radiogroup", { name: "配色" });
    await expect(pal.getByRole("radio", { checked: true })).toHaveCount(1);
    await pal.getByRole("radio", { checked: true }).focus();
    const before = await pal.getByRole("radio", { checked: true }).innerText();
    await page.keyboard.press("ArrowDown");
    expect(await pal.getByRole("radio", { checked: true }).innerText()).not.toBe(before);
    const fonts = page.getByRole("radiogroup", { name: "書体" });
    await expect(fonts.getByRole("radio")).toHaveCount(2);
    await fonts.getByRole("radio", { checked: true }).focus();
    const f0 = await fonts.getByRole("radio", { checked: true }).innerText();
    await page.keyboard.press("ArrowRight");
    expect(await fonts.getByRole("radio", { checked: true }).innerText()).not.toBe(f0);
  });
});

test.describe("編集画面: スタイルを替えても、前のスタイルのフォントの CSS は残らない", () => {
  test("スタイルを替えるたびに、<link> は今のスタイルの 1 本だけ。従来方式へ戻すと 0 本", async ({ page }) => {
    await resetPage("style");
    await openEditor(page, "style");
    const links = () => page.evaluate(() => [...document.querySelectorAll('link[href*="/site-assets/fonts/"]')].map((l) => new URL((l as HTMLLinkElement).href).pathname));
    expect(await links()).toEqual([lpWebFontCssHref("natural")]);
    for (const style of ["bold", "pop", "classic"] as const) {
      await page.locator(`[data-style-option="${style}"]`).click();
      await expect.poll(links).toEqual([lpWebFontCssHref(style)]);
    }
    await page.locator('[data-font="sans"]').click();
    await expect.poll(links).toEqual([]);
    await page.locator('[data-font="style"]').click();
    await expect.poll(links).toEqual([lpWebFontCssHref("classic")]);
    await page.locator('[data-style-option="legacy"]').click();
    await expect.poll(links).toEqual([]);
  });
});

test.describe("ログインしていない訪問者", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("公開ページのフォント(CSS・ファイル)とライセンスは、ログインなしで開く", async ({ page }) => {
    await resetPage("styleAll");
    await setTheme({ style: "pop", color: { kind: "style" }, font: "style" });
    await publishAs("t-fonts-visitor");
    try {
      const statuses: number[] = [];
      page.on("response", (res) => {
        if (new URL(res.url()).pathname.startsWith(`${LP_WEB_FONT_BASE}/`)) statuses.push(res.status());
      });
      await page.goto("/t-fonts-visitor", { waitUntil: "networkidle" });
      await expect(root(page)).toHaveAttribute("data-lp-style", "pop");
      expect(page.url()).not.toContain("/admin/login");
      expect(statuses.length).toBeGreaterThan(2);
      expect(statuses.every((s) => s === 200), statuses.join(",")).toBe(true);
      const used = await platformFonts(page, "[data-lp-root] h2");
      expect(used.some((f) => f.custom && f.name.startsWith("Zen Maru Gothic"))).toBe(true);
      const lic = await page.request.get(LP_FONT_LICENSE_PATH, { maxRedirects: 0 });
      expect(lic.status()).toBe(200);
      expect(await lic.text()).toContain("Zen Maru Gothic");
    } finally {
      await restoreSlug();
    }
  });
});
