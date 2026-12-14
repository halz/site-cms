// 複数ページのサイト(P3)を、本物の Chromium で確かめる:
//  ・lp-site が無い既存のサイト(main で作った)で、初めての公開・ホームの付け替えが、公開中のページをすべてナビに入れ、切り替わりを知らせる
//  ・ヘッダーのメニュー(スマホ幅)のフォーカス: 幅を広げたとき・外側を押して閉じたとき・Esc で閉じたとき
import type { Page } from "@playwright/test";
import { expect, openDb, openEditor, publishDirect, resetPage, test } from "./fixtures";
import { PAGE_ID, PAGE_SLUG, type PageKind } from "./docs";

const ALL: PageKind[] = ["input", "rich", "direct", "pubA", "pubB"];

/** main で作ったサイトの形: 指定のページだけ公開中(input がホーム)、lp-site は無い */
async function mainSite(published: PageKind[]) {
  for (const k of ALL) await resetPage(k);
  for (const k of published) await publishDirect(k);
  const c = await openDb();
  await c.execute("update lp_pages set is_home = case when id = ? then 1 else 0 end", [PAGE_ID.input]);
  await c.execute("delete from settings where key = 'lp-site'");
  c.close();
}
async function savedNav(): Promise<string[]> {
  const c = await openDb();
  const r = await c.execute("select value from settings where key = 'lp-site'");
  c.close();
  const v = r.rows[0]?.value;
  const site = v ? (JSON.parse(String(v)) as { nav: { items: { to: string }[] } }) : null;
  return site ? site.nav.items.map((i) => i.to) : [];
}
const ref = (k: PageKind) => `page:${PAGE_ID[k]}`;

test.describe("lp-site を自動で初めて作るとき、公開中のページをすべてナビに入れる", () => {
  test("詳しい画面から公開: ナビに 5 ページ(ホーム + 4)。切り替わりの知らせが出て、「ナビ・フッター」へのリンクがある", async ({ page }) => {
    await mainSite(["input", "rich", "direct", "pubA"]);
    await page.goto(`/admin/lp/${PAGE_ID.pubB}`);
    await page.getByRole("button", { name: "公開する" }).first().click();
    await expect(page).toHaveURL(/navShared=5&navLeft=0/);
    const note = page.locator("[data-nav-shared]");
    await expect(note).toContainText("全ページのヘッダーとフッターが共通になり、ナビに公開中の 5 ページを入れました");
    await expect(note.getByRole("link", { name: "ナビ・フッター" })).toHaveAttribute("href", "/admin/lp/site");
    expect((await savedNav()).sort()).toEqual([ref("rich"), ref("direct"), ref("pubA"), ref("pubB")].sort());
  });

  test("編集画面から公開: 同じ知らせが、操作つきで出る(「ナビ・フッターを開く」で設定へ)", async ({ page }) => {
    await mainSite(["input", "rich", "direct", "pubA"]);
    await openEditor(page, "pubB");
    await page.getByRole("button", { name: "公開する" }).first().click();
    const note = page.locator("[data-lp-notice]");
    await expect(note).toContainText("全ページのヘッダーとフッターが共通になり、ナビに公開中の 5 ページを入れました");
    await note.getByRole("button", { name: "ナビ・フッターを開く" }).click();
    await expect(page).toHaveURL(/\/admin\/lp\/site/);
    expect(await savedNav()).toHaveLength(4);
  });

  test("ホームの付け替え: ナビに 4 ページ、新しいホームが先頭(前のホームも残る)。付け替えた画面で知らせる", async ({ page }) => {
    await mainSite(["input", "rich", "direct", "pubA"]);
    await page.goto(`/admin/lp/${PAGE_ID.rich}`);
    await page.getByRole("button", { name: "ホームに指定" }).click();
    await expect(page).toHaveURL(/navShared=4&navLeft=0&navBy=home/);
    await expect(page.locator("[data-nav-shared]")).toContainText("ホームを付け替えました。全ページのヘッダーとフッターが共通");
    // 新しいホームは先頭に自動で出る。前のホーム(input)は行に入る
    expect((await savedNav()).sort()).toEqual([ref("input"), ref("direct"), ref("pubA")].sort());
  });

  test("lp-site がすでにあるときは、上書きしない(初めて公開したページを末尾に足すだけ)", async ({ page }) => {
    await mainSite(["input", "rich", "direct", "pubA"]);
    const c = await openDb();
    await c.execute({
      sql: "insert into settings (key, value) values ('lp-site', ?)",
      args: [JSON.stringify({ nav: { kind: "pages", homeLabel: "ホーム", items: [{ to: ref("rich"), label: "" }], autoAdd: true }, footer: { pages: true, hours: true, sns: true, note: "持ち主の設定" }, header: null })],
    });
    c.close();
    await page.goto(`/admin/lp/${PAGE_ID.pubB}`);
    await page.getByRole("button", { name: "公開する" }).first().click();
    await expect(page).toHaveURL(/navAdded=1/);
    expect(await savedNav()).toEqual([ref("rich"), ref("pubB")]);
  });
});

test.describe("ヘッダーのメニュー(スマホ幅)のフォーカス", () => {
  const MENU_PAGE = `/${PAGE_SLUG.direct}`;
  test.beforeEach(async ({ page }) => {
    await mainSite(["input", "rich", "direct", "pubA"]);
    const c = await openDb();
    await c.execute({
      sql: "insert into settings (key, value) values ('lp-site', ?)",
      args: [JSON.stringify({ nav: { kind: "pages", homeLabel: "ホーム", items: [ref("rich"), ref("direct"), ref("pubA")].map((to) => ({ to, label: "" })), autoAdd: true }, footer: { pages: true, hours: true, sns: true, note: "" }, header: null })],
    });
    c.close();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(MENU_PAGE);
    // ヘッダーは、少し読み進めて戻ると出る設定の場合がある
    // 下へ動き終わり(位置が動いた)、ヘッダーがその位置を読み取る(画面の更新 2 回)のを待ってから、上へ戻す。決まった時間は待たない
    await page.mouse.wheel(0, 800);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(150);
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await page.mouse.wheel(0, -150);
  });
  const menuButton = (page: Page) => page.getByRole("button", { name: /^メニューを(開く|閉じる)$/ });
  const activeInfo = (page: Page) =>
    page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return { tag: a?.tagName ?? "", label: a?.getAttribute("aria-label") ?? "", inNav: !!a?.closest('nav[aria-label="メインメニュー"]'), inSheet: !!a?.closest(".lp-header-sheet") };
    });

  test("メニューを開いたまま幅を広げる: メニューが閉じ、フォーカスは横並びのナビの先頭リンクへ移る(本文の先頭に落ちない)", async ({ page }) => {
    await menuButton(page).click();
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
    await page.setViewportSize({ width: 1100, height: 800 });
    await expect.poll(async () => (await activeInfo(page)).inNav).toBe(true);
    await expect(page.locator(".lp-header-sheet[data-open]")).toHaveCount(0);
  });

  test("外側を押して閉じる: メニューボタンへフォーカスが戻る", async ({ page }) => {
    await menuButton(page).click();
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
    await page.mouse.click(195, 780); // 本文の、メニューの外
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => (await activeInfo(page)).label).toBe("メニューを開く");
  });

  test("Esc で閉じる: メニューボタンへフォーカスが戻る", async ({ page }) => {
    await menuButton(page).click();
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
    expect((await activeInfo(page)).label).toBe("メニューを開く");
  });
});
