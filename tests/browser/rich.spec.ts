// 太字とリンク(段階 1)を、本物の Chromium で確かめる: 付ける・外す・保存して再読み込み・公開ページの見え方・リンクの行き先・キーボードだけの操作・スマホ幅の道具の位置。
// 画面上の欄は、フォーカスの間だけ記号(**太字** と [文字](行き先))を見せ、外すと見た目どおりに戻る
import type { Page } from "@playwright/test";
import { expect, field, openDb, openEditor, publishDirect, resetPage, savedProps, select, selection, setSavedProp, test, typed, waitSaved } from "./fixtures";
import { PAGE_ID, PAGE_SLUG } from "./docs";

const MOD = "ControlOrMeta";
const body = (page: Page) => field(page, "本文を入力", 0);
const heading = (page: Page) => field(page, "見出しを入力", 0);
const TEXT = "お電話か予約ページからご連絡ください。";

/** 欄の中の文字を、文字列で探して選ぶ */
async function pick(page: Page, needle: string) {
  const t = await typed(body(page));
  const i = t.indexOf(needle);
  expect(i, `「${needle}」が欄の中に無い`).toBeGreaterThanOrEqual(0);
  await select(body(page), i, i + needle.length);
}
const toolbar = (page: Page) => page.getByRole("toolbar", { name: "文字の装飾" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "リンクを付ける" });
test.beforeEach(async ({ page }) => {
  await resetPage("rich");
  await openEditor(page, "rich");
});

test.describe("太字", () => {
  test("文字を選ぶと道具が出て、B で記号が前後に入る。もう一度押すと外れる", async ({ page }) => {
    await pick(page, "予約ページ");
    await expect(toolbar(page)).toBeVisible();
    const bold = toolbar(page).getByRole("button", { name: "太字" });
    await expect(bold).toHaveAttribute("aria-pressed", "false");
    await bold.click();
    expect(await typed(body(page))).toBe("お電話か**予約ページ**からご連絡ください。");
    // 範囲は選んだまま(記号の内側)で、押された状態になる
    await expect(bold).toHaveAttribute("aria-pressed", "true");
    expect(await selection(body(page))).toEqual({ start: 6, end: 11 });
    await bold.click();
    expect(await typed(body(page))).toBe(TEXT);
    await expect(bold).toHaveAttribute("aria-pressed", "false");
  });

  test("フォーカスを外すと、記号が見た目の太字になる。もう一度入ると記号が見える", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "太字" }).click();
    await page.keyboard.press("Escape"); // 欄から出る
    const strong = body(page).locator("strong");
    await expect(strong).toHaveText("予約ページ");
    expect(await strong.evaluate((el) => getComputedStyle(el).fontWeight)).toMatch(/^(600|700)$/);
    expect(await body(page).evaluate((el) => el.textContent)).toBe("お電話か予約ページからご連絡ください。"); // 記号は見えない
    // 太字の文字を押すと、押した場所の記号の位置にカーソルが入り、記号が見える
    await strong.click();
    expect(await body(page).locator("strong").count()).toBe(0);
    expect(await typed(body(page))).toBe("お電話か**予約ページ**からご連絡ください。");
    const sel = await selection(body(page));
    expect(sel?.start).toBe(sel?.end);
    expect(sel!.start).toBeGreaterThanOrEqual(7);
    expect(sel!.start).toBeLessThanOrEqual(13);
  });

  test("⌘/Ctrl + B でも付く・外れる。見出し(対象でない欄)では何も起きない", async ({ page }) => {
    await pick(page, "お電話");
    await page.keyboard.press(`${MOD}+B`);
    expect(await typed(body(page))).toBe("**お電話**か予約ページからご連絡ください。");
    await page.keyboard.press(`${MOD}+B`);
    expect(await typed(body(page))).toBe(TEXT);
    await select(heading(page), 0, 2);
    await page.keyboard.press(`${MOD}+B`);
    expect(await typed(heading(page))).toBe("太字とリンク");
    expect(await heading(page).locator("b, strong").count()).toBe(0);
    await expect(toolbar(page)).toHaveCount(0); // 見出しでは道具が出ない
  });

  test("保存して再読み込みしても、太字のまま。保存値は記号の入った文字列", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "太字" }).click();
    await waitSaved(page);
    expect((await savedProps("rich", "r1")).body).toBe("お電話か**予約ページ**からご連絡ください。");
    await page.reload();
    await expect(body(page).locator("strong")).toHaveText("予約ページ");
  });

  test("元に戻す: 太字を付けた変更は、1 回の元に戻すで戻る", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "太字" }).click();
    await page.keyboard.press(`${MOD}+Z`);
    expect(await typed(body(page))).toBe(TEXT);
  });

  test("文字数の上限: 記号を足すと超えるときは、変えずに知らせる。道具に残りの字数が出る", async ({ page }) => {
    const long = "あ".repeat(1998);
    await select(body(page), 0, TEXT.length);
    await page.evaluate((t) => navigator.clipboard.writeText(t), long).catch(() => {});
    await setSavedProp("rich", "r1", "body", long);
    await page.reload();
    await select(body(page), 10, 11);
    await expect(toolbar(page)).toContainText("残り 2 字（記号を含みます）");
    await page.keyboard.press(`${MOD}+B`); // 記号 4 字を足すと 2002 字(上限 2000)
    expect(await typed(body(page))).toBe(long);
    await expect(page.getByText("文字数の上限のため、太字の記号を足せません")).toBeVisible();
  });

  test("文字数の上限: 太字の真ん中を外すと記号が増えて超えるときは、「足せません」ではなく「外せません」と知らせる", async ({ page }) => {
    const value = `**${"あ".repeat(1996)}**`; // ちょうど 2000 字。真ん中の 1 字の太字を外すと、記号が 4 字増える
    await setSavedProp("rich", "r1", "body", value);
    await page.reload();
    await select(body(page), 1000, 1001);
    // 選んだ文字が見える範囲の外にあると道具は隠れる(それが仕様)。文字を打って選んだ場合と同じく、見える所へ運ぶ
    await page.evaluate(() => {
      const sc = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
      const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
      const b = sc.getBoundingClientRect();
      sc.scrollTop += r.top - b.top - sc.clientHeight / 3;
    });
    await expect(toolbar(page).getByRole("button", { name: "太字" })).toHaveAttribute("aria-pressed", "true");
    await toolbar(page).getByRole("button", { name: "太字" }).click();
    expect(await typed(body(page))).toBe(value);
    await expect(page.getByText("文字数の上限のため、太字を外せません")).toBeVisible();
    await expect(page.getByText("太字の記号を足せません")).toHaveCount(0);
  });
});

