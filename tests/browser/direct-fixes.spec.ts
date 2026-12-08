// 直接編集(P4a)の QA・レビューの指摘を、本物の Chromium で固定する:
//  1. 写真の保存待ちのあいだに、項目を並べ替える・消す・セクションを動かす・消しても、別の項目へ写真が入らない
//  2. キーボードで操作したあとも、フォーカスが body に落ちない
//  3. ギャラリーへ複数枚を 1 回でドロップしても、元に戻すは 1 回
//  4. 幅 320 でも、項目の道具は全部が画面の中で押せる
//  5. 保存に失敗したら、元の写真に戻る / 6. 「写真を追加」が幅 390・320 で切れない
//  9〜14(2 回目の修正): 親(カテゴリ)の移動を追う・フォーカスを取らない・小さい写真の失敗表示・「＋ 追加」の選択とフォーカス・通信失敗の文言・料金表の「＋ 追加」の重なり
import type { FileChooser, Page } from "@playwright/test";
import { expect, openDb, openEditor, resetPage, savedProps, setSavedProp, test } from "./fixtures";
import { GALLERY_ASSETS, PAGE_ID, pageDoc } from "./docs";
import { colorPng } from "./pixel";
import { LP_SECTION_TYPES, newSection } from "@/lp/core/doc";

const [A, B, C] = GALLERY_ASSETS.map((id) => `/site-assets/${id}`);
/** 新しく保存した写真(最初から入れてある A・B・C は除く) */
const NEW = expect.stringMatching(/^\/site-assets\/(?!0{29}1[123]$)[0-9a-f]{32}$/);
const images = async () => ((await savedProps("direct2", "g")).images as { src: string }[]).map((x) => x.src);
const stepTitles = async () => ((await savedProps("direct2", "f")).steps as { title: string }[]).map((s) => s.title);

test.beforeEach(async ({ page }) => {
  await resetPage("direct2");
  await openEditor(page, "direct2");
});

/** セクションを選ぶ(中の文字の欄を押す。道具は、選んでいるセクションの中だけに出る) */
/** 選ばれたことまで確かめる(画面の初期化が終わる前の押下は効かないので、選ばれるまでやり直す) */
const selectSection = (page: Page, id: string) =>
  expect(async () => {
    await page.locator(`[data-section-id="${id}"] [contenteditable]`).first().click();
    await expect(page.locator(`[data-section-id="${id}"][data-selected]`)).toHaveCount(1, { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
const focused = (page: Page) => page.evaluate(() => document.activeElement?.tagName ?? "");
const undoButton = (page: Page) => page.getByRole("button", { name: "元に戻す", exact: true }).first();

/** 写真の保存(multipart の送信)だけを、release が呼ばれるまで止める。自動保存(下書き)は止めない */
async function holdUploads(page: Page) {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route(/\/admin\/lp-editor\/\d+/, async (route) => {
    const req = route.request();
    if (req.method() === "POST" && (req.headers()["content-type"] ?? "").startsWith("multipart/form-data")) await gate;
    await route.continue();
  });
  return { release: () => release() };
}

/** ギャラリーの 1 枚目を選び直して、保存待ちにする */
async function startReplacingFirst(page: Page) {
  await selectSection(page, "g");
  await page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]').hover();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "写真を変える（1 枚目）" }).click();
  await (await chooser).setFiles({ name: "n.png", mimeType: "image/png", buffer: colorPng(250, 20, 20) });
  await expect(page.locator('[data-lp-photo-tool="images.0.src"] .lp-progress')).toBeVisible();
}
const itemFrame = (page: Page, i: number) => page.locator(`[data-section-id="g"] [data-lp-item="images.${i}"]`);
/** 画面(キャンバス)のギャラリーの写真の並び。保存待ちのあいだは、Next.js が Server Action を 1 つずつ動かすので、下書きの自動保存も待つ。並びは画面で見る */
const canvasImages = (page: Page) => page.locator('[data-section-id="g"] [data-lp-photo]').evaluateAll((els) => els.map((e) => e.getAttribute("src")));

test.describe("1. 写真の保存待ち中に、項目やセクションが動いても、別の項目へ入らない", () => {
  test("A を選んでいる間に A を 2 番目へ動かす: 動いた先の A に入る(B の写真は消えない)。保存中の表示も A についていく", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    await itemFrame(page, 0).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect.poll(() => canvasImages(page)).toEqual([B, A, C]);
    await expect(page.locator('[data-lp-photo-tool="images.1.src"] .lp-progress')).toBeVisible(); // 保存中の線は、動いた A の上
    await expect(page.locator('[data-lp-photo-tool="images.0.src"] .lp-progress')).toHaveCount(0);
    gate.release();
    await expect.poll(images, { timeout: 15_000 }).toEqual([B, NEW, C]);
  });

  test("A を選んでいる間に A を消す: 入れずに、選び直しを案内する(B・C はそのまま)", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    await itemFrame(page, 0).focus();
    await page.keyboard.press("Delete");
    await expect.poll(() => canvasImages(page)).toEqual([B, C]);
    gate.release();
    await expect(page.locator("[data-lp-notice]")).toContainText("入れる場所が変わったため、入れていません", { timeout: 15_000 });
    await expect.poll(images).toEqual([B, C]);
  });

  test("別の項目(C)を消しても、A に入る", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    await itemFrame(page, 2).focus();
    await page.keyboard.press("Delete");
    await expect.poll(() => canvasImages(page)).toEqual([A, B]);
    gate.release();
    await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B]);
  });

  test("セクションを動かしても(下へ)、A に入る", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    await page.locator('[data-section-id="g"] [data-lp-opsbar]').getByRole("button", { name: "下へ" }).click();
    gate.release();
    await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B, C]);
  });

  test("セクションを消したら、入れずに案内する(ほかのセクションは変わらない)", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    await page.locator('[data-section-id="g"] [data-lp-opsbar]').getByRole("button", { name: "削除", exact: true }).click();
    gate.release();
    await expect(page.locator("[data-lp-notice]")).toContainText("入れる場所が変わったため、入れていません", { timeout: 15_000 });
    await expect(page.locator('[data-section-id="g"]')).toHaveCount(0);
    await expect(page.locator('[data-section-id="f"]')).toHaveCount(1);
  });
});

