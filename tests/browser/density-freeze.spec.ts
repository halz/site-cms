// 編集画面: 文字を打っている間の余白の固定(P6a)が、打っていた欄が消えたとき・打った変更以外で内容が変わったときに、残らないこと。
// 画面の上の直接編集の道具(項目の削除・追加)は、押してもフォーカスを奪わないので、欄にフォーカスが残ったまま内容が変わる。
// 欄が消えたときは blur が出ないので、固定が残ったままになっていた(FAQ 4 項目の 4 つ目に入ったまま消すと、編集画面だけ「通常」の余白のまま)
import type { Locator, Page } from "@playwright/test";
import { expect, openEditor, resetPage, select, test, waitSaved } from "./fixtures";
import { PAGE_ID } from "./docs";
import { install, sec, words } from "./rhythm-docs";

const faqItems = (n: number) => Array.from({ length: n }, (_, i) => ({ q: `質問 ${i + 1}`, a: "答えです。" }));
const sections = (faqCount: number) => [
  sec("hero", "h", "center"),
  sec("concept", "c1", "center", { heading: "最初の短いセクション", body: words(158) }),
  sec("faq", "f", "list", { items: faqItems(faqCount) }),
  sec("concept", "c2", "center", { heading: "次の短いセクション", body: "短い文章です。" }),
  sec("reasons", "r1", "cards", { items: Array.from({ length: 3 }, (_, i) => ({ title: `理由 ${i + 1}`, body: words(70) })) }),
];
const THEME = { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" };

const frame = (page: Page, id: string) => page.locator(`[data-section-id="${id}"]`);
const secOf = (page: Page, id: string) => frame(page, id).locator("[data-lp-k~='sec']");
/** セクションの区分の印と、上の余白(px) */
const spacing = (page: Page, id: string) =>
  secOf(page, id).evaluate((el) => ({ size: el.getAttribute("data-lp-size"), padTop: getComputedStyle(el).paddingTop, padBottom: getComputedStyle(el).paddingBottom }));
/** 同じページの、プレビュー(公開と同じ描き方)の、セクションごとの区分の印(上から) */
async function previewSizes(page: Page) {
  const p = await page.context().newPage();
  try {
    await p.goto(`/admin/lp-preview/${PAGE_ID.style}`);
    return await p.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")].map((el) => el.getAttribute("data-lp-size")));
  } finally {
    await p.close();
  }
}
/** 編集画面の、区分の印(上から。非表示のセクションは印が無いので、プレビューと同じく除く) */
const editorSizes = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-lp-canvas] [data-lp-k~='sec']")].map((el) => el.getAttribute("data-lp-size")).filter((x) => x !== null));
const focusInside = (page: Page, loc: Locator) => loc.evaluate((el) => el.contains(document.activeElement) && document.activeElement?.hasAttribute("contenteditable") === true);

async function openWith(page: Page, faqCount: number) {
  await resetPage("style");
  await install("style", sections(faqCount), THEME);
  await page.setViewportSize({ width: 1280, height: 700 });
  await openEditor(page, "style");
}
const item = (page: Page, i: number) => frame(page, "f").locator(`[data-lp-item="items.${i}"]`);
const toolbar = (page: Page, n: number) => page.getByRole("toolbar", { name: `質問 ${n} の道具` });

/** i 番目(0 始まり)の質問の欄に入り、その項目に乗せて道具を出す。フォーカスは欄に残る */
async function focusItem(page: Page, i: number) {
  const q = item(page, i).locator("[contenteditable]").first();
  await q.click();
  expect(await focusInside(page, item(page, i))).toBe(true);
  await item(page, i).hover({ position: { x: 6, y: 6 } });
  await expect(toolbar(page, i + 1)).toBeVisible();
}

