// 画面上の直接編集(P4a)を、本物の Chromium で確かめる: 写真の差し替え・項目の追加/削除/並べ替え(ボタン・キーボード・ドラッグ)・セクションの並べ替え。
// これまで、毎回の手作業の表で確かめていたもの。ドラッグは、本物のマウスの操作(押す → 動かす → 離す)で行う
import type { Page } from "@playwright/test";
import { expect, openDb, openEditor, resetPage, savedProps, setSavedProp, test } from "./fixtures";
import { PAGE_ID } from "./docs";
import { colorPng } from "./pixel";

const TITLES = ["あ", "い", "う", "え"];
type Step = { title: string };
const stepTitles = async () => ((await savedProps("direct", "d2")).steps as Step[]).map((s) => s.title);
const sectionOrder = async () => {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.direct] });
  c.close();
  return (JSON.parse(String(r.rows[0].draft)) as { sections: { id: string }[] }).sections.map((s) => s.id);
};

test.beforeEach(async ({ page }) => {
  await resetPage("direct");
  await setSavedProp(
    "direct",
    "d2",
    "steps",
    TITLES.map((title) => ({ title, body: "", duration: "", image: null })),
  );
  await openEditor(page, "direct");
});

/** セクションを選ぶ(中の文字の欄を押す。道具は、選んでいるセクションの中だけに出る) */
async function selectSection(page: Page, id: string) {
  await page.locator(`[data-section-id="${id}"] [contenteditable]`).first().click();
}
const item = (page: Page, i: number) => page.locator(`[data-section-id="d2"] [data-lp-item="steps.${i}"]`);
/** 項目に乗せて、道具が出るのを待つ */
async function hoverItem(page: Page, i: number) {
  await selectSection(page, "d2");
  await item(page, i).hover({ position: { x: 6, y: 6 } });
  await expect(page.getByRole("toolbar", { name: `ステップ ${i + 1} の道具` })).toBeVisible();
}
const tool = (page: Page, i: number, name: string) => page.getByRole("toolbar", { name: `ステップ ${i + 1} の道具` }).getByRole("button", { name });
const undo = (page: Page) => page.getByRole("button", { name: "元に戻す", exact: true }).first().click();