test.describe("2. フォーカスは body に落ちない", () => {
  test("一覧の最後の 1 件を Delete で消す: その一覧の「＋ 追加」へ。Enter で追加でき、新しい項目の入力欄に入る", async ({ page }) => {
    await setSavedProp("direct2", "f", "steps", [{ title: "あ", body: "", duration: "", image: null }]);
    await page.reload();
    await selectSection(page, "f");
    await page.locator('[data-section-id="f"] [data-lp-item="steps.0"]').focus();
    await page.keyboard.press("Delete");
    await expect.poll(stepTitles).toEqual([]);
    await expect(page.locator('[data-lp-add="steps"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(stepTitles).toEqual([""]);
    await expect(page.locator('[data-section-id="f"] [data-lp-item="steps.0"] [contenteditable]').first()).toBeFocused();
  });

  test("通知の文: 「ステップ 1 を削除しました」(数字と「を」の間に空白)", async ({ page }) => {
    await setSavedProp("direct2", "f", "steps", [{ title: "あ", body: "", duration: "", image: null }]);
    await page.reload();
    await selectSection(page, "f");
    await page.locator('[data-section-id="f"] [data-lp-item="steps.0"]').focus();
    await page.keyboard.press("Delete");
    await expect(page.locator("[data-lp-notice]")).toContainText("ステップ 1 を削除しました");
  });

  test("入れ子の一覧(料金表の行)の最後の 1 件を消す: その行の「＋ 追加」へ", async ({ page }) => {
    const cats = (await savedProps("direct2", "pr")).categories as { rows: unknown[] }[];
    cats[0].rows = cats[0].rows.slice(0, 1);
    await setSavedProp("direct2", "pr", "categories", cats);
    await page.reload();
    await selectSection(page, "pr");
    await page.locator('[data-section-id="pr"] [data-lp-item="categories.0.rows.0"]').focus();
    await page.keyboard.press("Delete");
    await expect(page.locator('[data-lp-add="categories.0.rows"]')).toBeFocused();
  });

  test("写真を Delete で外す(コンセプトの写真): 同じ写真の枠へ。ギャラリーの最後の 1 枚なら「写真を追加」へ", async ({ page }) => {
    await setSavedProp("direct2", "c", "image", A);
    await page.reload();
    await selectSection(page, "c");
    const photo = page.locator('[data-section-id="c"] [data-lp-photo="image"]');
    await photo.focus();
    await page.keyboard.press("Delete");
    await expect.poll(async () => (await savedProps("direct2", "c")).image).toBeNull();
    await expect(page.locator('[data-section-id="c"] [data-lp-photo="image"]')).toBeFocused();
    // ギャラリー: 3 枚 → 1 枚にして、最後の 1 枚を外す
    await setSavedProp("direct2", "g", "images", [{ src: A, caption: "" }]);
    await page.reload();
    await selectSection(page, "g");
    await page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]').focus();
    await page.keyboard.press("Delete");
    await expect.poll(images).toEqual([]);
    await expect(page.locator('[data-lp-add="images"]')).toBeFocused();
  });

  test("空の写真の枠で Enter → 写真を選ぶ → 保存が終わったら、その写真の枠にフォーカスが戻る", async ({ page }) => {
    await selectSection(page, "c");
    const frame = page.locator('[data-section-id="c"] [data-lp-photo="image"]');
    // 画面の準備ができたことを、具体的に待つ(重ね描きの「写真を選ぶ」が測定されて出る = 道具と、枠のキー操作の受け口が付いている)。そのあと、Enter は 1 回だけ。
    // 開かなければ、最初の入力を取りこぼすアプリの不具合として落とす(Enter を繰り返して隠さない)
    await expect(page.locator('[data-lp-photo-tool="image"] button[data-lp-tools]')).toBeVisible();
    await frame.focus();
    await expect(frame).toBeFocused();
    // 受け取りの準備(filechooser の横取り)は、fixtures.ts が、ページを作った直後から有効にしてある
    const opened = page.waitForEvent("filechooser", { timeout: 5000 });
    await page.keyboard.press("Enter");
    const chooser: FileChooser = await opened;
    await chooser.setFiles({ name: "n.png", mimeType: "image/png", buffer: colorPng(10, 10, 250) });
    await expect.poll(async () => (await savedProps("direct2", "c")).image, { timeout: 15_000 }).toEqual(NEW);
    await expect(page.locator('[data-section-id="c"] [data-lp-photo="image"]')).toBeFocused();
  });

  test("並べ替えモードを Esc・「完了」で出る: 選んでいたセクションの「移動」ボタンへ", async ({ page }) => {
    for (const how of ["Escape", "done"] as const) {
      await selectSection(page, "f");
      await page.locator('[data-section-id="f"] [data-lp-section-handle]').focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("並べ替え中")).toBeVisible();
      if (how === "Escape") await page.keyboard.press("Escape");
      else await page.locator("[data-reorder-done]").click();
      await expect(page.getByText("並べ替え中")).toHaveCount(0);
      await expect(page.locator('[data-section-id="f"] [data-lp-section-handle]')).toBeFocused();
    }
  });

  test("マウス: 写真を「外す」ボタンで外す・通知の「元に戻す」・セクションの削除のあとも、body に落ちない", async ({ page }) => {
    await setSavedProp("direct2", "c", "image", A);
    await page.reload();
    await selectSection(page, "c");
    await page.locator('[data-section-id="c"] [data-lp-photo="image"]').focus();
    await page.getByRole("button", { name: /^写真を外す/ }).click();
    await expect.poll(async () => (await savedProps("direct2", "c")).image).toBeNull();
    await expect.poll(() => focused(page)).not.toBe("BODY");
    await page.locator("[data-lp-notice]").getByRole("button", { name: "元に戻す" }).click();
    await expect.poll(async () => (await savedProps("direct2", "c")).image).toBe(A);
    await expect.poll(() => focused(page)).not.toBe("BODY");
    await selectSection(page, "f");
    await page.locator('[data-section-id="f"] [data-lp-opsbar]').getByRole("button", { name: "削除", exact: true }).click();
    await expect(page.locator('[data-section-id="f"]')).toHaveCount(0);
    await expect.poll(() => focused(page)).not.toBe("BODY");
  });
});

test.describe("3. ギャラリーへの複数ドロップは 1 手", () => {
  test("3 枚を 1 枚目の上に落とす: 1 枚目が差し替わり、残り 2 枚がその後ろへ。「元に戻す」1 回で、落とす前に戻る", async ({ page }) => {
    await selectSection(page, "g");
    const files = [colorPng(255, 0, 0), colorPng(0, 255, 0), colorPng(0, 0, 255)].map((b) => b.toString("base64"));
    const target = page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]');
    await target.scrollIntoViewIfNeeded();
    const box = (await target.boundingBox())!;
    const dt = await page.evaluateHandle((list) => {
      const d = new DataTransfer();
      list.forEach((b64, i) => d.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], `d${i}.png`, { type: "image/png" })));
      return d;
    }, files);
    const init = { dataTransfer: dt, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, bubbles: true, cancelable: true };
    await target.dispatchEvent("dragover", init);
    await target.dispatchEvent("drop", init);
    await expect.poll(images, { timeout: 20_000 }).toEqual([NEW, NEW, NEW, B, C]);
    await page.locator("[data-lp-notice]").getByRole("button", { name: "元に戻す" }).or(undoButton(page)).first().click();
    await expect.poll(images).toEqual([A, B, C]); // 1 回で、元の写真(A)ごと戻る
  });
});

test.describe("4・6. 幅 320・390・1100 で、道具と「写真を追加」が画面の中に収まる", () => {
  for (const width of [320, 390, 1100]) {
    test(`幅 ${width}: 料金表の行(いちばん長い道具の帯)の道具が、全部画面の中にあり、44px 以上(タッチ幅)で押せる`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openEditor(page, "direct2");
      await selectSection(page, "pr");
      const row = page.locator('[data-section-id="pr"] [data-lp-item="categories.0.rows.0"]');
      await row.scrollIntoViewIfNeeded();
      await row.hover({ position: { x: 6, y: 6 } });
      const bar = page.getByRole("toolbar", { name: /の道具$/ });
      await expect(bar).toBeVisible();
      await expect(bar.getByRole("button", { name: /を削除$/ })).toBeVisible();
      // LP の枠(重ね描きの層と同じ四角)の外は、切れて見えない。画面の幅の中であるだけでは足りない
      const frame = (await page.locator("[data-lp-overlay]").boundingBox())!;
      const buttons = bar.getByRole("button");
      const n = await buttons.count();
      expect(n).toBeGreaterThanOrEqual(5);
      for (let i = 0; i < n; i++) {
        const b = (await buttons.nth(i).boundingBox())!;
        expect(b.x, `${await buttons.nth(i).getAttribute("aria-label")} の左端`).toBeGreaterThanOrEqual(Math.max(0, frame.x) - 0.5);
        expect(b.x + b.width, `${await buttons.nth(i).getAttribute("aria-label")} の右端`).toBeLessThanOrEqual(Math.min(width, frame.x + frame.width) + 0.5);
        if (width < 768) expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
      }
      // 実際に「削除」を押せる
      const before = ((await savedProps("direct2", "pr")).categories as { rows: unknown[] }[])[0].rows.length;
      await bar.getByRole("button", { name: /を削除$/ }).click();
      await expect.poll(async () => ((await savedProps("direct2", "pr")).categories as { rows: unknown[] }[])[0].rows.length).toBe(before - 1);
    });

    test(`幅 ${width}: ギャラリーの「写真を追加」が、右端で切れない`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openEditor(page, "direct2");
      await selectSection(page, "g");
      const chip = page.locator('[data-lp-add="images"]');
      await expect(chip).toBeVisible();
      const b = (await chip.boundingBox())!;
      const frame = (await page.locator("[data-lp-overlay]").boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(Math.max(0, frame.x) - 0.5);
      expect(b.x + b.width).toBeLessThanOrEqual(Math.min(width, frame.x + frame.width) + 0.5);
      // 文字が途中で切れていない(はみ出していない)
      expect(await chip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    });
  }
});