test.describe("打っていた項目そのものを、道具で削除する(欄が消える。blur は出ない)", () => {
  // 項目の数 → 区分: 3 以下 = 短い / 4・5 = 通常 / 6 以上 = 長い(項目が少なく本文も短いので、数だけで決まる)
  for (const [before, after, sizeBefore, sizeAfter] of [
    [4, 3, "m", "s"],
    [6, 5, "l", "m"],
  ] as const) {
    test(`${before} 項目の最後の項目に入ったまま削除 → ${after} 項目: 余白が ${sizeAfter} に変わり、プレビューと同じ。再読み込みしても同じ`, async ({ page }) => {
      await openWith(page, before);
      expect((await spacing(page, "f")).size).toBe(sizeBefore);
      await focusItem(page, before - 1);
      await toolbar(page, before).getByRole("button", { name: `質問 ${before} を削除` }).click();
      await expect(item(page, before - 1)).toHaveCount(0);
      // 欄は消えた(固定は残らない): 新しい項目の数での区分・余白になる
      await expect.poll(async () => (await spacing(page, "f")).size).toBe(sizeAfter);
      const live = await spacing(page, "f");
      await waitSaved(page);
      expect(await editorSizes(page)).toEqual(await previewSizes(page));
      // 欄を開き直さなくても、再読み込みした(まっさらな)編集画面と同じ余白
      await page.reload();
      await expect(secOf(page, "f")).toBeVisible();
      expect(await spacing(page, "f")).toEqual(live);
    });
  }

  test("削除したあと、別の欄に入って打ち始めると、また打っている間は固定される(動かない)。離れると数え直す", async ({ page }) => {
    await openWith(page, 4);
    await focusItem(page, 3);
    await toolbar(page, 4).getByRole("button", { name: "質問 4 を削除" }).click();
    await expect.poll(async () => (await spacing(page, "f")).size).toBe("s");
    const body = frame(page, "c1").locator("[contenteditable].lp-body");
    await body.click();
    await select(body, 158);
    await page.keyboard.type("いいう"); // 161 字: 打っている間は短いのまま
    expect((await spacing(page, "c1")).size).toBe("s");
    expect((await spacing(page, "f")).size).toBe("s");
    await page.locator("[data-lp-canvas]").click({ position: { x: 4, y: 4 } });
    await expect.poll(async () => (await spacing(page, "c1")).size).toBe("m");
  });
});

test.describe("同じセクションの別の欄に入ったまま、項目を足す・消す", () => {
  test("FAQ の 1 つ目の質問に入ったまま、4 つ目を道具で削除: 短いになる(フォーカスは隣の項目の枠に移る)。プレビューと同じ", async ({ page }) => {
    await openWith(page, 4);
    await item(page, 0).locator("[contenteditable]").first().click();
    await item(page, 3).hover({ position: { x: 6, y: 6 } });
    await expect(toolbar(page, 4)).toBeVisible();
    expect((await spacing(page, "f")).size).toBe("m");
    await toolbar(page, 4).getByRole("button", { name: "質問 4 を削除" }).click();
    await expect(item(page, 3)).toHaveCount(0);
    await expect.poll(async () => (await spacing(page, "f")).size).toBe("s"); // 固定が残っていれば、打ち始めたときの「通常」のまま
    // 削除のあと、フォーカスは隣の項目の枠に移る(FAQ の中)。欄ではないので、打っていることにならない
    expect(await frame(page, "f").evaluate((el) => el.contains(document.activeElement))).toBe(true);
    expect((await spacing(page, "f")).size).toBe("s");
    await waitSaved(page);
    expect(await editorSizes(page)).toEqual(await previewSizes(page));
  });

  test("FAQ の 1 つ目の質問に入ったまま、項目を足す(3 → 4): 足した項目が空のうちは数えない = 短いのまま。質問を入れて欄を離れると通常になる(プレビューと同じ)", async ({ page }) => {
    await openWith(page, 3);
    expect((await spacing(page, "f")).size).toBe("s");
    await item(page, 0).locator("[contenteditable]").first().click();
    await item(page, 2).hover({ position: { x: 6, y: 6 } });
    await toolbar(page, 3).getByRole("button", { name: "質問 3 の下に追加" }).click();
    await expect(item(page, 3)).toHaveCount(1);
    expect(await focusInside(page, item(page, 3))).toBe(true); // 足した項目の欄に入る
    expect((await spacing(page, "f")).size).toBe("s"); // 空の項目は、公開ページに出ないので数えない
    await page.keyboard.type("追加の質問");
    expect((await spacing(page, "f")).size).toBe("s"); // 打っている間は動かない
    await page.locator("[data-lp-canvas]").click({ position: { x: 4, y: 4 } });
    await expect.poll(async () => (await spacing(page, "f")).size).toBe("m"); // 離れると数え直す
    await waitSaved(page);
    expect(await editorSizes(page)).toEqual(await previewSizes(page));
  });
});

