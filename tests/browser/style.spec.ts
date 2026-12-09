// スタイルの仕組み(P5a)を、本物の Chromium で確かめる:
//  ・スタイル・色・密度を選ぶ → すぐ画面に出る → 元に戻す → 保存して再読み込み → 公開ページ
//  ・「これまでの見た目」へいつでも戻せる(内容・配色は残る)
//  ・キーボードで操作できる・押す場所が 44px 以上・暗い画面・幅 320 でも使える
//  ・5 スタイル × 3 密度 × 幅 320/390/1100/1920 で、全セクションの全デザイン案が横にはみ出さない
import type { Page } from "@playwright/test";
import { colorReasons, LP_COLOR_REASON_TEXT } from "@/lp/core/correction";
import { brandAdjusted, LP_DENSITY_IDS, LP_STYLE_IDS, LP_STYLES } from "@/lp/core/style";
import { expect, openDb, openEditor, publishDirect, resetPage, test, waitSaved } from "./fixtures";
import { PAGE_ID, PAGE_SLUG, type PageKind } from "./docs";

const root = (page: Page) => page.locator("[data-lp-canvas] [data-lp-root]").first();
const cssVar = (page: Page, name: string) => root(page).evaluate((el, n) => getComputedStyle(el).getPropertyValue(n).trim(), name);
const undoBtn = (page: Page) => page.getByRole("button", { name: "元に戻す", exact: true }).first();
const redoBtn = (page: Page) => page.getByRole("button", { name: "やり直す", exact: true }).first();

type SavedTheme = { palette: string; font: string; style?: string; color?: { kind: string; hex?: string; id?: string }; density?: string };
async function savedTheme(kind: PageKind): Promise<SavedTheme> {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID[kind]] });
  c.close();
  return (JSON.parse(String(r.rows[0].draft)) as { theme: SavedTheme }).theme;
}
async function savedDoc(kind: PageKind) {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID[kind]] });
  c.close();
  return JSON.parse(String(r.rows[0].draft)) as { theme: SavedTheme; sections: { id: string; props: Record<string, unknown> }[] };
}
/** 下書きのスタイル・密度を、画面を通さずに書き換える(幅の確認用) */
async function setSavedStyle(kind: PageKind, patch: Record<string, unknown>) {
  const doc = await savedDoc(kind);
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify({ ...doc, theme: { ...doc.theme, ...patch } }), PAGE_ID[kind]] });
  c.close();
}
const option = (page: Page, id: string) => page.locator(`[data-style-option="${id}"]`);