test.describe("5. 保存に失敗したら、元の写真に戻る", () => {
  test("読めないファイル: 赤い帯と「もう一度」は残り、選んだ写真の控え(壊れた画像の印)は残らない。キャンバスの写真は元のまま", async ({ page }) => {
    await selectSection(page, "g");
    const canvasImg = page.locator('[data-section-id="g"] img').first();
    const before = await canvasImg.getAttribute("src");
    await page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]').hover();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を変える（1 枚目）" }).click();
    await (await chooser).setFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("これは画像ではありません") });
    await expect(page.getByRole("alert").filter({ hasText: "写真を保存できませんでした" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "もう一度" }).first()).toBeVisible();
    await expect(page.locator("[data-lp-photo-tool] img")).toHaveCount(0); // 控え(blob:)は外れている
    expect(await canvasImg.getAttribute("src")).toBe(before);
    await expect.poll(images).toEqual([A, B, C]);
  });
});

test.describe("8. 空の一覧の案内", () => {
  test("空の一覧は「〜はまだありません」。古い「サイドバーの「内容」で追加」は出ない", async ({ page }) => {
    await setSavedProp("direct2", "f", "steps", []);
    await page.reload();
    const hint = page.locator('[data-section-id="f"] [data-lp-empty="steps"]');
    await expect(hint).toHaveText("ステップはまだありません");
    await expect(page.getByText("サイドバーの「内容」で追加")).toHaveCount(0);
  });
});

// ---- 2 回目の修正(PR #10 のレビュー・QA の指摘) ----

/** セクションのデザイン案(variant)を、保存済みの下書きで変える */
async function setSavedVariant(sectionId: string, variant: string) {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.direct2] });
  const doc = JSON.parse(String(r.rows[0].draft)) as { sections: { id: string; variant: string }[] };
  doc.sections.find((x) => x.id === sectionId)!.variant = variant;
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID.direct2] });
  c.close();
}
const priceRow = (name: string, photo: string | null) => ({ name, price: "¥1,000", from: false, unit: "", duration: "", desc: "", tag: "", photo });
const priceCat = (name: string, rows: ReturnType<typeof priceRow>[]) => ({ name, note: "", rows });
type PriceCat = ReturnType<typeof priceCat>;
const priceCats = async () => (await savedProps("direct2", "pr")).categories as PriceCat[];
const png = (r: number, g: number, b: number) => ({ name: "n.png", mimeType: "image/png", buffer: colorPng(r, g, b) });
/** 写真つきの料金表(行ごとの写真)にして、画面を開き直す */
async function priceWithPhotos(page: Page, cats: PriceCat[]) {
  await setSavedVariant("pr", "photo");
  await setSavedProp("direct2", "pr", "categories", cats);
  await page.reload();
  await selectSection(page, "pr");
}
/** 料金表の、カテゴリ ci の 1 行目の写真を選び直して、保存待ちにする */
async function startReplacingPriceRow(page: Page, ci: number) {
  const photo = page.locator(`[data-section-id="pr"] [data-lp-photo="categories.${ci}.rows.0.photo"]`);
  await photo.scrollIntoViewIfNeeded();
  await photo.hover();
  const chooser = page.waitForEvent("filechooser");
  await page.locator(`[data-lp-photo-tool="categories.${ci}.rows.0.photo"] button[data-lp-tools]`).first().click();
  await (await chooser).setFiles(png(250, 20, 20));
  await expect(page.locator(`[data-lp-photo-tool="categories.${ci}.rows.0.photo"] .lp-progress`)).toBeVisible();
}
const priceFrame = (page: Page, ci: number) => page.locator(`[data-section-id="pr"] [data-lp-item="categories.${ci}"]`);

test.describe("9. 必須 1: 親(料金表のカテゴリ)が動いても、別の項目へ入らない", () => {
  test("カテゴリ A の行の写真を待つあいだに A を B の後ろへ動かす: 動いた先の A の行に入る(B の行の写真は変わらない)", async ({ page }) => {
    await priceWithPhotos(page, [priceCat("A", [priceRow("a1", A)]), priceCat("B", [priceRow("b1", B)])]);
    const gate = await holdUploads(page);
    await startReplacingPriceRow(page, 0);
    await priceFrame(page, 0).focus();
    await page.keyboard.press("Alt+ArrowDown");
    // 動いた先(2 番目)の A の上に、保存中の線が付いてくる
    await expect(page.locator('[data-lp-photo-tool="categories.1.rows.0.photo"] .lp-progress')).toBeVisible();
    gate.release();
    await expect.poll(async () => (await priceCats()).map((c) => [c.name, c.rows[0].photo]), { timeout: 15_000 }).toEqual([["B", B], ["A", NEW]]);
  });

  test("A を消したら入れずに案内する(B の行の写真は変わらない)", async ({ page }) => {
    await priceWithPhotos(page, [priceCat("A", [priceRow("a1", A)]), priceCat("B", [priceRow("b1", B)])]);
    const gate = await holdUploads(page);
    await startReplacingPriceRow(page, 0);
    await priceFrame(page, 0).focus();
    await page.keyboard.press("Delete");
    // 保存待ちのあいだは下書きの保存も待つので、画面で確かめる
    await expect(page.locator('[data-section-id="pr"] [data-lp-item^="categories."]:not([data-lp-item*=".rows"])')).toHaveCount(1);
    gate.release();
    await expect(page.locator("[data-lp-notice]")).toContainText("入れる場所が変わったため、入れていません", { timeout: 15_000 });
    await expect.poll(async () => (await priceCats()).map((c) => [c.name, c.rows[0].photo]), { timeout: 15_000 }).toEqual([["B", B]]);
  });

  test("A と B の行がまったく同じ中身(同じ写真・同じ名前)でも、中身ではなく操作で追う: 動かした A の行に入る(B の行は変わらない)", async ({ page }) => {
    await priceWithPhotos(page, [priceCat("A", [priceRow("同じ", A)]), priceCat("B", [priceRow("同じ", A)])]);
    const gate = await holdUploads(page);
    await startReplacingPriceRow(page, 0);
    await priceFrame(page, 0).focus();
    await page.keyboard.press("Alt+ArrowDown");
    const order = () => page.locator('[data-section-id="pr"] [data-lp-item^="categories."]:not([data-lp-item*=".rows"])').evaluateAll((els) => els.map((e) => e.querySelector("[contenteditable]")?.textContent));
    await expect.poll(order).toEqual(["B", "A"]); // 画面では動いた(保存待ちのあいだは下書きの保存も待つ)
    await expect(page.locator('[data-lp-photo-tool="categories.1.rows.0.photo"] .lp-progress')).toBeVisible();
    gate.release();
    await expect.poll(async () => (await priceCats()).map((c) => [c.name, c.rows[0].photo]), { timeout: 15_000 }).toEqual([["B", A], ["A", NEW]]);
  });
});