test.describe("打った変更以外で内容が変わる(元に戻す・セクションの操作): 固定は残らない", () => {
  test("足した項目の欄で ⌘/Ctrl + Z(足したことを元に戻す。欄は消える): 3 項目に戻る。編集画面の印はプレビューと同じで、欄を開き直せば固定される", async ({ page }) => {
    await openWith(page, 3);
    await item(page, 0).locator("[contenteditable]").first().click();
    await item(page, 2).hover({ position: { x: 6, y: 6 } });
    await toolbar(page, 3).getByRole("button", { name: "質問 3 の下に追加" }).click();
    await expect(item(page, 3)).toHaveCount(1);
    expect(await focusInside(page, item(page, 3))).toBe(true); // 足した項目の欄に入っている
    await page.keyboard.press("ControlOrMeta+z");
    await expect(item(page, 3)).toHaveCount(0);
    expect((await spacing(page, "f")).size).toBe("s");
    await waitSaved(page);
    expect(await editorSizes(page)).toEqual(await previewSizes(page));
  });

  // 本文に 161 字まで打つ(打っている間は「短い」のまま固定。いまの数え方では「通常」)→ 欄にフォーカスを残したまま、セクションの操作(クリックを送る。ボタンにフォーカスは移らない)
  for (const [name, op] of [
    ["下へ", "下へ"],
    ["複製", "複製"],
    ["非表示にする", "非表示にする"],
  ] as const) {
    test(`161 字まで打ったまま、そのセクションを「${name}」: 固定をやめ、いまの数え方(通常)になる。プレビューと同じ`, async ({ page }) => {
      await openWith(page, 4);
      const body = frame(page, "c1").locator("[contenteditable].lp-body");
      await body.click();
      await select(body, 158);
      await page.keyboard.type("いいう");
      expect((await spacing(page, "c1")).size).toBe("s"); // 打っている間は固定
      await frame(page, "c1").locator("[data-lp-opsbar]").getByRole("button", { name: op, exact: true }).dispatchEvent("click");
      if (op === "非表示にする") await expect(frame(page, "c1")).toHaveAttribute("data-lp-hidden", "");
      else await expect.poll(async () => (await spacing(page, "c1")).size).toBe("m");
      await waitSaved(page);
      expect(await editorSizes(page)).toEqual(await previewSizes(page));
    });
  }

  test("打っていたセクションごと削除(欄が消える): ほかのセクションは、いまの数え方になる。プレビューと同じ", async ({ page }) => {
    await openWith(page, 4);
    const body = frame(page, "c1").locator("[contenteditable].lp-body");
    await body.click();
    await select(body, 158);
    await page.keyboard.type("いいう");
    await frame(page, "c1").locator("[data-lp-opsbar]").getByRole("button", { name: "削除", exact: true }).dispatchEvent("click");
    await expect(frame(page, "c1")).toHaveCount(0);
    await waitSaved(page);
    expect(await editorSizes(page)).toEqual(await previewSizes(page));
  });
});