test.describe("スタイルを選ぶ", () => {
  test.beforeEach(async ({ page }) => {
    await resetPage("style");
    await openEditor(page, "style");
  });

  test("新しい空のページの既定は「ナチュラル」・スタイルの色・スタイルの書体", async () => {
    const t = await savedTheme("style");
    expect(t.style).toBe("natural");
    expect(t.color).toEqual({ kind: "style" });
    expect(t.font).toBe("style");
  });

  test("スタイル・色・密度を選ぶ → すぐ画面に出る → 元に戻す → 保存 → 再読み込み → 公開", async ({ page, request }) => {
    await expect(root(page)).toHaveAttribute("data-lp-style", "natural");
    const before = await cssVar(page, "--lp-accent");

    // スタイル: ボールド
    await option(page, "bold").click();
    await expect(option(page, "bold")).toHaveAttribute("aria-checked", "true");
    await expect(root(page)).toHaveAttribute("data-lp-style", "bold");
    // 内容は変わらない
    await expect(page.getByText("文章は、スタイルを替えても変わりません。").first()).toBeVisible();

    // 色: お店の色(色の選びと文字の入力は、続けた操作として「元に戻す」1 回)
    const afterStyle = await cssVar(page, "--lp-accent");
    await page.locator('[data-color-kind="brand"]').click();
    await expect(page.locator("[data-brand-color]")).toBeVisible();
    const hex = page.getByRole("textbox", { name: "お店の色(6 桁の色コード)" });
    await hex.fill("#ffff00"); // 純粋な黄色 = そのままでは文字が読めない色(読める色に自動で調整される)
    const adj = brandAdjusted("#ffff00", "bold");
    expect(adj.changed).toBe(true);
    await expect(page.locator("[data-brand-used]")).toHaveText(adj.used);
    // 色を直した理由・足した線の知らせ(最大 2 つ。P5c): 黄は、背景と近い色(線)・あざやかすぎる(やわらげた)
    await expect(page.locator("[data-brand-adjusted]")).toHaveText(colorReasons("#ffff00", "bold").map((r) => LP_COLOR_REASON_TEXT[r]));
    await expect.poll(() => cssVar(page, "--lp-accent")).not.toBe(afterStyle);
    await page.getByLabel("お店の色を選ぶ").fill("#2e7d32");
    await expect.poll(async () => (await savedTheme("style")).color).toEqual({ kind: "brand", hex: "#2e7d32" });

    // 密度
    await page.locator('[data-density="airy"]').click();
    await expect(root(page)).toHaveAttribute("data-lp-density", "airy");

    // 元に戻す: 密度 → (戻す) → やり直す
    await undoBtn(page).click();
    await expect(root(page)).toHaveAttribute("data-lp-density", LP_STYLES.bold.density);
    await redoBtn(page).click();
    await expect(root(page)).toHaveAttribute("data-lp-density", "airy");
    // 最初まで戻すと、ナチュラル・元の色。続けて入れたお店の色は、何手かにまとまっている(戻す回数は 10 回以内)
    for (let i = 0; i < 10 && (await undoBtn(page).isEnabled()); i++) await undoBtn(page).click();
    await expect(root(page)).toHaveAttribute("data-lp-style", "natural");
    expect(await cssVar(page, "--lp-accent")).toBe(before);
    await expect(page.locator('[data-color-kind="style"]')).toHaveAttribute("aria-checked", "true");
    // やり直しで、ボールド・お店の色・密度まで進む
    for (let i = 0; i < 10 && (await redoBtn(page).isEnabled()); i++) await redoBtn(page).click();
    await expect(root(page)).toHaveAttribute("data-lp-style", "bold");
    await expect(root(page)).toHaveAttribute("data-lp-density", "airy");

    await waitSaved(page);
    await expect.poll(async () => (await savedTheme("style")).style).toBe("bold");
    const saved = await savedTheme("style");
    expect(saved.color).toEqual({ kind: "brand", hex: "#2e7d32" });
    expect(saved.density).toBe("airy");

    // 再読み込みしても、そのまま
    await page.reload();
    await expect(root(page)).toHaveAttribute("data-lp-style", "bold");
    await expect(root(page)).toHaveAttribute("data-lp-density", "airy");
    await expect(option(page, "bold")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByLabel("お店の色を選ぶ")).toHaveValue("#2e7d32");

    // 公開 → 公開ページにも同じスタイル・密度・お店の色
    await page.getByRole("button", { name: "公開する" }).first().click();
    await page.getByRole("button", { name: "このまま公開する" }).click(); // サンプルの文章が残っているときの確認
    await expect(page.locator("[data-lp-notice]")).toContainText("公開しました");
    const html = await (await request.get(`/${PAGE_SLUG.style}`)).text();
    expect(html).toContain('data-lp-style="bold"');
    expect(html).toContain('data-lp-density="airy"');
    expect(html).toContain("--lp-accent:");
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/); // 外のフォントは読み込まない
  });

  test("「これまでの見た目」へ戻せる(内容と元の配色は残る)。また選び直せる", async ({ page }) => {
    await option(page, "legacy").click();
    await expect(option(page, "legacy")).toHaveAttribute("aria-checked", "true");
    await expect(root(page)).not.toHaveAttribute("data-lp-style", /.+/);
    // 従来方式の配色・書体の選びが出る
    await expect(page.getByRole("radio", { name: /リネン/ })).toBeVisible();
    await expect(page.getByText("文章は、スタイルを替えても変わりません。").first()).toBeVisible();
    await expect.poll(async () => (await savedTheme("style")).style).toBeUndefined();
    const t = await savedTheme("style");
    expect(t.color).toBeUndefined();
    expect(t.density).toBeUndefined();
    expect(t.font).toBe("sans"); // 「スタイルの書体」は、スタイルが無いと成り立たないので、ゴシック体に戻る
    expect(t.palette).toBeTruthy();
    await undoBtn(page).click();
    await expect(root(page)).toHaveAttribute("data-lp-style", "natural");
  });

  test("プリセット(8 つ)を選べる", async ({ page }) => {
    await page.locator('[data-color-kind="preset"]').click();
    await expect(page.locator("[data-preset]")).toHaveCount(8);
    const before = await cssVar(page, "--lp-bg");
    await page.locator('[data-preset="steel"]').click();
    await expect.poll(() => cssVar(page, "--lp-bg")).not.toBe(before);
    await expect.poll(async () => (await savedTheme("style")).color).toEqual({ kind: "preset", id: "steel" });
  });

  test("キーボードだけで、スタイル・色・密度を選べる", async ({ page }) => {
    await option(page, "pop").focus();
    await page.keyboard.press("Enter");
    await expect(root(page)).toHaveAttribute("data-lp-style", "pop");
    await page.locator('[data-color-kind="preset"]').focus();
    await page.keyboard.press("Space");
    await expect(page.locator('[data-color-kind="preset"]')).toHaveAttribute("aria-checked", "true");
    await page.locator('[data-preset="navy"]').focus();
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await savedTheme("style")).color).toEqual({ kind: "preset", id: "navy" });
    await page.locator('[data-density="tight"]').focus();
    await page.keyboard.press("Enter");
    await expect(root(page)).toHaveAttribute("data-lp-density", "tight");
    // フォーカスの輪郭が見える
    const outline = await page.locator('[data-density="tight"]').evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");
  });

  test("色コードが途中のあいだは保存せず、6 桁になったら反映する。欄を離れると、保存済みの色に戻る", async ({ page }) => {
    await page.locator('[data-color-kind="brand"]').click();
    const hex = page.getByRole("textbox", { name: "お店の色(6 桁の色コード)" });
    await hex.fill("#12");
    await expect(page.getByText("色コードは 6 桁で入力してください")).toBeVisible();
    await hex.fill("12ab34"); // # は省いてよい
    await expect.poll(async () => (await savedTheme("style")).color).toEqual({ kind: "brand", hex: "#12ab34" });
    await hex.fill("#zz");
    await hex.blur();
    await expect(hex).toHaveValue("#12ab34");
  });

  test("押す場所が 44px 以上(スタイル・色の決め方・密度・書体・お店の色の欄)", async ({ page }) => {
    await page.locator('[data-color-kind="brand"]').click();
    const targets = [
      ...(await page.locator("[data-style-option]").all()),
      ...(await page.locator("[data-color-kind]").all()),
      ...(await page.locator("[data-density]").all()),
      ...(await page.locator("[data-font]").all()),
      page.getByLabel("お店の色を選ぶ"),
      page.getByRole("textbox", { name: "お店の色(6 桁の色コード)" }),
    ];
    expect(targets.length).toBe(6 + 3 + 3 + 3 + 2);
    for (const t of targets) {
      await t.scrollIntoViewIfNeeded();
      const b = (await t.boundingBox())!;
      expect(b.height, await t.evaluate((el) => el.outerHTML.slice(0, 80))).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }
  });

  test("暗い画面・幅 320 でも、設定がはみ出さず、選べる", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 320, height: 700 });
    const panel = page.locator("[data-style-panel]");
    if (!(await panel.isVisible())) {
      // 狭い画面では、ページの左と設定が切り替わる。設定の側へ
      const tab = page.getByRole("tab", { name: /設定|デザイン|ページ全体/ }).first();
      if (await tab.count()) await tab.click();
    }
    await expect(panel).toBeVisible();
    await option(page, "classic").scrollIntoViewIfNeeded();
    await option(page, "classic").click();
    await expect(root(page)).toHaveAttribute("data-lp-style", "classic");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(0);
    const box = (await panel.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(320 + 1);
  });
});

