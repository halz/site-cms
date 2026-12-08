// 太字とリンク(段階 1)を、本物の Chromium で確かめる: 付ける・外す・保存して再読み込み・公開ページの見え方・リンクの行き先・キーボードだけの操作・スマホ幅の道具の位置。
// 画面上の欄は、フォーカスの間だけ記号(**太字** と [文字](行き先))を見せ、外すと見た目どおりに戻る
import type { Page } from "@playwright/test";
import { expect, field, openEditor, publishDirect, resetPage, savedProps, select, selection, setSavedProp, test, typed, waitSaved } from "./fixtures";
import { PAGE_SLUG } from "./docs";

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
    await dialog(page).getByRole("button", { name: "反映" }).click();
    expect(await typed(body(page))).toMatch(/^お電話か\[予約ページ\]\(\/(t-input|t-rich|)\)からご連絡ください。$/);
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
