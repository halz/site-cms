// 編集画面でも、余白・帯が公開ページと同じ規則・同じ結果で、操作のたびにすぐ変わる(P6a)。文字を打っている途中でも、カーソル・フォーカス・スクロールの位置が飛ばない
import type { Locator, Page } from "@playwright/test";
import { expect, openEditor, resetPage, select, selection, test, typed, waitSaved } from "./fixtures";
import { PAGE_ID } from "./docs";
import { install, sec, words } from "./rhythm-docs";

const sections = () => [
  sec("hero", "h", "center"),
  sec("stats", "n", "row", { items: [{ value: "8", unit: "年", label: "営業", caption: "" }, { value: "4", unit: "席", label: "席数", caption: "" }, { value: "92", unit: "%", label: "再来店", caption: "" }] }),
  sec("concept", "c1", "center", { heading: "最初の短いセクション", body: words(158) }),
  sec("concept", "c2", "center", { heading: "次の短いセクション", body: "短い文章です。" }),
  sec("faq", "f", "list", { items: Array.from({ length: 6 }, (_, i) => ({ q: `質問 ${i + 1}`, a: "答えです。" })) }),
  sec("reasons", "r1", "cards", { items: Array.from({ length: 3 }, (_, i) => ({ title: `理由 ${i + 1}`, body: words(70) })) }),
  sec("reasons", "r2", "cards", { items: Array.from({ length: 3 }, (_, i) => ({ title: `理由 ${i + 1}`, body: words(70) })) }),
];
const THEME = { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" };

/** 編集画面のセクションの、余白・帯の印(上から) */
const marks = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-lp-canvas] [data-section-id]")].map((frame) => {
      const el = frame.querySelector<HTMLElement>("[data-lp-k~='sec']");
      return { id: frame.getAttribute("data-section-id"), size: el?.getAttribute("data-lp-size") ?? null, band: el?.getAttribute("data-lp-band") ?? null, merge: el?.hasAttribute("data-lp-merge") ?? false, compact: el?.hasAttribute("data-lp-compact") ?? false };
    }),
  );
/** 同じページの、プレビュー(公開と同じ描き方)の印(上から。sec の印があるものだけ) */
async function previewMarks(page: Page, pageId: number) {
  const ctx = await page.context().newPage();
  try {
    await ctx.goto(`/admin/lp-preview/${pageId}`);
    return await ctx.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")].map((el) => ({ size: el.getAttribute("data-lp-size"), band: el.getAttribute("data-lp-band"), merge: el.hasAttribute("data-lp-merge"), compact: el.hasAttribute("data-lp-compact") })));
  } finally {
    await ctx.close();
  }
}
const withoutId = (xs: Awaited<ReturnType<typeof marks>>) => xs.filter((x) => x.size !== null).map(({ size, band, merge, compact }) => ({ size, band, merge, compact }));

test.beforeEach(async ({ page }) => {
  await resetPage("style");
  await install("style", sections(), THEME);
  await page.setViewportSize({ width: 1280, height: 700 });
  await openEditor(page, "style");
});

const sec_ = (page: Page, id: string) => page.locator(`[data-section-id="${id}"]`);
const ops = (page: Page, id: string, name: string) => sec_(page, id).locator("[data-lp-opsbar]").getByRole("button", { name, exact: true });
async function pick(page: Page, id: string) {
  await sec_(page, id).scrollIntoViewIfNeeded();
  await sec_(page, id).locator("[contenteditable]").first().click();
  await expect(sec_(page, id).locator("[data-lp-opsbar]")).toBeVisible();
}

test.describe("編集画面の余白・帯は、操作のたびに公開と同じ規則で変わる", () => {
  test("最初の表示 = プレビュー(公開ページと同じ描き方)と同じ印", async ({ page }) => {
    expect(withoutId(await marks(page))).toEqual(await previewMarks(page, PAGE_ID.style));
  });

  test("追加・削除・非表示・複製・並べ替え・項目の増減: そのたびに、プレビューと同じ印になる", async ({ page }) => {
    const same = async (why: string) => {
      await waitSaved(page);
      expect(withoutId(await marks(page)), why).toEqual(await previewMarks(page, PAGE_ID.style));
    };
    // 非表示(c2 を隠す): c1 の次の短いセクションが無くなるので、まとめない・帯が変わる
    await pick(page, "c2");
    await ops(page, "c2", "非表示にする").click();
    await expect(sec_(page, "c2")).toHaveAttribute("data-lp-hidden", "");
    const hidden = await marks(page);
    expect(hidden.find((m) => m.id === "c2")).toMatchObject({ size: null, band: null }); // 非表示のセクションには印が付かない(判定にも入らない)
    expect(hidden.find((m) => m.id === "c1")?.merge).toBe(true); // 数字と、c1 が続く短いセクション
    await same("非表示");
    // 複製(c1): 短いセクションが 3 つ続く(数字・c1・c1 の複製)
    await pick(page, "c1");
    await ops(page, "c1", "複製").click();
    await expect(page.locator("[data-section-id]")).toHaveCount(8);
    await same("複製");
    // 並べ替え(r1 を上へ)
    await pick(page, "r1");
    await ops(page, "r1", "上へ").click();
    await same("並べ替え");
    // 削除(faq)
    await pick(page, "f");
    await ops(page, "f", "削除").click();
    await expect(page.locator("[data-section-id]")).toHaveCount(7);
    await same("削除");
  });

  test("項目を足す・消すと、項目の数(6 以上 = 長い)で余白が変わる", async ({ page }) => {
    // faq は 6 項目 = 長い。1 つ消すと 5 項目 = 通常(本文は短くても、表でなくても、項目 4 以上は通常)
    expect((await marks(page)).find((m) => m.id === "f")?.size).toBe("l");
    await pick(page, "f");
    await sec_(page, "f").locator("[data-lp-item='items.5']").hover({ position: { x: 6, y: 6 } });
    await page.getByRole("toolbar", { name: "質問 6 の道具" }).getByRole("button", { name: "質問 6 を削除" }).click();
    await expect.poll(async () => (await marks(page)).find((m) => m.id === "f")?.size).toBe("m");
    await waitSaved(page);
    expect(withoutId(await marks(page))).toEqual(await previewMarks(page, PAGE_ID.style));
  });
});