test.describe("10. 必須 2: 保存が終わっても、別の場所へ移っていたフォーカスは取らない", () => {
  const frameOf = (page: Page, i: number) => page.locator(`[data-section-id="g"] [data-lp-photo="images.${i}.src"]`);
  const activePhoto = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("data-lp-photo") ?? document.activeElement?.tagName ?? "");

  test("待っているあいだに別の写真(2 枚目)へフォーカスを移したら、終わってもそのまま(1 枚目へ戻らない)", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    await frameOf(page, 1).focus();
    gate.release();
    await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B, C]);
    await expect.poll(() => activePhoto(page)).toBe("images.1.src");
    await expect(page.locator('[data-lp-photo-tool="images.0.src"] .lp-progress')).toHaveCount(0);
    expect(await activePhoto(page)).toBe("images.1.src");
  });

  test("待っているあいだに別のセクションの文字の欄へ移したら、終わってもその欄のまま", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    const field = page.locator('[data-section-id="f"] [contenteditable]').first();
    await field.click();
    await expect(field).toBeFocused();
    gate.release();
    await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B, C]);
    await expect(field).toBeFocused();
  });

  test("何も移していなければ、終わったあと、その写真の枠(または操作の帯)へ戻る(body に落ちない)", async ({ page }) => {
    const gate = await holdUploads(page);
    await startReplacingFirst(page);
    gate.release();
    await expect.poll(images, { timeout: 15_000 }).toEqual([NEW, B, C]);
    await expect.poll(() => focused(page)).not.toBe("BODY");
  });
});

test.describe("11. 小さい丸い写真(人物のカード)の保存失敗は、道具を隠さない", () => {
  test("失敗の印だけが出て、「写真を変える」「写真を外す」は押せる。文言は下の知らせに出る", async ({ page }) => {
    await setSavedProp("direct2", "pe", "items", [
      { name: "A さん", role: "代表", bio: "", facts: ["", "", ""], photo: A, links: [] },
      { name: "B さん", role: "", bio: "", facts: ["", "", ""], photo: null, links: [] },
    ]);
    await page.reload();
    await selectSection(page, "pe");
    const photo = page.locator('[data-section-id="pe"] [data-lp-photo="items.0.photo"]');
    await photo.scrollIntoViewIfNeeded();
    const box = (await photo.boundingBox())!;
    expect(box.width).toBeLessThan(170); // 小さい写真
    await photo.hover();
    const chooser = page.waitForEvent("filechooser");
    await page.locator('[data-lp-photo-tool="items.0.photo"] button[data-lp-tools]').first().click();
    await (await chooser).setFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("これは画像ではありません") });
    await expect(page.locator("[data-lp-photo-failed]")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("[data-lp-notice]")).toContainText("写真を保存できませんでした");
    await expect(page.locator('[data-lp-photo-tool="items.0.photo"] [role="alert"]')).toHaveCount(0); // 赤い帯は出さない
    // 道具が、赤いものに隠れていない(trial: 押せる状態かだけを確かめる)
    const change = page.getByRole("button", { name: /^写真を変える/ }).first();
    await change.click({ trial: true });
    await photo.click({ position: { x: 36, y: 64 } }); // マウスで写真を選ぶ(項目ではなく写真が選ばれて、「写真を外す」が出る。真ん中は「写真を変える」の下)
    await page.getByRole("button", { name: /^写真を外す/ }).click({ trial: true });
    // 印は、操作を受けない(上に乗っても、下の道具を押せる)
    expect(await page.locator("[data-lp-photo-failed]").evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  });
});

test.describe("12. 「＋ 追加」: 選択を保つ・フォーカスを body に落とさない", () => {
  test("ギャラリーの「写真を追加」をマウスで押して 2 枚入れる: セクションの選択は残り、フォーカスは足した写真へ", async ({ page }) => {
    await selectSection(page, "g");
    const chip = page.locator('[data-lp-add="images"]');
    await chip.scrollIntoViewIfNeeded();
    const chooser = page.waitForEvent("filechooser");
    await chip.click(); // マウス(フォーカスは移らない押し方)
    await expect(page.locator('[data-section-id="g"][data-selected]')).toHaveCount(1); // 選択が外れない
    await (await chooser).setFiles([png(250, 20, 20), png(20, 250, 20)]);
    await expect.poll(images, { timeout: 20_000 }).toEqual([A, B, C, NEW, NEW]);
    await expect(page.locator('[data-section-id="g"][data-selected]')).toHaveCount(1);
    await expect(page.locator('[data-section-id="g"] [data-lp-photo="images.3.src"]')).toBeFocused();
  });

  test("ほかの「＋ 追加」(ステップ・料金表の行・カテゴリ): 押しても選択は外れず、新しい項目の入力欄に入る", async ({ page }) => {
    await selectSection(page, "f");
    await page.locator('[data-lp-add="steps"]').click();
    await expect(page.locator('[data-section-id="f"][data-selected]')).toHaveCount(1);
    await expect.poll(stepTitles).toHaveLength(5);
    await expect(page.locator('[data-section-id="f"] [data-lp-item="steps.4"] [contenteditable]').first()).toBeFocused();
    await selectSection(page, "pr");
    const rows = async () => (await priceCats())[0].rows.length;
    const before = await rows();
    await page.locator('[data-lp-add="categories.0.rows"]').click();
    await expect(page.locator('[data-section-id="pr"][data-selected]')).toHaveCount(1);
    await expect.poll(rows).toBe(before + 1);
    const cats = (await priceCats()).length;
    await page.locator('[data-lp-add="categories"]').click();
    await expect(page.locator('[data-section-id="pr"][data-selected]')).toHaveCount(1);
    await expect.poll(async () => (await priceCats()).length).toBe(cats + 1);
  });
});

test.describe("13. 通信の失敗は、写真が読めない失敗と分けて案内する", () => {
  test("保存の通信が途中で切れたら「通信がうまくいかず、保存できませんでした」(「写真を読み込めませんでした」ではない)", async ({ page }) => {
    await page.route(/\/admin\/lp-editor\/\d+/, (route) => {
      const req = route.request();
      if (req.method() === "POST" && (req.headers()["content-type"] ?? "").startsWith("multipart/form-data")) return route.abort("failed");
      return route.continue();
    });
    await selectSection(page, "g");
    await page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]').hover();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を変える（1 枚目）" }).click();
    await (await chooser).setFiles(png(250, 20, 20));
    await expect(page.locator("[data-lp-notice]")).toContainText("通信がうまくいかず、保存できませんでした", { timeout: 15_000 }); // 幅が狭いと、写真の上の赤い帯は印だけになる。文言は知らせに出る
    await expect(page.getByText("写真を読み込めませんでした")).toHaveCount(0);
    await expect.poll(images).toEqual([A, B, C]);
  });
});

