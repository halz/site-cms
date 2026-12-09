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
import { LP_SECTIONS, type LpSection, type LpSectionType, newSection } from "@/lp/core/doc";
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
/**
 * styleAll の下書きのセクションを、数字・太字・番号を確かめるための種類(全部のデザイン案)に入れ替える。
 * styleAll(全種類)は、セクション数の上限で、あとのほうの種類(よくある質問・アクセス・基本情報・お知らせなど)が切れてしまうため
 */
const SAMPLE_TYPES: LpSectionType[] = ["concept", "stats", "reasons", "price", "flow", "faq", "access", "info", "news"];
async function useSampleSections(opts: { boldBody?: string } = {}) {
  const sections: LpSection[] = [];
  for (const type of SAMPLE_TYPES) {
    for (const v of LP_SECTIONS[type].variants) {
      const sec = newSection(type, `x-${type}-${v.id}`) as LpSection;
      sec.variant = v.id;
      const props = sec.props as Record<string, unknown>;
      if (type === "concept" && opts.boldBody) props.body = opts.boldBody;
      // 時刻・電話・日付の数字が出るように: 基本情報の電話の行・日付つきのお知らせ(日付の古いものを隠さない)
      if (type === "info") props.rows = [{ label: "電話", value: "03-1234-5678", kind: "tel" }, { label: "駐車場", value: "あり", kind: "text" }];
      if (type === "news") {
        props.staleDays = 0;
        props.items = [{ date: "2026-12-01", title: "年末年始の営業について", body: "営業時間は 10:00〜19:00 です。", tag: "", url: "", image: null }];
      }
      sections.push(sec);
    }
  }
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.styleAll] });
  const doc = JSON.parse(String(r.rows[0].draft)) as { sections: unknown[] };
  doc.sections = sections;
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID.styleAll] });
  c.close();
}
/** ヘッダーを「いつも」出し、電話の番号を出す(ヘッダーの電話の数字を実描画で確かめる)。共通のヘッダー設定(lp-site)が残っていると、ページのヘッダーが使われないので消す */
let shopBefore: string | null | undefined;
async function useHeaderPhone() {
  const c = await openDb();
  // 電話の番号はお店の設定(settings の shop)から来る。テスト用の DB なので、番号を入れる(終わったら元に戻す: restoreShop)
  const shop = await c.execute("select value from settings where key = 'shop'");
  if (shopBefore === undefined) shopBefore = shop.rows.length ? String(shop.rows[0].value) : null;
  const value = JSON.stringify({ ...(shop.rows.length ? (JSON.parse(String(shop.rows[0].value)) as object) : {}), shopPhone: "03-1234-5678" });
  await c.execute({ sql: "insert into settings (key, value) values ('shop', ?) on conflict(key) do update set value = excluded.value", args: [value] });
  await c.execute("delete from settings where key = 'lp-site'");
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.styleAll] });
  const doc = JSON.parse(String(r.rows[0].draft)) as { header: Record<string, unknown> };
  doc.header = { ...doc.header, enabled: true, show: "always", phone: true };
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID.styleAll] });
  c.close();
}
async function restoreShop() {
  if (shopBefore === undefined) return;
  const c = await openDb();
  if (shopBefore === null) await c.execute("delete from settings where key = 'shop'");
  else await c.execute({ sql: "update settings set value = ? where key = 'shop'", args: [shopBefore] });
  c.close();
  shopBefore = undefined;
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
/** font-family の文字列の引用符の違い(計算後の値は、名前に空白がなければ引用符を外す)をそろえる */
const fam = (f: string) => f.replace(/["']/g, "");
test.afterAll(async () => {
  await restoreShop();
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

/** 次の描画を 2 回待つ(固定の時間は使わない。ずれの記録が出そろう) */
const frames = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

// 入れ替わりのずれ(CLS)を、入れ替わる前後を分けて測る:
//   1. フォントのファイルの応答を止めておく(CSS は通す)。文字が端末の書体で描かれ、フォントが「読み込み中」のままであることを確かめてから、測り始める。
//      測り始める前に Web フォントで描かれていたら、テストを失敗させる(入れ替わりを測れていないため)
//   2. 応答を流す。全部のフォントが読み込まれ、見出しが Web フォントで描かれたあとのずれを足す(= 入れ替わりで起きたずれ)
// ずれの記録は PerformanceObserver の takeRecords() で、その場で取り出す(配られるのを待たない)
// しきい値 0.005: 実測(全部の種類のページ。5 スタイル × 幅 1100・390)は 0.0004〜0.0012(Code reviewer・QA の別の測り方でも 0.0004〜0.0019)。
//   実測の約 4 倍の余裕を見て 0.005。Google の「良い」の基準(0.1)よりずっと厳しいが、フォントの入れ替わりだけなら、折り返しが変わらないかぎり 0.00x にとどまる。
//   0.005 を超えたら、見出し・本文の行の折り返しや高さが変わっている(端末の書体と字幅が合っていない)と見て、調べる
const CLS_SWAP_MAX = 0.005;
test.describe("フォントが届いて入れ替わるときの、レイアウトのずれ(CLS)", () => {
  for (const style of LP_STYLE_IDS) {
    for (const width of [1100, 390]) {
      test(`${style} × 幅 ${width}: 端末の書体で描かれたあと、フォントの応答を流して入れ替わるときのずれ`, async ({ page }) => {
        test.setTimeout(60_000);
        await resetPage("styleAll");
        await setTheme({ style, color: { kind: "style" }, font: "style" });
        const slug = `t-fonts-cls-${style}-${width}`;
        await publishAs(slug);
        try {
          await page.setViewportSize({ width, height: 900 });
          let release!: () => void;
          const gate = new Promise<void>((r) => (release = r));
          let held = 0;
          await page.route("**/site-assets/fonts/v1/**", async (route) => {
            held++;
            await gate;
            await route.fallback();
          });
          await page.addInitScript(() => {
            const w = window as unknown as { __cls: number; __po: PerformanceObserver; __flush: () => number };
            w.__cls = 0;
            const add = (es: PerformanceEntryList) => {
              for (const e of es as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
            };
            w.__po = new PerformanceObserver((list) => add(list.getEntries()));
            w.__po.observe({ type: "layout-shift", buffered: true });
            w.__flush = () => {
              add(w.__po.takeRecords());
              return w.__cls;
            };
          });
          await page.goto(`/${slug}`, { waitUntil: "domcontentloaded" });
          await expect(root(page)).toHaveAttribute("data-lp-style", style);
          const h2 = page.locator("[data-lp-root] h2").first();
          await expect(h2).toBeVisible();
          await frames(page);
          // 測り始める前の確認: 端末の書体で描かれている(Web フォントではない)。フォントは読み込み中のまま
          const early = await platformFonts(page, "[data-lp-root] h2");
          expect(early.some((f) => f.custom), `測り始める前に Web フォントで描かれている(入れ替わりを測れない): ${JSON.stringify(early)}`).toBe(false);
          const states = await page.evaluate((fams) => [...document.fonts].filter((f) => fams.includes(f.family.replace(/^["']|["']$/g, ""))).map((f) => f.status), ALL_FAMILIES);
          expect(states.includes("loaded"), `測り始める前に読み込み済みのフォントがある: ${states.join(",")}`).toBe(false);
          expect(states.includes("loading"), "フォントが読み込み中になっていない").toBe(true);
          expect(held, "止めたフォントの要求がある").toBeGreaterThan(0);
          const before = await page.evaluate(() => (window as unknown as { __flush: () => number }).__flush());

          release();
          await page.evaluate(() => document.fonts.ready);
          await expect.poll(async () => (await platformFonts(page, "[data-lp-root] h2")).some((f) => f.custom && f.name.startsWith(LP_STYLES[style].web.head))).toBe(true);
          await frames(page);
          const after = await page.evaluate(() => (window as unknown as { __flush: () => number }).__flush());
          const swap = after - before;
          REPORT.push(`cls\t${style}\t${width}\tbefore-swap=${before.toFixed(4)}\ttotal=${after.toFixed(4)}\tswap=${swap.toFixed(4)}\theld=${held}`);
          expect(swap, "入れ替わるときのずれ").toBeLessThan(CLS_SWAP_MAX);
        } finally {
          await restoreSlug();
        }
      });
    }
  }
});

// 本文中の太字・行の名前が、5 スタイルとも太字に見える(実描画: 計算後の太さ・font-synthesis-weight・描いた書体)
// Web フォントで描く役割(見出し・項目の見出し・ボタン・英字ラベル・価格・番号)は、足りない太さをブラウザーが作らない(font-synthesis-weight: none)。
// 端末の書体で描く本文は、作ってよい(auto)。ポップの本文は、読み込んだ Zen Maru Gothic で、本文中の太字は読み込み済みの 700
test.describe("太字が太字に見える(本文中の太字・行の名前)", () => {
  const BOLD_BODY = "本文の中の **太字の文字** です。ご予約はお電話から **お早めに** どうぞ。";
  const strongWeight = (style: LpStyleId) => LP_STYLES[style].weight.strong;
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 本文の太字・行の名前は太字(合成を止めない)。見出し・ボタン・ラベルは合成しない`, async ({ page }) => {
      test.setTimeout(60_000);
      await resetPage("styleAll");
      await setTheme({ style, color: { kind: "style" }, font: "style" });
      await useSampleSections({ boldBody: BOLD_BODY });
      await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`, { waitUntil: "networkidle" });
      await expect(root(page)).toHaveAttribute("data-lp-webfont", "");
      await page.evaluate(() => document.fonts.ready);

      const read = (sel: string) =>
        page.locator(sel).evaluateAll((els) =>
          els.slice(0, 40).map((el) => {
            const cs = getComputedStyle(el);
            return { weight: Number(cs.fontWeight), synth: cs.getPropertyValue("font-synthesis-weight"), text: (el.textContent ?? "").trim().slice(0, 12) };
          }),
        );
      // 本文中の太字
      const strong = await read("[data-lp-root] .lp-body strong");
      expect(strong.length, "本文中の太字がある").toBeGreaterThan(0);
      for (const x of strong) {
        expect(x.weight, `太字 ${x.text}`).toBe(strongWeight(style));
        expect(x.synth, `太字 ${x.text}: 合成を止めない`).toBe("auto");
      }
      // 行の名前・問い・お知らせの題・ラベル(料金のメニュー名・数字のラベル・よくある質問の問いなど)
      const names = await read("[data-lp-root] .lp-strong");
      expect(names.length, "行の名前がある").toBeGreaterThan(5);
      for (const x of names) {
        expect(x.weight, `行の名前 ${x.text}`).toBe(strongWeight(style));
        expect(x.synth, `行の名前 ${x.text}: 合成を止めない`).toBe("auto");
      }
      // Web フォントで描く役割は、合成しない
      for (const sel of ["[data-lp-root] h1", "[data-lp-root] h2", "[data-lp-root] .lp-h3", "[data-lp-root] [data-lp-k~='btn']", "[data-lp-root] .lp-latin", "[data-lp-root] .lp-eyebrow"]) {
        const xs = await read(sel);
        for (const x of xs) expect(x.synth, `${sel} ${x.text}`).toBe("none");
      }
      // 描いた書体: ポップの本文は Zen Maru Gothic(読み込み済み)で、太字も同じ書体の 700。力強いは Noto Sans JP。ほかは端末の書体(Web フォントではない)
      const bodyWeb = LP_WEB_PLAN[style].body ? LP_STYLES[style].web.body : null;
      for (const sel of ["[data-lp-root] .lp-body strong", "[data-lp-root] .lp-strong", "[data-lp-root] .lp-body"]) {
        const used = await platformFonts(page, sel);
        if (bodyWeb) expect(used.some((f) => f.custom && f.name.startsWith(bodyWeb)), `${sel}: ${JSON.stringify(used)}`).toBe(true);
        else expect(used.some((f) => f.custom), `${sel}: ${JSON.stringify(used)}`).toBe(false);
      }
      if (style === "pop") {
        // 読み込み済みの Zen Maru Gothic は 500(本文)と 700(見出し・本文中の太字)
        const weights = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded" && f.family.includes("Zen Maru Gothic")).map((f) => f.weight));
        expect([...new Set(weights)].sort()).toEqual(["500", "700"]);
      }
    });
  }
});

// 数字・番号の読みやすさ(ナチュラル・和。英字の書体が Cormorant Garamond): 時刻・電話・日付は本文の書体、英字ラベル・番号は大きく、価格・番号は並び数字
test.describe("数字・番号の読みやすさ(Cormorant Garamond)", () => {
  const props = (sel: string) =>
    (page: Page) =>
      page.locator(sel).evaluateAll((els) =>
        els.slice(0, 30).map((el) => {
          const cs = getComputedStyle(el);
          return { family: cs.fontFamily, size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), nums: cs.fontVariantNumeric, w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight, text: (el.textContent ?? "").trim().slice(0, 10) };
        }),
      );
  async function open(page: Page, style: LpStyleId, font: "style" | "sans") {
    await resetPage("styleAll");
    await setTheme({ style, color: { kind: "style" }, font });
    await useSampleSections();
    await useHeaderPhone();
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`, { waitUntil: "networkidle" });
    await expect(root(page)).toHaveAttribute("data-lp-style", style);
    await page.evaluate(() => document.fonts.ready);
  }

  test("並び数字(lining-nums)は、配られているファイルで効く(古い形の数字と幅が違う)", async ({ page }) => {
    await open(page, "natural", "style");
    await page.evaluate(() => document.fonts.load('500 20px "Cormorant Garamond"', "0123456789"));
    const w = await page.evaluate(() => {
      const host = document.querySelector("[data-lp-root]")!;
      const mk = (nums: string) => {
        const e = document.createElement("span");
        e.setAttribute("style", `font-family:"Cormorant Garamond";font-weight:500;font-size:40px;white-space:nowrap;position:absolute;font-variant-numeric:${nums}`);
        e.textContent = "10:00 0123456789";
        host.appendChild(e);
        const width = e.getBoundingClientRect().width;
        e.remove();
        return width;
      };
      return { old: mk("oldstyle-nums"), lining: mk("lining-nums") };
    });
    expect(w.lining, JSON.stringify(w)).toBeGreaterThan(w.old + 5);
  });

  for (const style of ["natural", "classic"] as const) {
    test(`${style}: 時刻・電話・日付は本文の書体(英字の書体にしない)。英字ラベル・番号・流れの丸(四角)は大きく。価格・番号は並び数字`, async ({ page }) => {
      await open(page, style, "style");
      const body = await page.locator("[data-lp-root]").evaluate((el) => getComputedStyle(el).getPropertyValue("--lp-font-body"));
      const times = await props("[data-lp-root] .lp-time")(page);
      expect(times.length, "時刻・電話・日付の数字がある").toBeGreaterThan(3);
      for (const t of times) {
        expect(t.family, `時刻・電話・日付 ${t.text}`).not.toContain("Cormorant");
        expect(fam(t.family)).toBe(fam(body));
        expect(t.nums).toContain("tabular-nums");
      }
      expect((await platformFonts(page, "[data-lp-root] .lp-time")).some((f) => f.name.includes("Cormorant"))).toBe(false);
      // ヘッダーの電話の数字も、本文の書体 + 桁をそろえる数字(実描画)
      const tel = await props("[data-lp-root] .lp-header-tel-num")(page);
      expect(tel.length, "ヘッダーの電話の数字がある").toBe(1);
      expect(fam(tel[0].family), "ヘッダーの電話").toBe(fam(body));
      expect(tel[0].nums).toContain("tabular-nums");
      expect((await platformFonts(page, "[data-lp-root] .lp-header-tel-num")).some((f) => f.name.includes("Cormorant"))).toBe(false);
      for (const e of await props("[data-lp-root] .lp-eyebrow")(page)) expect(e.size, `英字ラベル ${e.text}`).toBe(15);
      for (const e of await props("[data-lp-root] .lp-step")(page)) expect(e.size, `STEP・POINT ${e.text}`).toBe(15);
      const latin = await props("[data-lp-root] .lp-latin")(page);
      expect(latin.length).toBeGreaterThan(5);
      for (const e of [...latin, ...(await props("[data-lp-root] .lp-num")(page))]) expect(e.nums, `並び数字 ${e.text}`).toContain("lining-nums");
      const chips = await props("[data-lp-root] .size-10[data-lp-k~='chip'].lp-latin")(page);
      expect(chips.length, "流れの丸(四角)がある").toBeGreaterThan(0);
      for (const c of chips) {
        expect([c.w, c.h], `流れの番号 ${c.text}`).toEqual(style === "natural" ? [32, 32] : [34, 34]);
        expect(c.size).toBe(16);
      }
      const nums = await props("[data-lp-root] .lp-num")(page);
      expect(nums.length).toBeGreaterThan(0);
      if (style === "natural") for (const n of nums) expect([n.size, n.weight], `番号 ${n.text}`).toEqual([17, 500]);
      else for (const n of nums) expect([n.size, n.h, n.w], `和の番号の四角 ${n.text}`).toEqual([17, 34, 34]); // 理由カードの「01」は 17px(P5c 差し戻し)。枠は 34×34 のまま
    });

    test(`${style}: 書体を「ゴシック体」にした(Web フォントを読まない)ページの大きさは変わらない`, async ({ page }) => {
      await open(page, style, "sans");
      await expect(root(page)).not.toHaveAttribute("data-lp-webfont", /.*/);
      const label = style === "natural" ? 15 : 13; // ナチュラルは(ラベル 13 + 2)、和は 13(今までどおり)
      for (const e of await props("[data-lp-root] .lp-eyebrow")(page)) expect(e.size, `英字ラベル ${e.text}`).toBe(label);
      for (const c of await props("[data-lp-root] .size-10[data-lp-k~='chip'].lp-latin")(page)) expect([c.w, c.h], `流れの番号 ${c.text}`).toEqual([40, 40]);
      for (const e of await props("[data-lp-root] .lp-latin")(page)) expect(e.nums, `並び数字にしない ${e.text}`).not.toContain("lining-nums");
    });
  }

  // ミニマル(Jost 500)・ポップ(Jost 600)・力強い(Oswald 600)は、時刻・電話・日付・営業時間・ヘッダーの電話の数字を、前の版(90d56eb)と同じ英字の書体・太さのまま
  const LATIN_WEIGHT = { minimal: 500, pop: 600, bold: 600 } as const;
  const LATIN_FAMILY = { minimal: "Jost", pop: "Jost", bold: "Oswald" } as const;
  for (const style of ["minimal", "pop", "bold"] as const) {
    test(`${style}: 時刻・電話・日付・ヘッダーの電話の数字は、英字の書体(${LATIN_FAMILY[style]} ${LATIN_WEIGHT[style]})のまま。前の版と同じ書体・太さ・幅`, async ({ page }) => {
      await open(page, style, "style");
      const latin = await page.locator("[data-lp-root]").evaluate((el) => ({ family: getComputedStyle(el).getPropertyValue("--lp-font-latin"), weight: getComputedStyle(el).getPropertyValue("--lp-fw-latin").trim() }));
      expect(latin.weight).toBe(String(LATIN_WEIGHT[style]));
      for (const sel of ["[data-lp-root] .lp-time", "[data-lp-root] .lp-header-tel-num"]) {
        const xs = await props(sel)(page);
        expect(xs.length, `${sel} がある`).toBeGreaterThan(sel.includes("header") ? 0 : 3);
        for (const x of xs) {
          expect(fam(x.family), `${sel} ${x.text}`).toBe(fam(latin.family));
          expect(x.weight, `${sel} ${x.text} の太さ`).toBe(LATIN_WEIGHT[style]);
          expect(x.nums).toContain("tabular-nums");
        }
        // 実際に描いた書体は、読み込んだ英字の Web フォント
        const used = await platformFonts(page, sel);
        expect(used.some((f) => f.custom && f.name.startsWith(LATIN_FAMILY[style])), `${sel}: ${JSON.stringify(used)}`).toBe(true);
      }
      // 前の版(90d56eb)は、この数字の要素に英字の書体の役割(lp-latin)を付けていた。同じ要素を、その形(英字の書体・太さ)で描き直して、幅が同じことを確かめる
      const widths = await page.evaluate(() => {
        const out: { text: string; now: number; before: number }[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("[data-lp-root] .lp-time, [data-lp-root] .lp-header-tel-num")) {
          const clone = el.cloneNode(true) as HTMLElement;
          clone.classList.remove("lp-time");
          clone.style.fontFamily = "var(--lp-font-latin)";
          clone.style.fontWeight = "var(--lp-fw-latin)";
          clone.style.fontVariantNumeric = "tabular-nums";
          clone.style.position = "absolute";
          clone.style.whiteSpace = "nowrap";
          el.after(clone);
          out.push({ text: (el.textContent ?? "").trim().slice(0, 14), now: Math.round(el.getBoundingClientRect().width * 100) / 100, before: Math.round(clone.getBoundingClientRect().width * 100) / 100 });
          clone.remove();
        }
        return out;
      });
      expect(widths.length).toBeGreaterThan(3);
      for (const w of widths) expect(w.now, `幅 ${w.text}`).toBeCloseTo(w.before, 1);
      if (process.env.FONT_REPORT) REPORT.push(`${style} 時刻・電話: ${widths.map((w) => `${w.text}=${w.now}`).join(" ")}`);
    });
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
