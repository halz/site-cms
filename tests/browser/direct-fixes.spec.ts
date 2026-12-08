// 直接編集(P4a)の QA・レビューの指摘を、本物の Chromium で固定する:
//  1. 写真の保存待ちのあいだに、項目を並べ替える・消す・セクションを動かす・消しても、別の項目へ写真が入らない
//  2. キーボードで操作したあとも、フォーカスが body に落ちない
//  3. ギャラリーへ複数枚を 1 回でドロップしても、元に戻すは 1 回
//  4. 幅 320 でも、項目の道具は全部が画面の中で押せる
//  5. 保存に失敗したら、元の写真に戻る / 6. 「写真を追加」が幅 390・320 で切れない
import type { FileChooser, Page } from "@playwright/test";
import { expect, openEditor, resetPage, savedProps, setSavedProp, test } from "./fixtures";
import { GALLERY_ASSETS } from "./docs";
import { colorPng } from "./pixel";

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
    // Enter でファイル選択が開くまで(画面の準備が遅くて、最初の Enter が効かないことがあるので)やり直す
    let chooser!: FileChooser;
    await expect(async () => {
      const opened = page.waitForEvent("filechooser", { timeout: 2500 });
      await frame.focus();
      await page.keyboard.press("Enter");
      chooser = await opened;
    }).toPass({ timeout: 20_000 });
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