test.describe("14. 料金表「2 段組」: 幅 1920・1100・390 で、「＋ 追加」が文字に重ならない", () => {
  for (const [width, variant] of [[1920, "columns"], [1100, "columns"], [390, "columns"], [1920, "list"], [1920, "photo"]] as const) {
    test(`${variant} 幅 ${width}`, async ({ page }) => {
      await setSavedVariant("pr", variant);
      await setSavedProp("direct2", "pr", "categories", ["A", "B", "C"].map((n) => priceCat(n, [priceRow(`${n}0`, null), priceRow(`${n}1`, null)])));
      await setSavedProp("direct2", "pr", "footnote", "キャンセル料・追加料金などの条件があれば、ここに書きます。");
      await page.setViewportSize({ width, height: 1000 });
      await page.reload();
      await selectSection(page, "pr");
      await page.locator('[data-section-id="pr"]').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-lp-add="categories"]')).toBeVisible();
      const overlaps = await page.evaluate(() => {
        const rect = (e: Element) => e.getBoundingClientRect();
        const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const chips = [...document.querySelectorAll("[data-lp-add]")];
        const texts = [...document.querySelectorAll('[data-section-id="pr"] [contenteditable]')];
        const out: string[] = [];
        for (const c of chips) for (const t of texts) if (hit(rect(c), rect(t))) out.push(`${c.getAttribute("data-lp-add")} × ${t.textContent}`);
        for (const [i, c] of chips.entries()) for (const d of chips.slice(i + 1)) if (hit(rect(c), rect(d))) out.push("追加どうし");
        return out;
      });
      expect(overlaps).toEqual([]);
    });
  }
});

test.describe("15. 項目を足した直後の ⌘/Ctrl + Z", () => {
  const MOD = "ControlOrMeta";
  const stepCount = async () => (await stepTitles()).length;

  test("「ステップを追加」で足した直後(欄が未入力)の ⌘Z: 足したことが取り消され、フォーカスは body に落ちない", async ({ page }) => {
    await selectSection(page, "f");
    const before = await stepCount();
    await page.locator('[data-lp-add="steps"]').click();
    const field = page.locator(`[data-section-id="f"] [data-lp-item="steps.${before}"] [contenteditable]`).first();
    await expect(field).toBeFocused();
    await expect.poll(stepCount).toBe(before + 1);
    await page.keyboard.press(`${MOD}+Z`);
    await expect.poll(stepCount).toBe(before);
    await expect(page.locator(`[data-section-id="f"] [data-lp-item="steps.${before}"]`)).toHaveCount(0);
    await expect.poll(() => focused(page)).not.toBe("BODY");
    // 文書の「やり直す」で戻る
    await page.keyboard.press(`${MOD}+Shift+Z`);
    await expect.poll(stepCount).toBe(before + 1);
  });

  test("足したあとに 1 文字入力したら、⌘Z は欄の元に戻す(その 1 文字が戻る。足した項目は残る)", async ({ page }) => {
    await selectSection(page, "f");
    const before = await stepCount();
    await page.locator('[data-lp-add="steps"]').click();
    const field = page.locator(`[data-section-id="f"] [data-lp-item="steps.${before}"] [contenteditable]`).first();
    await expect(field).toBeFocused();
    await page.keyboard.type("あ");
    await expect.poll(async () => (await stepTitles())[before]).toBe("あ");
    await page.keyboard.press(`${MOD}+Z`);
    await expect.poll(async () => (await stepTitles())[before]).toBe("");
    expect(await stepCount()).toBe(before + 1); // 足した項目は残っている
    await expect(field).toBeFocused();
  });

  test("足した欄から別の欄へ移して、また足した欄へ戻っても(何も入力していない)、⌘Z は足したことを取り消さない(Code reviewer の再現)", async ({ page }) => {
    await selectSection(page, "f");
    const before = await stepCount();
    await page.locator('[data-lp-add="steps"]').click();
    const added = page.locator(`[data-section-id="f"] [data-lp-item="steps.${before}"] [contenteditable]`).first();
    await expect(added).toBeFocused();
    const other = page.locator('[data-section-id="f"] [data-lp-item="steps.0"] [contenteditable]').first();
    await other.click();
    await expect(other).toBeFocused();
    await added.click(); // 戻る(入力はしない)
    await expect(added).toBeFocused();
    await page.keyboard.press(`${MOD}+Z`);
    await expect.poll(stepCount).toBe(before + 1); // 足した項目は残る
    expect(await stepCount()).toBe(before + 1);
  });

  test("足した欄から、サイドバー・ページの空白へ移して戻っても、⌘Z は足したことを取り消さない", async ({ page }) => {
    await selectSection(page, "f");
    const before = await stepCount();
    await page.locator('[data-lp-add="steps"]').click();
    const added = page.locator(`[data-section-id="f"] [data-lp-item="steps.${before}"] [contenteditable]`).first();
    await expect(added).toBeFocused();
    await page.evaluate(() => (document.activeElement as HTMLElement).blur()); // ページの空白(body)へ
    await added.focus();
    await expect(added).toBeFocused();
    await page.keyboard.press(`${MOD}+Z`);
    await expect.poll(stepCount).toBe(before + 1);
    expect(await stepCount()).toBe(before + 1);
  });

  test("足した項目から別の欄・別の項目へ移したあとの ⌘Z は、足したことを取り消さない", async ({ page }) => {
    await selectSection(page, "f");
    const before = await stepCount();
    await page.locator('[data-lp-add="steps"]').click();
    await expect(page.locator(`[data-section-id="f"] [data-lp-item="steps.${before}"] [contenteditable]`).first()).toBeFocused();
    const other = page.locator('[data-section-id="f"] [data-lp-item="steps.0"] [contenteditable]').first();
    await other.click();
    await page.keyboard.press(`${MOD}+Z`); // 別の欄(何も入力していない): ブラウザの元に戻す(何も起きない)
    await expect.poll(stepCount).toBe(before + 1);
  });
});

// ---- 3 回目の修正(PR #10 のレビュー・QA の指摘) ----