test.describe("装飾を外したあと、文字として書いた記号が装飾にならない(書き戻しの往復)", () => {
  const links = (page: Page) => body(page).locator("a");
  test("太字を外す: 操作していない「\\[B](/menu)」(文字として書いたリンクの形)は、リンクにならず、見た目も文字のまま", async ({ page }) => {
    await setSavedProp("rich", "r1", "body", "**A** \\[B](/menu)");
    await page.reload();
    await pick(page, "A");
    await toolbar(page).getByRole("button", { name: "太字" }).click();
    await page.keyboard.press("Escape"); // 欄を出る(記号が見た目に戻る)
    await expect(links(page)).toHaveCount(0);
    expect(await body(page).evaluate((el) => el.textContent)).toBe("A [B](/menu)");
    await waitSaved(page);
    const saved = String((await savedProps("rich", "r1")).body);
    expect(saved).not.toMatch(/(^|[^\\])\[B\]\(\/menu\)/); // 保存値に、エスケープの無いリンクの形が無い
    await page.reload();
    await expect(links(page)).toHaveCount(0);
    expect(await body(page).evaluate((el) => el.textContent)).toBe("A [B](/menu)");
  });

  test("リンクを外す: 操作していない「\\[B](/menu)」は、リンクにならない", async ({ page }) => {
    await setSavedProp("rich", "r1", "body", "[A](/t-input) \\[B](/menu)");
    await page.reload();
    await links(page).first().click(); // 押すと記号の形に戻り、カーソルがリンクの中に入る
    const chip = page.getByRole("group", { name: "リンク" });
    await expect(chip).toBeVisible();
    await chip.getByRole("button", { name: "外す" }).click();
    await heading(page).click(); // 別の欄へ移る(本文の記号が見た目に戻る。このとき保存時の整えも通る)
    await expect(links(page)).toHaveCount(0);
    expect(await body(page).evaluate((el) => el.textContent)).toBe("A [B](/menu)");
    await waitSaved(page);
    await page.reload();
    await expect(links(page)).toHaveCount(0);
  });
});