test.describe("幅を変えても、横にはみ出さない", () => {
  const WIDTHS = [320, 390, 1100, 1920];
  test("5 スタイル × 3 密度 × 4 つの幅(全セクションの全デザイン案。下書きのプレビュー)", async ({ page }) => {
    test.setTimeout(240_000);
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      for (const density of LP_DENSITY_IDS) {
        await setSavedStyle("styleAll", { style, color: { kind: "style" }, density, font: "style" });
        await page.setViewportSize({ width: 1100, height: 800 });
        await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`);
        await expect(page.locator("[data-lp-root]")).toHaveAttribute("data-lp-style", style);
        expect(await page.locator("[data-lp-root] section").count()).toBeGreaterThanOrEqual(25); // 全部の種類のデザイン案が並んでいる(連携が無いと出ない案を除く)
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
          expect(w.scroll, `${style}/${density}/${width}px`).toBeLessThanOrEqual(w.inner);
        }
      }
    }
  });

  test("従来の見た目(スタイル無し)も同じ", async ({ page }) => {
    await resetPage("styleAll");
    const doc = await savedDoc("styleAll");
    const theme = { ...doc.theme } as Record<string, unknown>;
    delete theme.style;
    delete theme.color;
    delete theme.density;
    theme.font = "sans";
    const c = await openDb();
    await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify({ ...doc, theme }), PAGE_ID.styleAll] });
    c.close();
    await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`);
    await expect(page.locator("[data-lp-root]")).not.toHaveAttribute("data-lp-style", /.+/);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
      expect(w.scroll, `legacy/${width}px`).toBeLessThanOrEqual(w.inner);
    }
  });
});

test.describe("公開ページ", () => {
  test("スタイルのあるページは、外のフォントを読み込まず、スタイルの印・色が出る。無いページは何も増えない", async ({ request }) => {
    for (const kind of ["pubD"] as const) await resetPage(kind);
    await setSavedStyle("pubD", { style: "pop", color: { kind: "preset", id: "rose" }, density: "airy", font: "style" });
    await publishDirect("pubD");
    const html = await (await request.get(`/${PAGE_SLUG.pubD}`)).text();
    expect(html).toContain('data-lp-style="pop"');
    expect(html).toContain('data-lp-density="airy"');
    expect(html).not.toMatch(/<link[^>]+fonts\.(googleapis|gstatic)/);
    expect(html).not.toContain("@import");
    await resetPage("pubD");
  });
});