test.describe("16. 必須 1: 保存待ちの入れ先は、中身ではなく「操作」で追う", () => {
  const people = (names: string[], photoOfFirst: string | null) => names.map((name, i) => ({ name, role: "", bio: "", facts: ["", "", ""], photo: i === 0 ? photoOfFirst : null, links: [] }));
  const cards = (page: Page) => page.locator('[data-section-id="pe"] [data-lp-item^="items."]:not([data-lp-item*=".facts"])');
  /** カードの文字(肩書・名前・紹介…を続けたもの。名前の入った欄の文字で見分ける) */
  const cardNames = (page: Page) => cards(page).evaluateAll((els) => els.map((e) => e.textContent ?? ""));
  const savedCards = async () => (await savedProps("direct2", "pe")).items as { name: string; photo: string | null }[];
  async function startReplacingCard(page: Page, index: number) {
    const photo = page.locator(`[data-section-id="pe"] [data-lp-photo="items.${index}.photo"]`);
    await photo.scrollIntoViewIfNeeded();
    await photo.hover();
    const chooser = page.waitForEvent("filechooser");
    await page.locator(`[data-lp-photo-tool="items.${index}.photo"] button[data-lp-tools]`).first().click();
    await (await chooser).setFiles(png(250, 20, 20));
    await expect(page.locator(`[data-lp-photo-tool="items.${index}.photo"] .lp-progress`)).toBeVisible();
  }
  const notice = (page: Page) => expect(page.locator("[data-lp-notice]")).toContainText("入れる場所が変わったため、入れていません", { timeout: 15_000 });

  test("レビューの再現: 1 枚目を保存待ち → 1 枚目を消す → 同じ位置に新しい空のカードを足す: 足したカードには入らない", async ({ page }) => {
    await setSavedProp("direct2", "pe", "items", people(["A さん"], A));
    await page.reload();
    await selectSection(page, "pe");
    const gate = await holdUploads(page);
    await startReplacingCard(page, 0);
    await cards(page).first().focus();
    await page.keyboard.press("Delete");
    await expect(cards(page)).toHaveCount(0);
    await page.locator('[data-lp-add="items"]').click(); // 空になった一覧の同じ位置(0 番)へ、空のカード
    await expect(cards(page)).toHaveCount(1);
    expect(await cardNames(page)).not.toEqual(["A さん"]);
    gate.release();
    await notice(page);
    await expect.poll(async () => (await savedCards()).map((c) => c.photo), { timeout: 15_000 }).toEqual([null]);
  });

  test("その「元に戻す」: 足したことを戻し、消したことを戻しても(1 枚目に写真が戻っても)、入れずに案内する", async ({ page }) => {
    await setSavedProp("direct2", "pe", "items", people(["A さん"], A));
    await page.reload();
    await selectSection(page, "pe");
    const gate = await holdUploads(page);
    await startReplacingCard(page, 0);
    await cards(page).first().focus();
    await page.keyboard.press("Delete");
    await expect(cards(page)).toHaveCount(0);
    await page.locator('[data-lp-add="items"]').click();
    await expect(cards(page)).toHaveCount(1);
    await undoButton(page).click(); // 足したことを戻す
    await expect(cards(page)).toHaveCount(0);
    await page.getByRole("button", { name: "元に戻す", exact: true }).first().click(); // 消したことを戻す
    await expect(cards(page)).toHaveCount(1);
    gate.release();
    await notice(page);
    await expect.poll(async () => (await savedCards()).map((c) => [c.name, c.photo]), { timeout: 15_000 }).toEqual([["A さん", A]]);
  });

  test("QA の再現: 1 枚目を保存待ち → 消す → 下に足す → Esc → 足したカードを上へ(Alt + ↑): 足したカードにも、元のカードにも入らない", async ({ page }) => {
    await setSavedProp("direct2", "pe", "items", people(["A さん", "B さん"], A));
    await page.reload();
    await selectSection(page, "pe");
    const gate = await holdUploads(page);
    await startReplacingCard(page, 0);
    await cards(page).first().focus();
    await page.keyboard.press("Delete"); // [B さん]
    await expect(cards(page)).toHaveCount(1);
    await page.locator('[data-lp-add="items"]').click(); // [B さん, 新しいカード]
    await expect(cards(page)).toHaveCount(2);
    await page.keyboard.press("Escape");
    await cards(page).nth(1).focus();
    await page.keyboard.press("Alt+ArrowUp"); // [新しいカード, B さん]
    await expect.poll(async () => (await cardNames(page))[1]).toContain("B さん");
    gate.release();
    await notice(page);
    await expect.poll(async () => (await savedCards()).map((c) => c.photo), { timeout: 15_000 }).toEqual([null, null]);
  });

  test("文字を打ちながら並べ替えても、動かしたカードに入る", async ({ page }) => {
    await setSavedProp("direct2", "pe", "items", people(["A さん", "B さん"], A));
    await page.reload();
    await selectSection(page, "pe");
    const gate = await holdUploads(page);
    await startReplacingCard(page, 0);
    await cards(page).first().focus();
    await page.keyboard.press("Alt+ArrowDown"); // [B さん, A さん]
    await expect.poll(async () => (await cardNames(page))[1]).toContain("A さん");
    const name = cards(page).nth(1).locator("[contenteditable]", { hasText: "A さん" });
    await name.click();
    await page.keyboard.type("改");
    await expect(name).toContainText("改");
    gate.release();
    await expect.poll(async () => (await savedCards()).map((c) => [c.name, c.photo]), { timeout: 15_000 }).toEqual([["B さん", null], ["A さん改", NEW]]);
  });

  test("ギャラリーの複数ドロップの途中で並びが変わっても、動いた先の 1 枚目に入る(差し替え 1 枚 + 追加 1 枚)", async ({ page }) => {
    const gate = await holdUploads(page);
    await selectSection(page, "g");
    await page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]').hover();
    // 1 枚目の写真の上に 2 枚を落とす(1 枚目は差し替え、1 枚は後ろへ足す)
    const target = page.locator('[data-section-id="g"] [data-lp-photo="images.0.src"]');
    const box = (await target.boundingBox())!;
    const dt = await page.evaluateHandle((list) => {
      const d = new DataTransfer();
      list.forEach((b64, i) => d.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], `d${i}.png`, { type: "image/png" })));
      return d;
    }, [colorPng(250, 20, 20), colorPng(20, 250, 20)].map((b) => b.toString("base64")));
    const init = { dataTransfer: dt, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, bubbles: true, cancelable: true };
    await target.dispatchEvent("dragover", init);
    await target.dispatchEvent("drop", init);
    await expect(page.locator('[data-lp-photo-tool="images.0.src"] .lp-progress')).toBeVisible();
    await itemFrame(page, 0).focus();
    await page.keyboard.press("Alt+ArrowDown"); // [B, A, C]
    await expect.poll(() => canvasImages(page)).toEqual([B, A, C]);
    gate.release();
    await expect.poll(images, { timeout: 15_000 }).toEqual([B, NEW, NEW, C]);
  });
});

test.describe("16b. 必須 1(Code reviewer の再現): ギャラリーの「写真を追加」も、待ち中に追えない変更が入ったら入れない", () => {
  async function startAdding(page: Page) {
    await selectSection(page, "g");
    const chooser = page.waitForEvent("filechooser");
    await page.locator('[data-lp-add="images"]').click();
    await (await chooser).setFiles([{ name: "a.png", mimeType: "image/png", buffer: colorPng(250, 20, 20) }, { name: "b.png", mimeType: "image/png", buffer: colorPng(20, 250, 20) }]);
    await expect(page.locator('[data-lp-add="images"]')).toContainText("保存中"); // 保存待ち(押せない間)
  }
  const notice = (page: Page) => expect(page.locator("[data-lp-notice]")).toContainText("入れる場所が変わったため、入れていません", { timeout: 15_000 });

  test("待つあいだに文字を編集して「元に戻す」: 写真を追加せず、案内を出す(B・C は変わらない)", async ({ page }) => {
    const gate = await holdUploads(page);
    await startAdding(page);
    await page.locator('[data-section-id="g"] [contenteditable]').first().click();
    await page.keyboard.type("あ");
    await undoButton(page).click();
    gate.release();
    await notice(page);
    await expect.poll(images).toEqual([A, B, C]);
    await expect(page.locator("[data-lp-notice]")).not.toContainText("枚の写真を追加しました");
  });

  test("待つあいだに項目を動かす・消すだけなら、末尾に足す(追えない変更ではない)", async ({ page }) => {
    const gate = await holdUploads(page);
    await startAdding(page);
    await itemFrame(page, 0).focus();
    await page.keyboard.press("Alt+ArrowDown"); // [B, A, C]
    await expect.poll(() => canvasImages(page)).toEqual([B, A, C]);
    gate.release();
    await expect.poll(images, { timeout: 20_000 }).toEqual([B, A, C, NEW, NEW]);
  });

  test("待つあいだにセクションを消したら、足さずに案内する", async ({ page }) => {
    const gate = await holdUploads(page);
    await startAdding(page);
    await page.locator('[data-section-id="g"] [data-lp-opsbar]').getByRole("button", { name: "削除", exact: true }).click();
    gate.release();
    await notice(page);
    await expect(page.locator('[data-section-id="g"]')).toHaveCount(0);
    await expect(page.locator('[data-section-id="f"]')).toHaveCount(1);
  });
});