test.describe("リンク", () => {
  test("URL: 選んで「リンク」→ URL を入れて反映。保存値は [文字](URL)。外すと見た目のリンクになる", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole("radio", { name: "URL" }).check({ force: true });
    await dialog(page).getByRole("textbox", { name: "URL" }).fill("example.com/book");
    await expect(dialog(page)).toContainText("できあがるリンク: https://example.com/book");
    await dialog(page).getByRole("button", { name: "反映" }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await typed(body(page))).toBe("お電話か[予約ページ](https://example.com/book)からご連絡ください。");
    await page.keyboard.press("Escape");
    const a = body(page).locator("a");
    await expect(a).toHaveText("予約ページ");
    await expect(a).toHaveAttribute("href", "https://example.com/book");
    await expect(a).toHaveAttribute("target", "_blank");
    await expect(a).toHaveAttribute("rel", "noopener noreferrer");
    // 編集画面では、リンクを押しても移動しない
    const url = page.url();
    await a.click();
    expect(page.url()).toBe(url);
  });

  test("このサイトのページ・電話・メール: 行き先が正しい形で入る", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    await dialog(page).getByRole("radio", { name: "電話" }).check({ force: true });
    await dialog(page).getByRole("textbox", { name: "電話番号" }).fill("０３-1234-5678");
    await dialog(page).getByRole("button", { name: "反映" }).click();
    expect(await typed(body(page))).toBe("お電話か[予約ページ](tel:03-1234-5678)からご連絡ください。");
    // 同じ欄のリンクを、メールに変える(リンクの中にカーソル → 札の「編集」)
    await select(body(page), 10);
    await page.getByRole("group", { name: "リンク" }).getByRole("button", { name: "編集" }).click();
    await dialog(page).getByRole("radio", { name: "メール" }).check({ force: true });
    await dialog(page).getByRole("textbox", { name: "メールアドレス" }).fill("info@example.com");
    await dialog(page).getByRole("button", { name: "反映" }).click();
    expect(await typed(body(page))).toBe("お電話か[予約ページ](mailto:info@example.com)からご連絡ください。");
    // このサイトのページ(下書きのページも選べる)
    await select(body(page), 10);
    await page.getByRole("group", { name: "リンク" }).getByRole("button", { name: "編集" }).click();
    await dialog(page).getByRole("radio", { name: "このサイトのページ" }).check({ force: true });
    const pages = dialog(page).getByRole("combobox", { name: "ページ" });
    const opts = await pages.locator("option").allTextContents();
    await pages.selectOption({ index: opts.findIndex((o) => o.includes("テスト input")) });
    await expect(dialog(page)).toContainText("できあがるリンク: /"); // 確認用の 1 行は、行き先の URL(ホームは「/」)
    await expect(dialog(page)).not.toContainText("page:");
    await dialog(page).getByRole("button", { name: "反映" }).click();
    // 保存するのは URL ではなくページの番号(URL 名を変えても、リンクが切れない)
    expect(await typed(body(page))).toBe(`お電話か[予約ページ](page:${PAGE_ID.input})からご連絡ください。`);
    // もう一度開くと、そのページが選ばれている。札には URL が出る
    await select(body(page), 10);
    const chip = page.getByRole("group", { name: "リンク" });
    await expect(chip).toContainText("/");
    await expect(chip).not.toContainText("page:");
    await chip.getByRole("button", { name: "編集" }).click();
    await expect(dialog(page).getByRole("radio", { name: "このサイトのページ" })).toBeChecked();
    await expect(dialog(page).getByRole("combobox", { name: "ページ" })).toHaveValue(`page:${PAGE_ID.input}`);
  });

  test("ページへのリンクは、編集画面では /admin/lp-preview/<ID> のリンク(押しても移動しない)。無いページは文字だけ", async ({ page }) => {
    await setSavedProp("rich", "r1", "body", `[予約](page:${PAGE_ID.input})と[消えた](page:999)`);
    await page.reload();
    const a = body(page).locator("a");
    await expect(a).toHaveCount(1);
    await expect(a).toHaveText("予約");
    await expect(a).toHaveAttribute("href", `/admin/lp-preview/${PAGE_ID.input}`);
    await expect(a).not.toHaveAttribute("target", "_blank"); // 同じタブ
    expect(await body(page).evaluate((el) => el.textContent)).toBe("予約と消えた"); // 記号も page: も見えない
    const url = page.url();
    await a.click();
    expect(page.url()).toBe(url);
    // 記号の形に戻ったあと、書き戻しても保存値は変わらない
    await page.keyboard.press("Escape");
    await heading(page).click();
    await expect(a).toHaveCount(1);
    expect(String((await savedProps("rich", "r1")).body)).toBe(`[予約](page:${PAGE_ID.input})と[消えた](page:999)`);
  });

  test("行き先のページが無いリンクの札: 「見つからないページ」と出て、開けない。編集するとほかのページを選び直せる", async ({ page }) => {
    await setSavedProp("rich", "r1", "body", "[消えた](page:999)です");
    await page.reload();
    await select(body(page), 1);
    const chip = page.getByRole("group", { name: "リンク" });
    await expect(chip).toContainText("見つからないページ");
    await expect(chip.getByRole("button", { name: /開く/ })).toBeDisabled();
    await chip.getByRole("button", { name: "編集" }).click();
    const sel = dialog(page).getByRole("combobox", { name: "ページ" });
    await expect(sel).toHaveValue("page:999");
    await sel.selectOption(`page:${PAGE_ID.rich}`);
    await dialog(page).getByRole("button", { name: "反映" }).click();
    expect(await typed(body(page))).toBe(`[消えた](page:${PAGE_ID.rich})です`);
  });

  test("「/」から始まる行き先を URL 欄に手で打ったものは、これまでどおり使える(URL の種類で出る)", async ({ page }) => {
    await setSavedProp("rich", "r1", "body", "お電話か[予約ページ](/t-input)からご連絡ください。");
    await page.reload();
    await select(body(page), 10);
    await page.getByRole("group", { name: "リンク" }).getByRole("button", { name: "編集" }).click();
    await expect(dialog(page).getByRole("radio", { name: "URL" })).toBeChecked();
    await expect(dialog(page).getByRole("textbox", { name: "URL" })).toHaveValue("/t-input");
    await dialog(page).getByRole("textbox", { name: "URL" }).fill("/menu");
    await dialog(page).getByRole("button", { name: "反映" }).click();
    expect(await typed(body(page))).toBe("お電話か[予約ページ](/menu)からご連絡ください。");
  });

  test("種類が「このサイトのページ」のとき、ページのリストで Enter を押すと反映される", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    const list = dialog(page).getByRole("combobox", { name: "ページ" });
    await expect(list).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveCount(0);
    expect(await typed(body(page))).toMatch(/^お電話か\[予約ページ\]\(page:\d+\)からご連絡ください。$/);
    // フォーカスは欄に戻っている
    await page.keyboard.type("!");
    expect(await typed(body(page))).toContain("!");
  });

  test("ポップオーバーの中で Tab を回す(外へは出ない)。Esc で閉じる・外を押して閉じるはそのまま", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    const inside = () => dialog(page).evaluate((d) => d.contains(document.activeElement));
    await expect(dialog(page).getByRole("combobox", { name: "ページ" })).toBeFocused();
    // 先へ(ボタンが数個・選ぶ欄・種類)より多く回しても、ずっと中にいる。一周して、選ぶ欄に戻る
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      expect(await inside(), `Tab ${i + 1} 回目で外へ出た`).toBe(true);
      seen.add(await dialog(page).evaluate(() => `${document.activeElement?.tagName}:${document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? ""}`));
    }
    expect(seen.size).toBeGreaterThanOrEqual(4); // 種類・ページ・やめる・反映 を順に通っている
    // 逆向き(Shift + Tab)も、先頭から最後へ回る
    await dialog(page).getByRole("radio", { name: "このサイトのページ" }).focus();
    await page.keyboard.press("Shift+Tab");
    expect(await inside()).toBe(true);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(await inside(), `Shift+Tab ${i + 1} 回目で外へ出た`).toBe(true);
    }
    // Esc で閉じて、欄の選択範囲へ戻る
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    expect(await selection(body(page))).toEqual({ start: 4, end: 9 });
    // 外側を押しても閉じる
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    await expect(dialog(page)).toBeVisible();
    await page.locator("[data-lp-canvas]").click({ position: { x: 4, y: 4 } });
    await expect(dialog(page)).toHaveCount(0);
  });

  test("マウスの幅でも、ポップオーバーの種類のタブとボタンの押す面は 44px。道具の B・リンクは 36px のまま", async ({ page }) => {
    await pick(page, "予約ページ");
    const bar = toolbar(page);
    for (const name of ["太字", "リンク"]) {
      const b = (await bar.getByRole("button", { name }).boundingBox())!;
      expect(b.height, `${name} の高さ`).toBeGreaterThanOrEqual(36);
      expect(b.height, `${name} の高さ(マウスは 36px のまま)`).toBeLessThan(44);
    }
    await bar.getByRole("button", { name: "リンク" }).click();
    for (const k of ["このサイトのページ", "URL", "電話", "メール"]) {
      const box = (await dialog(page).locator("label", { hasText: new RegExp(`^${k}$`) }).boundingBox())!;
      expect(box.height, `種類「${k}」の高さ`).toBeGreaterThanOrEqual(44);
    }
    for (const name of ["やめる", "反映"]) {
      const box = (await dialog(page).getByRole("button", { name, exact: true }).boundingBox())!;
      expect(box.height, `「${name}」の高さ`).toBeGreaterThanOrEqual(44);
    }
  });

  test("使えない行き先(javascript: など)は反映できない", async ({ page }) => {
    await pick(page, "予約ページ");
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    await dialog(page).getByRole("radio", { name: "URL" }).check({ force: true });
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "vbscript:x"]) {
      await dialog(page).getByRole("textbox", { name: "URL" }).fill(bad);
      await dialog(page).getByRole("button", { name: "反映" }).click();
      await expect(dialog(page)).toContainText("この形のリンクは使えません");
      expect(await typed(body(page))).toBe(TEXT);
    }
  });

  test("リンクを外す(ポップオーバーと札の両方)", async ({ page }) => {
    await setSavedProp("rich", "r1", "body", "お電話か[予約ページ](/t-input)からご連絡ください。");
    await page.reload();
    await body(page).locator("a").click(); // 押すと記号の形に戻り、カーソルがリンクの中に入る
    const chip = page.getByRole("group", { name: "リンク" });
    await expect(chip).toBeVisible();
    await chip.getByRole("button", { name: "外す" }).click();
    expect(await typed(body(page))).toBe(TEXT);
  });

  test("キーボードだけで: 範囲を選ぶ → ⌘/Ctrl+K → URL を入れて Enter → Esc で欄へ戻る", async ({ page }) => {
    await body(page).click();
    await page.keyboard.press(`${MOD}+A`);
    await page.keyboard.press("ArrowLeft"); // 先頭
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("Shift+ArrowRight");
    expect(await selection(body(page))).toEqual({ start: 3, end: 5 }); // 「予約」ではなく「か予」ではないことを下で確かめる
    const picked = (await typed(body(page))).slice(3, 5);
    await page.keyboard.press(`${MOD}+K`);
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole("radio", { name: "URL" }).focus();
    await page.keyboard.press("Space");
    await dialog(page).getByRole("textbox", { name: "URL" }).fill("https://example.com");
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveCount(0);
    expect(await typed(body(page))).toBe(TEXT.slice(0, 3) + `[${picked}](https://example.com)` + TEXT.slice(5));
    // フォーカスは欄に戻っている(続けて打てる)
    await page.keyboard.type("!");
    expect(await typed(body(page))).toContain("!");
    expect(await typed(body(page))).toContain("](https://example.com)");
  });

  test("Esc でポップオーバーを閉じ、欄の選択範囲へフォーカスが戻る", async ({ page }) => {
    await pick(page, "予約ページ");
    await page.keyboard.press(`${MOD}+K`);
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    expect(await selection(body(page))).toEqual({ start: 4, end: 9 });
    expect(await typed(body(page))).toBe(TEXT);
  });

  test("範囲を選んでいないとき、⌘/Ctrl+K は知らせるだけ", async ({ page }) => {
    await select(body(page), 3);
    await page.keyboard.press(`${MOD}+K`);
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText("リンクにする文字を選んでください")).toBeVisible();
  });
});