test.describe("写真", () => {
  test("空の写真の枠: 押してファイルを選ぶと、アップロードされて保存される", async ({ page }) => {
    await selectSection(page, "d1");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を選ぶ（コンセプトの写真）" }).click();
    await (await chooser).setFiles({ name: "a.png", mimeType: "image/png", buffer: colorPng(200, 30, 30) });
    await expect.poll(async () => (await savedProps("direct", "d1")).image, { timeout: 15_000 }).toMatch(/^\/site-assets\/[0-9a-f]{32}$/);
    // 画面の写真も、その URL に変わる
    await expect(page.locator('[data-section-id="d1"] img').first()).toHaveAttribute("src", /\/site-assets\//);
  });

  test("ギャラリーの 1 枚目を差し替える: 1 枚目だけ変わり、2 枚目はそのまま", async ({ page }) => {
    await selectSection(page, "d4");
    await page.locator('[data-section-id="d4"] [data-lp-photo="images.0.src"]').hover();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を変える（1 枚目）" }).click();
    await (await chooser).setFiles({ name: "b.png", mimeType: "image/png", buffer: colorPng(30, 120, 200) });
    await expect
      .poll(async () => ((await savedProps("direct", "d4")).images as { src: string }[]).map((x) => x.src), { timeout: 15_000 })
      .toEqual([expect.stringMatching(/^\/site-assets\/[0-9a-f]{32}$/), "/site-assets/00000000000000000000000000000001"]);
  });

  test("画像ではないファイルは、受け付けない(保存は変わらない)", async ({ page }) => {
    await selectSection(page, "d1");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を選ぶ（コンセプトの写真）" }).click();
    await (await chooser).setFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
    await expect(page.getByText("画像ではありません")).toBeVisible();
    expect((await savedProps("direct", "d1")).image).toBeNull();
  });
});

test.describe("項目(流れのステップ)", () => {
  test("追加: 「の下に追加」で、その下に空の項目が入る。元に戻すで戻る", async ({ page }) => {
    await hoverItem(page, 0);
    await tool(page, 0, "ステップ 1 の下に追加").click();
    await expect.poll(stepTitles).toEqual(["あ", "", "い", "う", "え"]);
    await undo(page);
    await expect.poll(stepTitles).toEqual(TITLES);
  });

  test("削除: そのステップだけが消える。元に戻すで戻る", async ({ page }) => {
    await hoverItem(page, 1);
    await tool(page, 1, "ステップ 2 を削除").click();
    await expect.poll(stepTitles).toEqual(["あ", "う", "え"]);
    await undo(page);
    await expect.poll(stepTitles).toEqual(TITLES);
  });

  test("並べ替え(ボタン): 下へ・上へ。先頭の「上へ」と末尾の「下へ」は押せない", async ({ page }) => {
    await hoverItem(page, 0);
    await expect(tool(page, 0, "ステップ 1 を上へ")).toBeDisabled();
    await tool(page, 0, "ステップ 1 を下へ").click();
    await expect.poll(stepTitles).toEqual(["い", "あ", "う", "え"]);
    await hoverItem(page, 3);
    await expect(tool(page, 3, "ステップ 4 を下へ")).toBeDisabled();
    await tool(page, 3, "ステップ 4 を上へ").click();
    await expect.poll(stepTitles).toEqual(["い", "あ", "え", "う"]);
  });

  test("キーボード: 項目の枠で Alt+↓ / Alt+↑ で動かし、Shift+Enter で下に追加、Delete で削除", async ({ page }) => {
    await selectSection(page, "d2");
    await item(page, 0).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect.poll(stepTitles).toEqual(["い", "あ", "う", "え"]);
    await page.keyboard.press("Alt+ArrowUp");
    await expect.poll(stepTitles).toEqual(TITLES);
    await page.keyboard.press("Shift+Enter");
    await expect.poll(stepTitles).toEqual(["あ", "", "い", "う", "え"]);
    // 追加した項目が選ばれている想定ではなく、枠を選び直して削除する
    await item(page, 1).focus();
    await page.keyboard.press("Delete");
    await expect.poll(stepTitles).toEqual(TITLES);
  });

  test("ドラッグ: 持ち手を本物のマウスでつかみ、1 つめを 3 つめの下へ。1 回の操作 = 元に戻す 1 回", async ({ page }) => {
    // 3 つめの下まで画面に収まる高さにする(スタイルのあるページ(新しい空のページの既定)は項目が高く、3 つめの下が画面の外へ出る。外へのマウス操作は環境で扱いが違う)
    await page.setViewportSize({ width: 1280, height: 1400 });
    await hoverItem(page, 0);
    const grip = page.getByRole("toolbar", { name: "ステップ 1 の道具" }).locator('[title="ドラッグして並べ替え"]');
    const g = (await grip.boundingBox())!;
    const third = (await item(page, 2).boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + 20, { steps: 4 });
    await page.mouse.move(third.x + third.width / 2, third.y + third.height - 4, { steps: 12 });
    await page.mouse.up();
    await expect.poll(stepTitles).toEqual(["い", "う", "あ", "え"]);
    await undo(page);
    await expect.poll(stepTitles).toEqual(TITLES);
  });

  for (const vh of [800, 900]) test(`ドラッグ(通常の高さ ${vh}): 3 つめの下が画面の外にあっても、端での自動スクロールで届き、並べ替わる`, async ({ page }) => {
    // 項目を高くして、3 つめの下が(この高さでは)画面の外になるようにする
    const body = "ステップの説明です。".repeat(14);
    await setSavedProp("direct", "d2", "steps", TITLES.map((title) => ({ title, body, duration: "", image: null })));
    await openEditor(page, "direct");
    await page.setViewportSize({ width: 1280, height: vh });
    await hoverItem(page, 0);
    const before = (await item(page, 2).boundingBox())!;
    expect(before.y + before.height, "前提: 3 つめの下は画面の外").toBeGreaterThan(vh);
    const grip = page.getByRole("toolbar", { name: "ステップ 1 の道具" }).locator('[title="ドラッグして並べ替え"]');
    const g = (await grip.boundingBox())!;
    const x = g.x + g.width / 2;
    await page.mouse.move(x, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, g.y + g.height / 2 + 20, { steps: 4 });
    // 下の端に入れて、3 つめの下が画面に入るまで待つ(端に入っているあいだ、キャンバスが自動でスクロールする)。マウスは端の中で 1px ずつ動かす
    let flip = 0;
    await expect
      .poll(
        async () => {
          await page.mouse.move(x, vh - 10 - (flip++ % 2));
          const b = await item(page, 2).boundingBox();
          return b ? b.y + b.height : Infinity;
        },
        { timeout: 20_000, message: "端でのスクロールで、3 つめの下が画面に入る" },
      )
      .toBeLessThan(vh - 100);
    const third = (await item(page, 2).boundingBox())!;
    await page.mouse.move(third.x + third.width / 2, third.y + third.height - 4, { steps: 12 });
    await page.mouse.up();
    await expect.poll(stepTitles).toEqual(["い", "う", "あ", "え"]);
    await undo(page);
    await expect.poll(stepTitles).toEqual(TITLES);
  });
});

test.describe("セクション", () => {
  test("並べ替えモード: 持ち手でキーボード(Enter)→ 行で Space・↓・Space → 完了", async ({ page }) => {
    await selectSection(page, "d2");
    await page.locator("[data-lp-section-handle]").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("並べ替え中")).toBeVisible();
    const row = page.locator('[data-reorder-row="d2"]');
    await row.focus();
    await page.keyboard.press("Space"); // 持ち上げる
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space"); // 置く
    await expect.poll(sectionOrder).toEqual(["d1", "d3", "d2", "d4", "d5", "d6"]);
    await page.locator("[data-reorder-done]").click();
    await expect(page.getByText("並べ替え中")).toHaveCount(0);
    await undo(page);
    await expect.poll(sectionOrder).toEqual(["d1", "d2", "d3", "d4", "d5", "d6"]);
  });

  test("並べ替えモード: 行の持ち手を本物のマウスでドラッグして、先頭を末尾へ", async ({ page }) => {
    await selectSection(page, "d1");
    await page.locator("[data-lp-section-handle]").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("並べ替え中")).toBeVisible();
    const grip = page.locator('[data-reorder-row="d1"] [title="ドラッグして並べ替え"]');
    const g = (await grip.boundingBox())!;
    const last = (await page.locator('[data-reorder-row="d6"]').boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + 24, { steps: 4 });
    await page.mouse.move(last.x + 60, last.y + last.height - 3, { steps: 16 });
    await page.mouse.up();
    await expect.poll(sectionOrder).toEqual(["d2", "d3", "d4", "d5", "d6", "d1"]);
  });

  test("操作の帯の持ち手をドラッグ(8 個以下): 並べ替えモードに入らず、その場で線が出て、離した所へ動く", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 3600 }); // 全部のセクションが画面に入るように
    await selectSection(page, "d2");
    const h = (await page.locator("[data-lp-section-handle]").boundingBox())!;
    const faq = (await page.locator('[data-section-id="d4"]').boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2 + 40, { steps: 5 });
    await page.mouse.move(faq.x + 100, faq.y + faq.height - 4, { steps: 16 });
    await expect(page.getByText("並べ替え中")).toHaveCount(0);
    await page.mouse.up();
    await expect.poll(sectionOrder).toEqual(["d1", "d3", "d4", "d2", "d5", "d6"]);
    await undo(page);
    await expect.poll(sectionOrder).toEqual(["d1", "d2", "d3", "d4", "d5", "d6"]);
  });

  test("操作の帯の持ち手をドラッグ(9 個以上): 並べ替えモードへ移り、つかんだまま動かせる", async ({ page }) => {
    const c = await openDb();
    const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.direct] });
    const doc = JSON.parse(String(r.rows[0].draft)) as { sections: { id: string }[] };
    for (const id of ["d7", "d8", "d9"]) doc.sections.push({ ...structuredClone(doc.sections[5]), id });
    await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID.direct] });
    c.close();
    await page.reload();
    await expect(page.locator("[data-section-id=d9]")).toHaveCount(1);
    await selectSection(page, "d2");
    const h = (await page.locator("[data-lp-section-handle]").boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2 + 30, { steps: 5 });
    await expect(page.getByText("並べ替え中")).toBeVisible();
    const target = (await page.locator('[data-reorder-row="d4"]').boundingBox())!;
    await page.mouse.move(target.x + 80, target.y + target.height - 3, { steps: 16 });
    await page.mouse.up();
    await expect.poll(sectionOrder).toEqual(["d1", "d3", "d4", "d2", "d5", "d6", "d7", "d8", "d9"]);
  });
});