// ---- 写真を入れたあとの通知: 枚数は実際に入った数 / 上限で入らなかった分はその数と理由 / 1 枚も入らなければ「追加しました」と出さない / 元に戻すは実際に入った分だけ ----
test.describe("16c. 写真の追加の通知は、実際に入った枚数(上限・待ち中に空きが減る)", () => {
  const MAX = 24;
  const gallery = async (n: number) => {
    await setSavedProp("direct2", "g", "images", Array.from({ length: n }, (_, i) => ({ src: [A, B, C][i % 3], caption: "" })));
  };
  const notice = (page: Page) => page.locator("[data-lp-notice]");
  const png = (n: string, r: number) => ({ name: n, mimeType: "image/png", buffer: colorPng(r, 40, 40) });
  /** 写真の上に、複数の写真を落とす(index 番目の写真の上) */
  async function dropOn(page: Page, index: number, n: number) {
    const target = page.locator(`[data-section-id="g"] [data-lp-photo="images.${index}.src"]`);
    await target.scrollIntoViewIfNeeded();
    const box = (await target.boundingBox())!;
    const files = Array.from({ length: n }, (_, i) => colorPng(30 + i * 40 + index * 7, 200, 60).toString("base64"));
    const dt = await page.evaluateHandle((list) => {
      const d = new DataTransfer();
      list.forEach((b64, i) => d.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], `d${i}.png`, { type: "image/png" })));
      return d;
    }, files);
    const init = { dataTransfer: dt, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, bubbles: true, cancelable: true };
    await target.dispatchEvent("dragover", init);
    await target.dispatchEvent("drop", init);
  }
  async function addPhotos(page: Page, n: number) {
    const chooser = page.waitForEvent("filechooser");
    await page.locator('[data-lp-add="images"]').click();
    await (await chooser).setFiles(Array.from({ length: n }, (_, i) => png(`a${i}.png`, 200 + i * 20)));
  }
  /** 最初の保存(multipart の送信)だけを止める。Server Action は 1 つずつ動くので、止めた間に始めた保存は、そのあとに順番に並ぶ */
  async function holdFirstUpload(page: Page) {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    let count = 0;
    await page.route(/\/admin\/lp-editor\/\d+/, async (route) => {
      const req = route.request();
      if (req.method() === "POST" && (req.headers()["content-type"] ?? "").startsWith("multipart/form-data") && count++ === 0) await gate;
      await route.continue();
    });
    return { release: () => release() };
  }
  const count = async () => (await images()).length;

  test("全部入る: 「2 枚の写真を追加しました」。元に戻す 1 回で、その 2 枚が戻る", async ({ page }) => {
    await gallery(18);
    await page.reload();
    await selectSection(page, "g");
    await addPhotos(page, 2);
    await expect(notice(page)).toContainText("2 枚の写真を追加しました", { timeout: 20_000 });
    await expect.poll(count).toBe(20);
    await notice(page).getByRole("button", { name: "元に戻す" }).click();
    await expect.poll(count).toBe(18);
  });

  test("再現(QA): 22 枚で 2 枚の追加を待つ間に、写真の上への複数ドロップが先に 1 枚足して空きが 1 に減る → 1 枚だけ入り、通知も 1 枚と、入れなかった 1 枚の案内。元に戻すは、その 1 枚だけ", async ({ page }) => {
    await gallery(22);
    await page.reload();
    await selectSection(page, "g");
    const gate = await holdFirstUpload(page);
    await dropOn(page, 0, 2); // 差し替え 1 + 足す 1(先に完了する)
    await expect(page.locator('[data-lp-photo-tool="images.0.src"] .lp-progress')).toBeVisible();
    await addPhotos(page, 2); // 空き 2 で始まる
    gate.release();
    await expect(notice(page)).toContainText(`1 枚の写真を追加しました。上限（${MAX} 枚）のため、1 枚は入れていません`, { timeout: 30_000 });
    await expect(notice(page)).not.toContainText("2 枚の写真を追加しました");
    await expect.poll(count, { timeout: 20_000 }).toBe(MAX);
    await notice(page).getByRole("button", { name: "元に戻す" }).click();
    await expect.poll(count).toBe(MAX - 1); // 戻るのは、実際に入った 1 枚だけ(先に入れた分は残る)
  });

  test("待つ間に空きが 0 になる(複数ドロップが 2 つ先に完了): 1 枚も入らない。「追加しました」とは出さず、元に戻すも付けない", async ({ page }) => {
    await gallery(22);
    await page.reload();
    await selectSection(page, "g");
    const gate = await holdFirstUpload(page);
    await dropOn(page, 0, 2);
    await expect(page.locator('[data-lp-photo-tool="images.0.src"] .lp-progress')).toBeVisible();
    await dropOn(page, 1, 2);
    await addPhotos(page, 2);
    gate.release();
    await expect(notice(page)).toContainText(`上限（${MAX} 枚）のため、写真を追加できませんでした（2 枚）`, { timeout: 30_000 });
    await expect(notice(page)).not.toContainText("枚の写真を追加しました");
    await expect(notice(page).getByRole("button", { name: "元に戻す" })).toHaveCount(0);
    await expect.poll(count, { timeout: 20_000 }).toBe(MAX);
  });

  test("写真の上への複数ドロップ: 空きが 1 枚(23 枚)に 3 枚を落とす → 「2 枚の写真を入れました」と、入れなかった 1 枚の案内。元に戻す 1 回で、落とす前に戻る", async ({ page }) => {
    await gallery(MAX - 1);
    await page.reload();
    await selectSection(page, "g");
    await dropOn(page, 0, 3);
    await expect(notice(page)).toContainText("2 枚の写真を入れました。ギャラリーの上限のため、1 枚は入れていません", { timeout: 20_000 });
    await expect.poll(count).toBe(MAX);
    await notice(page).getByRole("button", { name: "元に戻す" }).click();
    await expect.poll(images).toEqual(Array.from({ length: MAX - 1 }, (_, i) => [A, B, C][i % 3]));
  });

  test("写真の上への複数ドロップ: 24 枚(空き 0)に 2 枚を落とす → 差し替えた 1 枚だけ「入れました」、足せなかった 1 枚の案内", async ({ page }) => {
    await gallery(MAX);
    await page.reload();
    await selectSection(page, "g");
    await dropOn(page, 0, 2);
    await expect(notice(page)).toContainText("1 枚の写真を入れました。ギャラリーの上限のため、1 枚は入れていません", { timeout: 20_000 });
    await expect.poll(count).toBe(MAX);
  });
});

/** 項目の道具の全ボタンが、前面にあって押せる(中心に、そのボタン自身がある。押せない = 別のもの(「＋ 追加」など)が上にある・画面の外)。使えない(無効の)ボタンは数えない。道具が出そろうまで少し待つ */
async function toolsReachable(page: Page, itemSelector: string): Promise<string[]> {
  const item = page.locator(itemSelector).first();
  await item.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await item.focus();
  const bar = page.locator(`[role="toolbar"][data-lp-item-tools="${itemSelector.match(/data-lp-item="([^"]+)"/)![1]}"]`); // この項目の道具(前の項目の道具ではない)
  await expect(bar).toBeVisible();
  const probe = () =>
    bar.evaluate((el) => {
      const out: string[] = [];
      for (const b of el.querySelectorAll<HTMLElement>("button:not(:disabled), [role=presentation]")) {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!hit || !(b === hit || b.contains(hit))) out.push(`${b.getAttribute("aria-label") ?? b.getAttribute("title")}: ${hit?.getAttribute("data-lp-add") ? `「＋ 追加」(${hit.getAttribute("data-lp-add")})` : (hit?.tagName ?? "画面の外")}`);
      }
      return out;
    });
  let last: string[] = [];
  await expect.poll(async () => (last = await probe()), { timeout: 3000 }).toEqual([]).catch(() => {});
  return last;
}