test.describe("公開ページでの見え方(同じ parseRich を通る)", () => {
  test("太字とリンクが <strong>・<a> で出る。外部は新しいタブ + noopener noreferrer、内部・電話・メールは同じタブ", async ({ page, request }) => {
    await resetPage("pubA");
    await setSavedProp("pubA", "p1", "body", "**予約**は [こちら](https://example.com/a)、[電話](tel:0312345678)、[メール](mailto:info@example.com)、[ページ](/t-input) から。");
    await publishDirect("pubA");
    const html = await (await request.get(`/${PAGE_SLUG.pubA}`)).text();
    expect(html).toContain('<strong class="lp-rich-strong">予約</strong>');
    expect(html).toMatch(/<a href="https:\/\/example\.com\/a" class="lp-rich-link" target="_blank" rel="noopener noreferrer">こちら<span class="sr-only">（新しいタブで開きます）<\/span><\/a>/);
    for (const h of ["tel:0312345678", "mailto:info@example.com", "/t-input"]) expect(html).toContain(`<a href="${h}" class="lp-rich-link">`);
    await page.goto(`/${PAGE_SLUG.pubA}`);
    const link = page.getByRole("link", { name: /こちら/ });
    await expect(link).toHaveAttribute("href", "https://example.com/a");
    await expect(page.getByRole("link", { name: "ページ" })).toHaveAttribute("href", "/t-input");
  });

  test("ページへのリンク(page:<ID>)は、公開ページで /<URL 名> の同じタブのリンクになる。URL 名を変えると新しい URL。未公開・消えたページは文字だけ", async ({ page, request }) => {
    // 見るページ = pubC(公開。公開ページは 60 秒キャッシュされるので、このテストだけで使う)。行き先 = pubA(公開・URL 名を変える)、pubB(未公開)、999(無い)、input(ホーム・公開)
    for (const k of ["pubA", "pubB", "pubC", "input"] as const) await resetPage(k);
    await setSavedProp("pubC", "p1", "body", `[予約](page:${PAGE_ID.pubA})・[下書き](page:${PAGE_ID.pubB})・[消えた](page:999)・[ホーム](page:${PAGE_ID.input})・[手書き](/t-input)`);
    await publishDirect("pubC");
    await publishDirect("pubA");
    await publishDirect("input");
    const db = await openDb();
    await db.execute({ sql: "update lp_pages set slug = ? where id = ?", args: ["t-pub-a-renamed", PAGE_ID.pubA] });
    db.close();
    try {
      const html = await (await request.get(`/${PAGE_SLUG.pubC}`)).text();
      // 保存値は page:<ID>。URL 名を変えたあとの URL がそのまま入る(同じタブ = target なし)
      expect(html).toMatch(/<a href="\/t-pub-a-renamed" class="lp-rich-link">予約<\/a>/);
      expect(html).toMatch(/<a href="\/" class="lp-rich-link">ホーム<\/a>/);
      expect(html).toContain('<a href="/t-input" class="lp-rich-link">手書き</a>'); // 手で打った「/」から始まる行き先は、そのまま
      // 未公開・消えたページは、リンクにならず、文字だけ。page: も出ない
      expect(html).toContain("下書き");
      expect(html).toContain("消えた");
      expect(html).not.toContain(">下書き</a>");
      expect(html).not.toContain(">消えた</a>");
      expect(html).not.toContain("page:");
      await page.goto(`/${PAGE_SLUG.pubC}`);
      await expect(page.getByRole("link", { name: "予約" })).toHaveAttribute("href", "/t-pub-a-renamed");
    } finally {
      const db2 = await openDb();
      await db2.execute({ sql: "update lp_pages set slug = ? where id = ?", args: [PAGE_SLUG.pubA, PAGE_ID.pubA] });
      db2.close();
      for (const k of ["pubA", "pubC", "input"] as const) await resetPage(k);
    }
  });

  test("保存値に使えない行き先が混ざっていても、公開ページには出ない(HTML・属性の注入も)", async ({ request }) => {
    await resetPage("pubB");
    await setSavedProp("pubB", "p1", "body", '[押す](javascript:alert1) [x](data:text/html,aa) <img src=x onerror=alert(1)> [y](https://example.com/"onmouseover="z)');
    await publishDirect("pubB");
    const html = await (await request.get(`/${PAGE_SLUG.pubB}`)).text();
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:text/html");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("onmouseover");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("押す");
  });
});

test.describe("リンクの形に見えるだけの文字(行き先らしくない括弧)は、消えない", () => {
  const WRITTEN = "料金[注](備考)です";
  test("編集画面で打つと、欄の字も保存値も開き直したあとも打ったまま。公開ページにも同じ字が出て、リンク(a)の中には無い", async ({ page, request }) => {
    const before = await typed(body(page));
    await select(body(page), 0, before.length);
    await page.keyboard.type(WRITTEN);
    await page.keyboard.press("Escape"); // 欄を出る(ここで保存用の整えが掛かる)
    expect(await body(page).evaluate((el) => el.textContent)).toBe(WRITTEN);
    await expect(body(page).locator("a, strong")).toHaveCount(0);
    await waitSaved(page);
    expect((await savedProps("rich", "r1")).body).toBe(WRITTEN);
    await page.reload();
    expect(await body(page).evaluate((el) => el.textContent)).toBe(WRITTEN);
    expect(await typed(body(page))).toBe(WRITTEN);
    await expect(body(page).locator("a, strong")).toHaveCount(0);
    // 公開ページ(このテストだけが t-rich を公開して読む。公開ページは 60 秒キャッシュされる)
    await publishDirect("rich");
    const html = await (await request.get(`/${PAGE_SLUG.rich}`)).text();
    expect(html).toContain(WRITTEN);
    expect(html).not.toMatch(/<a [^>]*>[^<]*注/);
    await page.goto(`/${PAGE_SLUG.rich}`);
    await expect(page.getByText(WRITTEN)).toBeVisible();
    await expect(page.locator("a", { hasText: "注" })).toHaveCount(0);
  });
});