test.describe("文字を打っている途中: 160 字の境目をまたいでも、カーソル・フォーカス・スクロール・本文の位置は飛ばない(判定は、欄を離れたときに反映)", () => {
  test("コンセプトの本文を 158 → 163 字へ 1 字ずつ打つ。打っている間は余白が動かず、欄を離れると通常の余白になり、プレビューと同じ印になる", async ({ page }) => {
    const body: Locator = sec_(page, "c1").locator("[contenteditable].lp-body");
    await sec_(page, "c1").scrollIntoViewIfNeeded();
    // 画面の枠の中で、少しスクロールした状態にする(本文が枠の中ほどに見える)
    await page.locator("[data-lp-canvas]").evaluate((el) => el.scrollBy(0, 120));
    await body.click();
    await select(body, 158); // 文章の最後へ(End キーは、折り返した行の終わりまで)
    expect((await typed(body)).length).toBe(158);
    const state = async () =>
      page.evaluate(() => {
        const canvas = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
        const a = document.activeElement as HTMLElement | null;
        const frame = a?.closest("[data-section-id]");
        const sec = frame?.querySelector<HTMLElement>("[data-lp-k~='sec']");
        const cs = sec ? getComputedStyle(sec) : null;
        return { scroll: Math.round(canvas.scrollTop), focusId: frame?.getAttribute("data-section-id") ?? null, editable: a?.hasAttribute("contenteditable") ?? false, top: Math.round(a?.getBoundingClientRect().top ?? 0), size: sec?.getAttribute("data-lp-size") ?? null, padTop: cs ? parseFloat(cs.paddingTop) : null };
      });
    const before = await state();
    expect(before.size).toBe("s");
    const log: { n: number; scroll: number; top: number; size: string | null; caret: number | null; padTop: number | null }[] = [];
    for (let i = 0; i < 5; i++) {
      await page.keyboard.type("い");
      const st = await state();
      expect(st.focusId, `${158 + i + 1} 字目`).toBe("c1");
      expect(st.editable, `${158 + i + 1} 字目`).toBe(true);
      log.push({ n: 159 + i, scroll: st.scroll, top: st.top, size: st.size, caret: (await selection(body))?.start ?? null, padTop: st.padTop });
    }
    // カーソルは打った字の直後(欠けない・飛ばない)
    expect(log.map((l) => l.caret)).toEqual([159, 160, 161, 162, 163]);
    expect(await typed(body)).toBe(words(158) + "いいいいい");
    // 画面のスクロールの位置も、本文の位置(上の余白が動くと、本文が動く)も、動かない
    expect(new Set(log.map((l) => l.scroll)).size, JSON.stringify(log)).toBe(1);
    expect(log.map((l) => l.top - before.top), JSON.stringify(log)).toEqual([0, 0, 0, 0, 0]);
    // 打っている間は、判定を固定している(161 字になっても、区分も余白も打つ前のまま)
    expect(log.map((l) => l.size)).toEqual(["s", "s", "s", "s", "s"]);
    expect(new Set(log.map((l) => l.padTop)).size).toBe(1);
    // 欄を離れる(何もない所を押す)と、数え直す: 161 字以上は通常
    await page.locator("[data-lp-canvas]").click({ position: { x: 4, y: 4 } });
    await expect.poll(async () => (await marks(page)).find((m) => m.id === "c1")?.size).toBe("m");
    await waitSaved(page);
    expect(withoutId(await marks(page))).toEqual(await previewMarks(page, PAGE_ID.style));
  });

  test("削って 160 字以内に戻るときも同じ(欄を離れたとき短いに戻る)", async ({ page }) => {
    const body = sec_(page, "c1").locator("[contenteditable].lp-body");
    await body.click();
    await select(body, 158);
    await page.keyboard.type("いいう"); // 161 字
    expect((await marks(page)).find((m) => m.id === "c1")?.size).toBe("s"); // 打っている間は固定
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace"); // 159 字
    expect((await selection(body))?.start).toBe(159);
    expect(await page.evaluate(() => document.activeElement?.hasAttribute("contenteditable"))).toBe(true);
    await page.locator("[data-lp-canvas]").click({ position: { x: 4, y: 4 } });
    await expect.poll(async () => (await marks(page)).find((m) => m.id === "c1")?.size).toBe("s");
  });

  test("別の欄へ移ると、前の欄で打った分が反映される(Tab)", async ({ page }) => {
    const body = sec_(page, "c1").locator("[contenteditable].lp-body");
    await body.click();
    await select(body, 158);
    await page.keyboard.type("いいう");
    await page.keyboard.press("Tab");
    await expect.poll(async () => (await marks(page)).find((m) => m.id === "c1")?.size).toBe("m");
  });
});