test.describe("17. 必須 2: 料金表の 2 番目以降のカテゴリの道具が、前のカテゴリの「＋ 追加」に隠れない", () => {
  for (const variant of ["list", "columns", "photo"] as const) {
    for (const width of [320, 390, 1100, 1920]) {
      test(`${variant} 幅 ${width}: 道具の全ボタンが押せ、押した結果が合う`, async ({ page }) => {
        await setSavedVariant("pr", variant);
        await setSavedProp("direct2", "pr", "categories", ["A", "B", "C"].map((n) => priceCat(n, [priceRow(`${n}0`, variant === "photo" ? A : null), priceRow(`${n}1`, variant === "photo" ? B : null)])));
        await page.setViewportSize({ width, height: 900 });
        await page.reload();
        await selectSection(page, "pr");
        // カテゴリ 2・3 と、その行(前の「＋ 追加」のすぐ下)の道具
        for (const sel of ['[data-lp-item="categories.1"]', '[data-lp-item="categories.2"]', '[data-lp-item="categories.1.rows.0"]', '[data-lp-item="categories.2.rows.0"]']) {
          expect(await toolsReachable(page, `[data-section-id="pr"] ${sel}`), sel).toEqual([]);
        }
        // 押した結果: カテゴリ 2 の「上へ」→ 順番が B, A, C
        await page.locator('[data-section-id="pr"] [data-lp-item="categories.1"]').focus();
        await page.getByRole("button", { name: "カテゴリ 2 を上へ" }).click();
        await expect.poll(async () => (await priceCats()).map((c) => c.name)).toEqual(["B", "A", "C"]);
        // 「下へ」(カテゴリ 2 = A を下へ → B, C, A)
        await page.locator('[data-section-id="pr"] [data-lp-item="categories.1"]').focus();
        await page.getByRole("button", { name: "カテゴリ 2 を下へ" }).click();
        await expect.poll(async () => (await priceCats()).map((c) => c.name)).toEqual(["B", "C", "A"]);
        // 「下に追加」(カテゴリ 2 の下に新しいカテゴリ。行は増えない)
        await page.locator('[data-section-id="pr"] [data-lp-item="categories.1"]').focus();
        await page.getByRole("button", { name: "カテゴリ 2 の下に追加" }).click();
        await expect.poll(async () => (await priceCats()).map((c) => c.name)).toHaveLength(4);
        expect((await priceCats()).map((c) => c.rows.length)).toEqual([2, 2, expect.any(Number), 2]);
        expect((await priceCats()).map((c) => c.name)[1]).toBe("C");
      });
    }
  }
});

test.describe("17b. 全部の種類のセクション: 一覧の項目の道具が、全部押せる(幅 320・390・1100・1920)", () => {
  for (const width of [320, 390, 1100, 1920]) {
    test(`幅 ${width}`, async ({ page }) => {
      test.setTimeout(240_000);
      const types = LP_SECTION_TYPES.filter((t) => t !== "hero");
      const doc = pageDoc("direct2");
      const all = types.map((t, i) => newSection(t, `a${i}`));
      const c = await openDb();
      await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify({ ...doc, sections: all }), PAGE_ID.direct2] });
      c.close();
      await page.setViewportSize({ width, height: 900 });
      await page.reload();
      const bad: string[] = [];
      let checked = 0;
      for (const [i, s] of all.entries()) {
        const el = page.locator(`[data-section-id="a${i}"]`);
        await el.scrollIntoViewIfNeeded();
        await el.locator("[contenteditable]").first().click({ force: true, timeout: 5000 }).catch(() => {});
        const paths = await el.locator("[data-lp-item]").evaluateAll((els) => els.map((e) => e.getAttribute("data-lp-item") ?? ""));
        // 一覧ごとに、先頭・2 番目・最後の項目
        const byList = new Map<string, string[]>();
        for (const p of paths) byList.set(p.replace(/\.\d+$/, ""), [...(byList.get(p.replace(/\.\d+$/, "")) ?? []), p]);
        for (const items of byList.values()) {
          for (const p of [...new Set([items[0], items[1], items.at(-1)])].filter(Boolean)) {
            checked++;
            const r = await toolsReachable(page, `[data-section-id="a${i}"] [data-lp-item="${p}"]`).catch((e) => [`道具が出ない: ${String(e).slice(0, 60)}`]);
            if (r.length) bad.push(`${s.type} ${p}: ${r.join(" / ")}`);
          }
        }
      }
      expect(bad).toEqual([]);
      expect(checked).toBeGreaterThanOrEqual(20); // 項目を見つけられずに素通りしていない
    });
  }
});

test.describe("18. 道具は、上のバーの下に隠れない / 通知は幅 320 でも 1 行で広がる", () => {
  test("画面の上端のすぐ下にある項目: 道具は、スクロール枠の見える範囲の中(上のバーの下に隠れず、下に出る)", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 700 });
    await selectSection(page, "f");
    await page.mouse.move(900, 20); // ポインタを項目の上から外す(乗せている項目の道具が優先されるため)
    const r = await page.evaluate(async () => {
      const item = document.querySelector<HTMLElement>('[data-section-id="f"] [data-lp-item="steps.1"]')!;
      let sc: HTMLElement | null = item.parentElement;
      while (sc && !(["auto", "scroll"].includes(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
      // 項目の上端が、見える範囲の上端から 10px 下になるようにスクロールする
      sc!.scrollTop += item.getBoundingClientRect().top - sc!.getBoundingClientRect().top - 10;
      item.focus({ preventScroll: true });
      // 道具が出て、位置が定まる(続けて 3 フレーム同じ位置)まで待つ。固定の時間は待たない
      await new Promise<void>((resolve, reject) => {
        const t0 = performance.now();
        let last = Number.NaN;
        let same = 0;
        const tick = () => {
          const el = document.querySelector('[role="toolbar"][data-lp-item-tools="steps.1"]');
          const top = el ? el.getBoundingClientRect().top : Number.NaN;
          same = !Number.isNaN(top) && top === last ? same + 1 : 0;
          last = top;
          if (same >= 3) resolve();
          else if (performance.now() - t0 > 8000) reject(new Error("項目の道具の位置が定まらない"));
          else requestAnimationFrame(tick);
        };
        tick();
      });
      const bar = document.querySelector('[role="toolbar"][data-lp-item-tools="steps.1"]')!.getBoundingClientRect();
      return { barTop: bar.top, barBottom: bar.bottom, scTop: sc!.getBoundingClientRect().top, scBottom: sc!.getBoundingClientRect().bottom, itemTop: item.getBoundingClientRect().top };
    });
    expect(r.barTop).toBeGreaterThanOrEqual(r.scTop);
    expect(r.barBottom).toBeLessThanOrEqual(r.scBottom);
    expect(r.barTop).toBeGreaterThan(r.itemTop - 1); // 項目の上(バーの下に隠れる側)ではなく、項目の下・内側
  });

  test("幅 320: セクションを消した通知が、細い縦長にならず、1〜2 行で画面の幅に収まる", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.reload();
    await selectSection(page, "f");
    await page.locator('[data-section-id="f"] [data-lp-opsbar]').getByRole("button", { name: "削除", exact: true }).click();
    const n = page.locator("[data-lp-notice]");
    await expect(n).toBeVisible();
    const b = (await n.boundingBox())!;
    expect(b.width).toBeGreaterThan(240);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(320);
    expect(b.height).toBeLessThan(110);
  });
});