test.describe("スマホ幅・タッチ", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("道具は選んだ文字の下に出て、押す面は 44px 以上。画面からはみ出さない", async ({ page }) => {
    await openEditor(page, "rich");
    await pick(page, "予約ページ");
    const bar = toolbar(page);
    await expect(bar).toBeVisible();
    const box = (await bar.boundingBox())!;
    const sel = await body(page).evaluate(() => {
      const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    expect(box.y).toBeGreaterThan(sel.bottom - 1); // 選んだ文字の下
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    for (const name of ["太字", "リンク"]) {
      const b = (await bar.getByRole("button", { name }).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }
    // リンクのポップオーバーは、画面の幅に収まる
    await bar.getByRole("button", { name: "リンク" }).tap();
    const d = (await dialog(page).boundingBox())!;
    expect(d.x).toBeGreaterThanOrEqual(0);
    expect(d.x + d.width).toBeLessThanOrEqual(390 + 1);
    // 下の編集パネルに隠れない: ポップオーバー全体(反映・やめるのボタンまで)が、キャンバスの見える範囲に入る
    const canvas = (await page.locator("[data-lp-canvas]").boundingBox())!;
    const ok = (await dialog(page).getByRole("button", { name: "反映" }).boundingBox())!;
    await expect.poll(async () => ((await dialog(page).getByRole("button", { name: "反映" }).boundingBox())!.y + ok.height) <= canvas.y + canvas.height + 1).toBe(true);
    const top = (await dialog(page).boundingBox())!;
    expect(top.y).toBeGreaterThanOrEqual(canvas.y - 1);
  });
});

test.describe("画面の幅ごとの道具の位置(PC)", () => {
  for (const width of [1100, 1920]) {
    test(`幅 ${width}: 道具は選んだ文字の上に出る`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.reload();
      await expect(body(page)).toBeVisible();
      await pick(page, "予約ページ");
      const box = (await toolbar(page).boundingBox())!;
      const sel = await body(page).evaluate(() => window.getSelection()!.getRangeAt(0).getBoundingClientRect().top);
      expect(box.y + box.height).toBeLessThanOrEqual(sel + 1);
      const b = (await toolbar(page).getByRole("button", { name: "太字" }).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(36);
    });
  }
});

// 道具・ポップオーバーの置き場: 実測した大きさで、キャンバスの見えている範囲(下の編集パネルに隠れていない部分)の内側に置く
const LONG = "吉祥寺の小さなサロンです。ご予約はお電話かウェブからどうぞ。駅から歩いて三分、白い扉が目印です。毎週月曜日はお休みをいただいております。".repeat(2);

/** 欄の中の文字を、行ごとに(最初・最後の文字の位置と、行の上下)。欄にフォーカスが無い(記号が見えない)とき用 */
async function rowsOf(page: Page) {
  return body(page).evaluate((el) => {
    const chars: { i: number; left: number; right: number; top: number; bottom: number }[] = [];
    let i = 0;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.textContent ?? "";
      for (let k = 0; k < t.length; k++, i++) {
        const r = document.createRange();
        r.setStart(n, k);
        r.setEnd(n, k + 1);
        const b = r.getBoundingClientRect();
        if (b.width) chars.push({ i, left: b.left, right: b.right, top: b.top, bottom: b.bottom });
      }
    }
    const rows: { first: number; last: number; mid: number }[] = [];
    let cur: typeof chars = [];
    const flush = () => {
      if (!cur.length) return;
      const byX = [...cur].sort((a, b) => a.left - b.left);
      rows.push({ first: byX[0].i, last: byX[byX.length - 1].i, mid: byX[Math.floor(byX.length / 2)].i });
      cur = [];
    };
    for (const c of chars) {
      if (cur.length && Math.abs(c.top - cur[0].top) > 4) flush();
      cur.push(c);
    }
    flush();
    return rows;
  });
}

/** 部品(道具のボタン・ポップオーバー)が、キャンバスの見えている範囲の内側にあり、中心が別の部品に覆われていない */
async function expectInView(page: Page, target: ReturnType<Page["locator"]>, label: string) {
  const r = await target.evaluate((el) => {
    const sc = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
    const s = sc.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const frame = { left: Math.max(0, s.left + sc.clientLeft), right: Math.min(window.innerWidth, s.left + sc.clientLeft + sc.clientWidth), top: Math.max(0, s.top + sc.clientTop), bottom: Math.min(window.innerHeight, s.top + sc.clientTop + sc.clientHeight) };
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { b: { left: b.left, right: b.right, top: b.top, bottom: b.bottom }, frame, covered: !(hit && (el === hit || el.contains(hit))) };
  });
  expect(r.b.left, `${label}: 左端`).toBeGreaterThanOrEqual(r.frame.left - 0.5);
  expect(r.b.right, `${label}: 右端`).toBeLessThanOrEqual(r.frame.right + 0.5);
  expect(r.b.top, `${label}: 上端`).toBeGreaterThanOrEqual(r.frame.top - 0.5);
  expect(r.b.bottom, `${label}: 下端`).toBeLessThanOrEqual(r.frame.bottom + 0.5);
  expect(r.covered, `${label}: 中心が別の部品に覆われている`).toBe(false);
}

test.describe("道具の置き場(見えている範囲の内側)", () => {
  /** 道具の B・リンクが見えている範囲の内側にあり、覆われておらず、実際に押せる(押して確かめる) */
  async function expectUsable(page: Page, label: string) {
    const bar = toolbar(page);
    await expect(bar).toBeVisible();
    const bold = bar.getByRole("button", { name: "太字" });
    const link = bar.getByRole("button", { name: "リンク" });
    await expect(bar).toContainText("残り"); // 「残り N 字」の行を含む幅で測る
    await expectInView(page, bold, `${label} B`);
    await expectInView(page, link, `${label} リンク`);
    await expectInView(page, bar, `${label} 道具全体`);
    const before = await typed(body(page));
    await bold.click(); // 本物のマウスで押す(別の部品に覆われていれば、ここで止まる)
    expect(await typed(body(page)), `${label}: B を押せた`).not.toBe(before);
    await link.click();
    await expect(dialog(page)).toBeVisible();
    await expectInView(page, dialog(page), `${label} ポップオーバー`);
    await expectInView(page, dialog(page).getByRole("button", { name: "反映" }), `${label} 反映`);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
  }

  for (const width of [320, 390, 1100]) {
    test(`幅 ${width}: 行の右端の 1 文字を選ぶ → B もリンクも見えている範囲の内側で押せる`, async ({ page }) => {
      await setSavedProp("rich", "r1", "body", LONG);
      await page.setViewportSize({ width, height: 800 });
      await page.reload();
      await expect(body(page)).toBeVisible();
      const rows = await rowsOf(page);
      expect(rows.length).toBeGreaterThan(1);
      await select(body(page), rows[0].last, rows[0].last + 1);
      await expectUsable(page, `幅 ${width} 右端`);
    });

    test(`幅 ${width}: 行の左端の 1 文字を選ぶ → 同じ`, async ({ page }) => {
      await setSavedProp("rich", "r1", "body", LONG);
      await page.setViewportSize({ width, height: 800 });
      await page.reload();
      await expect(body(page)).toBeVisible();
      const rows = await rowsOf(page);
      await select(body(page), rows[0].first, rows[0].first + 1);
      await expectUsable(page, `幅 ${width} 左端`);
    });
  }

  test("見える範囲が低く、ポップオーバーの自然な高さより小さくても、収まる(中が動き、「やめる」「反映」はいつも見える)", async ({ page }) => {
    await setSavedProp("rich", "r1", "body", LONG);
    await page.setViewportSize({ width: 320, height: 440 }); // キャンバスの見える範囲が 150px 前後
    await page.reload();
    await expect(body(page)).toBeVisible();
    const rows = await rowsOf(page);
    await select(body(page), rows[0].mid, rows[0].mid + 1);
    await expect(toolbar(page)).toBeVisible();
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    await expect(dialog(page)).toBeVisible();
    const frame = await page.evaluate(() => {
      const r = document.querySelector("[data-lp-canvas]")!.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    const box = (await dialog(page).boundingBox())!;
    // テストの前提: 自然な高さが見える範囲より大きい(中の上の部分が、はみ出して動く)
    expect(await dialog(page).evaluate((d) => (d.querySelector(".overflow-y-auto") as HTMLElement).scrollHeight > (d.querySelector(".overflow-y-auto") as HTMLElement).clientHeight)).toBe(true);
    await expectInView(page, dialog(page), "ポップオーバー");
    await expectInView(page, dialog(page).getByRole("button", { name: "反映" }), "反映");
    await expectInView(page, dialog(page).getByRole("button", { name: "やめる" }), "やめる");
    expect(box.height).toBeLessThanOrEqual(frame.bottom - frame.top);
    // 中でスクロールしても、操作できる(URL の種類に替えて入れて反映)
    await dialog(page).getByRole("radio", { name: "URL" }).check({ force: true });
    await dialog(page).getByRole("textbox", { name: "URL" }).fill("https://example.com/x");
    await dialog(page).getByRole("button", { name: "反映" }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await typed(body(page))).toContain("](https://example.com/x)");
  });

  for (const width of [320, 390]) {
    test(`幅 ${width}: 選んだ文字が編集パネルの裏へ隠れたら道具は隠れ(押せる面を残さない)、見える所へ戻ると、見える範囲の内側に出て押せる`, async ({ page }) => {
      // 本文を 2 倍にする: 余白が内容の量で変わる(P6a)ので、短い本文だと、選んだ文字が最初から画面の中ほどに収まり、「スクロールで隠す」前提が成り立たない
      await setSavedProp("rich", "r1", "body", LONG + LONG);
      await page.setViewportSize({ width, height: 640 });
      await page.reload();
      await expect(body(page)).toBeVisible();
      const rows = await rowsOf(page);
      const row = rows[rows.length - 2];
      await select(body(page), row.mid, row.mid + 1);
      const topOf = () =>
        page.evaluate(() => {
          const sc = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
          return window.getSelection()!.getRangeAt(0).getBoundingClientRect().top - sc.getBoundingClientRect().bottom;
        });
      // 選んだ文字がキャンバスの下端より下(編集パネルの裏)になるまで、上へスクロールする
      await page.evaluate(() => {
        const sc = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
        const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
        sc.scrollTop -= sc.getBoundingClientRect().bottom - r.top + 40;
        window.dispatchEvent(new Event("resize"));
      });
      expect(await topOf(), "テストの前提: 選んだ文字は、見える範囲の下にある").toBeGreaterThan(0);
      // 隠れている間は、押せる面も、フォーカスできる所も無い
      await expect(toolbar(page)).toHaveCount(0);
      // 選んだ文字が見える所へ戻ると、道具は見える範囲の内側に出て、押せる
      await page.evaluate(() => {
        const sc = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
        const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
        sc.scrollTop += r.top - sc.getBoundingClientRect().top - sc.clientHeight / 2;
      });
      await expectUsable(page, `幅 ${width} 文字が見える所へ戻ったとき`);
    });
  }

  for (const width of [320, 390]) {
    test(`幅 ${width}: 編集パネルが下に出ている状態で、パネルのすぐ上の行の文字を選ぶ → 道具は上に出て、見えていて押せる`, async ({ page }) => {
      await setSavedProp("rich", "r1", "body", LONG);
      await page.setViewportSize({ width, height: 640 });
      await page.reload();
      await expect(body(page)).toBeVisible();
      await select(body(page), 0); // 先にフォーカスを入れる(選び直すとき、フォーカスの移動でスクロールが動かないように)
      const rows = await rowsOf(page);
      expect(rows.length).toBeGreaterThan(3);
      const row = rows[rows.length - 2];
      // 行の下端が、キャンバスの下端(= 編集パネルの上端)から 6px 上になるまでスクロールする
      await body(page).evaluate((el, mid) => {
        const sc = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let i = 0;
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const t = n.textContent ?? "";
          if (mid < i + t.length) {
            const r = document.createRange();
            r.setStart(n, mid - i);
            r.setEnd(n, mid - i + 1);
            sc.scrollTop += r.getBoundingClientRect().bottom - (sc.getBoundingClientRect().bottom - 6);
            return;
          }
          i += t.length;
        }
      }, row.mid);
      await select(body(page), row.mid, row.mid + 1);
      const canvasBottom = await page.evaluate(() => document.querySelector("[data-lp-canvas]")!.getBoundingClientRect().bottom);
      const sel = await body(page).evaluate(() => {
        const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      });
      expect(canvasBottom - sel.bottom, "選んだ文字は、パネルのすぐ上にある").toBeGreaterThanOrEqual(0);
      expect(canvasBottom - sel.bottom, "選んだ文字は、パネルのすぐ上にある").toBeLessThan(20);
      // 下に置くとパネルに隠れるので、上に出る
      await expect(toolbar(page)).toBeVisible();
      const bar = (await toolbar(page).boundingBox())!;
      expect(bar.y + bar.height).toBeLessThanOrEqual(sel.top + 1);
      await expectUsable(page, `幅 ${width} パネルの上の行`);
    });
  }
});

// 文字を選んだあとに、キャンバスをスクロールしても、道具・リンクの入力は見えている範囲の内側にあり、押せる(選んだ文字が範囲の外へ出た道具は隠れ、戻ると出る)
test.describe("道具のスクロール追従", () => {
  const tools = (page: Page) => page.locator('[role="toolbar"][aria-label="文字の装飾"]');
  const VIEWS = [
    { width: 320, height: 640, repeat: 3 },
    { width: 390, height: 844, repeat: 3 },
    { width: 1100, height: 600, repeat: 9 }, // 1 行が長いので、深い行まで届くよう、文章を長くする
  ];

  /** 本文を長くして、深い行の 1 文字を選ぶ(スクロールで、見える範囲のどこにでも置ける) */
  async function selectDeep(page: Page, view: { width: number; height: number; repeat: number }) {
    await setSavedProp("rich", "r1", "body", LONG.repeat(view.repeat));
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.reload();
    await expect(body(page)).toBeVisible();
    await select(body(page), 0);
    const rows = await rowsOf(page);
    expect(rows.length).toBeGreaterThan(5);
    const row = rows[rows.length - 3];
    await select(body(page), row.mid, row.mid + 1);
  }
  /** 選んだ文字の上端が、見える範囲(キャンバス)の上端から y(px)の所に来るまでスクロールする。できた位置を返す */
  async function scrollTargetTo(page: Page, y: number) {
    return page.evaluate((want) => {
      const sc = document.querySelector<HTMLElement>("[data-lp-canvas]")!;
      const top = sc.getBoundingClientRect().top + sc.clientTop;
      const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
      sc.scrollTop += r.top - top - want;
      return { got: window.getSelection()!.getRangeAt(0).getBoundingClientRect().top - top, height: sc.clientHeight };
    }, y);
  }
  const frameHeight = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>("[data-lp-canvas]")!.clientHeight);
  /** 置き直し(1 フレーム後)まで待って、道具の全部が見える範囲の内側にあり、覆われていない */
  async function expectToolsInView(page: Page, label: string) {
    await expect(async () => {
      await expectInView(page, tools(page), `${label} 道具全体`);
      await expectInView(page, tools(page).getByRole("button", { name: "太字" }), `${label} B`);
      await expectInView(page, tools(page).getByRole("button", { name: "リンク" }), `${label} リンク`);
    }).toPass({ timeout: 5000 });
  }
  /** 本物のクリックで B を押せて、リンクの入力も開く(閉じて終わる) */
  async function clickBoth(page: Page, label: string) {
    const before = await typed(body(page));
    await tools(page).getByRole("button", { name: "太字" }).click();
    expect(await typed(body(page)), `${label}: B を押せた`).not.toBe(before);
    await tools(page).getByRole("button", { name: "リンク" }).click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
  }

  for (const view of VIEWS) {
    test.describe(`幅 ${view.width}×${view.height}`, () => {
      test("選んだあとに、文字が見える範囲の下端の近くまでスクロールで動いても(QA の再現)、道具は上に出て、押せる", async ({ page }) => {
        await selectDeep(page, view);
        const H = await frameHeight(page);
        await scrollTargetTo(page, H - 190); // 下に道具が出る余裕のある位置で選んだ状態にする(選び直して、下に出させる)
        await select(body(page), (await selection(body(page)))!.start, (await selection(body(page)))!.end);
        await expect(tools(page)).toBeVisible();
        const moved = await scrollTargetTo(page, H - 22); // 170px 前後を戻すスクロール: 文字は下端の近く(パネルの上)
        expect(Math.abs(moved.got - (H - 22)), "テストの前提: 位置まで動かせた").toBeLessThan(3);
        await expectToolsInView(page, `幅 ${view.width} 下端の近く`);
        const bar = (await tools(page).boundingBox())!;
        const textTop = await body(page).evaluate(() => window.getSelection()!.getRangeAt(0).getBoundingClientRect().top);
        expect(bar.y + bar.height, "道具は選んだ文字の上").toBeLessThanOrEqual(textTop + 1);
        await clickBoth(page, `幅 ${view.width} 下端の近く`);
      });

      test("反対向き: 文字が見える範囲の上端の近くまで動いても、道具は下に出て、押せる", async ({ page }) => {
        await selectDeep(page, view);
        const H = await frameHeight(page);
        await scrollTargetTo(page, H - 22);
        await select(body(page), (await selection(body(page)))!.start, (await selection(body(page)))!.end);
        await expect(tools(page)).toBeVisible();
        const moved = await scrollTargetTo(page, 24); // 上へ送るスクロール
        expect(Math.abs(moved.got - 24), "テストの前提: 位置まで動かせた").toBeLessThan(3);
        await expectToolsInView(page, `幅 ${view.width} 上端の近く`);
        const bar = (await tools(page).boundingBox())!;
        const textBottom = await body(page).evaluate(() => window.getSelection()!.getRangeAt(0).getBoundingClientRect().bottom);
        expect(bar.y, "道具は選んだ文字の下").toBeGreaterThanOrEqual(textBottom - 1);
        await clickBoth(page, `幅 ${view.width} 上端の近く`);
      });

      test("選んだ文字が見える範囲の外へ出たら道具は隠れ(見えないボタンにフォーカスも押す面も残らない)、戻ると出る", async ({ page }) => {
        await selectDeep(page, view);
        const H = await frameHeight(page);
        await scrollTargetTo(page, H / 2);
        await expect(tools(page)).toBeVisible();
        for (const out of [H + 80, -120]) {
          await scrollTargetTo(page, out); // 下(パネルの裏)・上(スクロールの外)
          await expect(tools(page)).toBeHidden();
          // 隠れているあいだは inert + visibility: hidden: フォーカスも、押す面も無い
          const st = await tools(page).evaluate((el) => ({ inert: el.hasAttribute("inert"), vis: getComputedStyle(el).visibility, hit: (() => { const r = el.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h ? el.contains(h) : false; })() }));
          expect(st).toEqual({ inert: true, vis: "hidden", hit: false });
          expect(await page.evaluate(() => document.activeElement?.closest('[role="toolbar"]') !== null)).toBe(false);
          expect(await selection(body(page)), "選択範囲は変わらない").not.toBeNull();
          await scrollTargetTo(page, H / 2); // 戻る
          await expect(tools(page)).toBeVisible();
          await expectToolsInView(page, `幅 ${view.width} 戻ったあと`);
        }
        await clickBoth(page, `幅 ${view.width} 戻ったあと`);
      });

      test("リンクの入力を開いたままスクロール(Code reviewer の再現): 入力・4 つのタブ・やめる・反映が見える範囲の内側にあり、押せる。フォーカスは見える部品。選んだ文字が外へ出ても閉じない", async ({ page }) => {
        await selectDeep(page, view);
        const H = await frameHeight(page);
        await scrollTargetTo(page, H / 2);
        await select(body(page), (await selection(body(page)))!.start, (await selection(body(page)))!.end);
        await tools(page).getByRole("button", { name: "リンク" }).click();
        await expect(dialog(page)).toBeVisible();
        await dialog(page).getByRole("radio", { name: "URL" }).check({ force: true });
        await dialog(page).getByRole("textbox", { name: "URL" }).fill("example.com/keep"); // 入力中の内容
        const parts = async (label: string) => {
          await expect(async () => {
            await expectInView(page, dialog(page), `${label} ポップオーバー`);
            for (const k of ["このサイトのページ", "URL", "電話", "メール"]) await expectInView(page, dialog(page).locator("label", { hasText: new RegExp(`^${k}$`) }), `${label} タブ「${k}」`);
            await expectInView(page, dialog(page).getByRole("textbox", { name: "URL" }), `${label} 入力`);
            await expectInView(page, dialog(page).getByRole("button", { name: "やめる", exact: true }), `${label} やめる`);
            await expectInView(page, dialog(page).getByRole("button", { name: "反映", exact: true }), `${label} 反映`);
          }).toPass({ timeout: 5000 });
          // フォーカスは、見えている部品(ポップオーバーの中)にある
          await expectInView(page, page.locator(":focus"), `${label} フォーカス`);
          expect(await dialog(page).evaluate((d) => d.contains(document.activeElement))).toBe(true);
        };
        await parts("開いた直後");
        for (const [i, y] of [H - 22, 24, H + 120, -160, H / 2].entries()) {
          await scrollTargetTo(page, y);
          await parts(`スクロール ${i + 1}(文字の上端 y=${Math.round(y)})`);
        }
        // 入力中の内容は残っていて、本物のクリックで「反映」できる
        await expect(dialog(page).getByRole("textbox", { name: "URL" })).toHaveValue("example.com/keep");
        await dialog(page).getByRole("button", { name: "反映", exact: true }).click();
        await expect(dialog(page)).toHaveCount(0);
        expect(await typed(body(page))).toContain("](https://example.com/keep)");
      });
    });
  }
});

// リンクの入力を開いたまま、見える高さが縮んだとき(編集パネル・ウィンドウの高さ・画面キーボード)。
// 決めた形: パネルの高さは実際の見える範囲までにする(下限なし)。フォーカスのある欄は、パネルの中の見える位置へ運ぶ。
// 欄が 1 つも見えない高さなら、ボタンの行の固定をやめ、全体を 1 つのスクロールにする(Tab・スクロールですべてに届く)。入力中の内容は残り、閉じない
test.describe("リンクの入力の、見える高さが縮んだとき", () => {
  const WIDTH = 1100;
  /** キャンバスの見える高さ(clientHeight)がちょうど h になるよう、画面の高さを変える(キャンバスの外の高さは、画面の高さに関わらず一定) */
  async function setFrame(page: Page, h: number) {
    const chrome = await page.evaluate(() => window.innerHeight - document.querySelector<HTMLElement>("[data-lp-canvas]")!.clientHeight);
    await page.setViewportSize({ width: WIDTH, height: h + chrome });
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLElement>("[data-lp-canvas]")!.clientHeight)).toBe(h);
  }
  /** 見える範囲(キャンバス)に、部品の全体が収まっていて、中心が覆われていない(スクロールは待たない) */
  const inView = (page: Page, loc: ReturnType<Page["locator"]>, label: string) => expectInView(page, loc, label);
  /** 本文の文字を選び、リンクの入力を開く。field = フォーカスのある欄(ページを選ぶ欄 / URL の欄) */
  async function openPop(page: Page, field: "page" | "url") {
    await setSavedProp("rich", "r1", "body", LONG);
    await page.setViewportSize({ width: WIDTH, height: 700 });
    await page.reload();
    await expect(body(page)).toBeVisible();
    await select(body(page), 2, 8);
    await toolbar(page).getByRole("button", { name: "リンク" }).click();
    await expect(dialog(page)).toBeVisible();
    if (field === "page") {
      const sel = dialog(page).getByRole("combobox", { name: "ページ" });
      const values = await sel.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
      expect(values.length).toBeGreaterThan(1);
      await sel.selectOption(values[1]); // 入力中の内容 = 2 番目のページ
      await sel.focus();
      return { control: sel, expectValue: values[1], result: `](${values[1]})` };
    }
    await dialog(page).getByRole("radio", { name: "URL" }).check({ force: true });
    const url = dialog(page).getByRole("textbox", { name: "URL" });
    await url.fill("example.com/keep"); // 入力中の内容
    return { control: url, expectValue: "example.com/keep", result: "](https://example.com/keep)" };
  }
  const isFocused = (loc: ReturnType<Page["locator"]>) => loc.evaluate((el) => el === document.activeElement);

  for (const field of ["page", "url"] as const) {
    const label = field === "page" ? "ページを選ぶ欄" : "URL の欄";

    test(`${label}にフォーカス: 高さ 300 → 150 に縮めても、欄・やめる・反映が見える範囲の内側にあり、押せる。入力中の内容は残る`, async ({ page }) => {
      const part = await openPop(page, field);
      await setFrame(page, 300);
      const { control } = part;
      await expect(async () => {
        await inView(page, dialog(page), "300 ポップオーバー");
        await inView(page, control, "300 欄");
      }).toPass({ timeout: 5000 });
      await setFrame(page, 150);
      await expect(async () => {
        await inView(page, dialog(page), "150 ポップオーバー");
        await inView(page, control, "150 フォーカスのある欄"); // 「やめる・反映」の行の下に隠れない
        await inView(page, dialog(page).getByRole("button", { name: "やめる", exact: true }), "150 やめる");
        await inView(page, dialog(page).getByRole("button", { name: "反映", exact: true }), "150 反映");
      }).toPass({ timeout: 5000 });
      expect(await isFocused(control), "フォーカスは欄に残っている").toBe(true);
      await expect(dialog(page)).toBeVisible(); // 閉じない
      // ボタンの行は固定のまま(全体のスクロールにはならない)
      expect(await dialog(page).evaluate((d) => d.hasAttribute("data-short"))).toBe(false);
      await expect(control).toHaveValue(part.expectValue);
      await dialog(page).getByRole("button", { name: "反映", exact: true }).click(); // 本物のクリック
      await expect(dialog(page)).toHaveCount(0);
      expect(await typed(body(page))).toContain(part.result);
    });

    test(`${label}にフォーカス: 見える高さが 120 未満(100)でも、パネルは見える範囲に収まり、欄が見え、Tab とスクロールで やめる・反映・タブへ届く。入力中の内容は残る`, async ({ page }) => {
      const part = await openPop(page, field);
      const { control } = part;
      await setFrame(page, 100);
      await expect(async () => {
        await inView(page, dialog(page), "100 ポップオーバー(下限 120 を置かない)");
        await inView(page, control, "100 フォーカスのある欄");
      }).toPass({ timeout: 5000 });
      // 欄が 1 つも見えない高さ: ボタンの行の固定をやめ、全体が 1 つのスクロール
      expect(await dialog(page).evaluate((d) => ({ short: d.hasAttribute("data-short"), overflow: getComputedStyle(d).overflowY, scrolls: d.scrollHeight > d.clientHeight }))).toEqual({ short: true, overflow: "auto", scrolls: true });
      expect(await dialog(page).evaluate((d) => d.getBoundingClientRect().height)).toBeLessThanOrEqual(100);
      // Tab で やめる → 反映。フォーカスのあるボタンは、いつも見える範囲の内側(押す前にスクロールで見える)
      await page.keyboard.press("Tab");
      await expect(dialog(page).getByRole("button", { name: "やめる", exact: true })).toBeFocused();
      await expect(async () => inView(page, dialog(page).getByRole("button", { name: "やめる", exact: true }), "100 やめる(Tab)")).toPass({ timeout: 5000 });
      await page.keyboard.press("Tab");
      await expect(dialog(page).getByRole("button", { name: "反映", exact: true })).toBeFocused();
      await expect(async () => inView(page, dialog(page).getByRole("button", { name: "反映", exact: true }), "100 反映(Tab)")).toPass({ timeout: 5000 });
      // 一番上へ戻すと、種類のタブ 4 つも見える
      await dialog(page).evaluate((d) => (d.scrollTop = 0));
      for (const k of ["このサイトのページ", "URL", "電話", "メール"]) await inView(page, dialog(page).locator("label", { hasText: new RegExp(`^${k}$`) }), `100 タブ「${k}」`);
      await expect(control).toHaveValue(part.expectValue);
      // 反映は、本物のホイールのスクロール(パネルの中)で見える位置にして、本物のクリックで押す
      await dialog(page).hover();
      await page.mouse.wheel(0, 400);
      await expect(async () => inView(page, dialog(page).getByRole("button", { name: "反映", exact: true }), "100 反映(スクロールのあと)")).toPass({ timeout: 5000 });
      await dialog(page).getByRole("button", { name: "反映", exact: true }).click();
      await expect(dialog(page)).toHaveCount(0);
      expect(await typed(body(page))).toContain(part.result);
    });
  }

  test("縮めたあと、また広げると、ボタンの行の固定に戻る(欄・やめる・反映が見える)", async ({ page }) => {
    const { control: url } = await openPop(page, "url");
    await setFrame(page, 100);
    await expect(dialog(page)).toHaveAttribute("data-short", "");
    await setFrame(page, 400);
    await expect(dialog(page)).not.toHaveAttribute("data-short", "");
    await expect(async () => {
      await inView(page, dialog(page), "400 ポップオーバー");
      await inView(page, url, "400 欄");
      await inView(page, dialog(page).getByRole("button", { name: "反映", exact: true }), "400 反映");
    }).toPass({ timeout: 5000 });
    await expect(url).toHaveValue("example.com/keep");
  });
});
