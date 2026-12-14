// 画面上の文字の欄(EditableText)を、本物の Chromium で確かめる: 入力・Enter・貼り付け(1 行・複数行)・上限ちょうど・元に戻す・日本語入力。
// これまで、毎回の手作業の表で確かめていたもの。上限は、見出し 80 字・本文 2000 字(保存するときに切られる長さ)
import type { CDPSession, Page } from "@playwright/test";
import { expect, field, openEditor, resetPage, savedProps, select, test, typed, waitSaved } from "./fixtures";

const heading = (page: Page) => field(page, "見出しを入力");
const body = (page: Page) => field(page, "本文を入力");
const MOD = "ControlOrMeta";

test.beforeEach(async ({ page, context }) => {
  await resetPage("input");
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: process.env.BROWSER_TEST_BASE });
  await openEditor(page, "input");
});

/** クリップボードに文字を入れて、貼り付けのショートカットを押す(本物の貼り付け) */
async function paste(page: Page, text: string) {
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await page.keyboard.press(`${MOD}+V`);
}
/** 欄をクリックして、中身をすべて選ぶ */
async function selectAll(page: Page, loc: ReturnType<typeof field>) {
  await loc.click();
  await page.keyboard.press(`${MOD}+A`);
}
/** 欄の中身を、打ち直して(上限まで)入れる。上限に近い状態を作るための手段 */
async function setText(page: Page, loc: ReturnType<typeof field>, text: string) {
  await selectAll(page, loc);
  await page.keyboard.press("Delete");
  await paste(page, text);
  await expect.poll(() => typed(loc)).toBe(text);
}

test.describe("入力・Enter", () => {
  test("文字を打つと、画面と保存値に入る", async ({ page }) => {
    await heading(page).click();
    await page.keyboard.press("End");
    await page.keyboard.type("です");
    expect(await typed(heading(page))).toBe("入力の確認です");
    await waitSaved(page);
    expect((await savedProps("input", "a1")).heading).toBe("入力の確認です");
  });

  test("途中に打つと、前後の文字は残り、カーソルは打った文字の直後", async ({ page }) => {
    await select(heading(page), 2);
    await page.keyboard.type("X");
    await page.keyboard.type("Y");
    expect(await typed(heading(page))).toBe("入力XYの確認");
  });

  test("複数行の欄で Enter を押すと改行になり、保存値には \\n が入る", async ({ page }) => {
    await setText(page, body(page), "1 行目");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("2 行目");
    expect(await typed(body(page))).toBe("1 行目\n2 行目");
    await waitSaved(page);
    expect((await savedProps("input", "a1")).body).toBe("1 行目\n2 行目");
  });

  test("末尾の Enter(補助の改行)は、打った文字に数えない。続けて打てる", async ({ page }) => {
    await setText(page, body(page), "abc");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    expect(await typed(body(page))).toBe("abc\n");
    await page.keyboard.type("d");
    expect(await typed(body(page))).toBe("abc\nd");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    expect(await typed(body(page))).toBe("abc");
  });
});

test.describe("貼り付け(文字だけ)", () => {
  test("1 行の貼り付け", async ({ page }) => {
    await setText(page, heading(page), "あ");
    await page.keyboard.press("End");
    await paste(page, "いう");
    expect(await typed(heading(page))).toBe("あいう");
  });

  test("複数行の貼り付け: 複数行の欄では改行が残る", async ({ page }) => {
    await setText(page, body(page), "");
    await paste(page, "1 行目\n2 行目\n\n4 行目");
    expect(await typed(body(page))).toBe("1 行目\n2 行目\n\n4 行目");
    await waitSaved(page);
    expect((await savedProps("input", "a1")).body).toBe("1 行目\n2 行目\n\n4 行目");
  });

  test("書式つきの貼り付け(HTML)は、文字だけになる", async ({ page }) => {
    await body(page).click();
    await page.keyboard.press(`${MOD}+A`);
    await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const dt = new DataTransfer();
      dt.setData("text/plain", "文字だけ");
      dt.setData("text/html", "<b>太字</b><img src=x onerror=alert(1)><script>alert(1)</script>");
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    expect(await typed(body(page))).toBe("文字だけ");
    expect(await body(page).evaluate((el) => el.innerHTML.includes("<b>") || el.innerHTML.includes("<img"))).toBe(false);
  });
});

test.describe("上限(見出し 80 字)", () => {
  const eighty = "あ".repeat(80);
  test("上限ちょうどまで入り、1 字足しても入らない。前後の文字は消えない", async ({ page }) => {
    await setText(page, heading(page), "あ".repeat(79));
    await page.keyboard.press("End");
    await page.keyboard.type("い");
    expect(await typed(heading(page))).toBe("あ".repeat(79) + "い");
    await page.keyboard.type("う");
    expect(await typed(heading(page))).toBe("あ".repeat(79) + "い");
    await waitSaved(page);
    expect(((await savedProps("input", "a1")).heading as string).length).toBe(80);
  });

  test("上限に達した欄の途中へ打っても、入らず、末尾は切れない", async ({ page }) => {
    await setText(page, heading(page), eighty);
    await select(heading(page), 1);
    await page.keyboard.type("X");
    expect(await typed(heading(page))).toBe(eighty);
  });

  test("貼り付けは、入る分だけ入る(残り 2 字に 5 字を貼る)", async ({ page }) => {
    await setText(page, heading(page), "あ".repeat(78));
    await page.keyboard.press("End");
    await paste(page, "ABCDE");
    expect(await typed(heading(page))).toBe("あ".repeat(78) + "AB");
  });

  test("上限に達した欄で Enter を押しても、改行は入らない", async ({ page }) => {
    await setText(page, heading(page), eighty);
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    expect(await typed(heading(page))).toBe(eighty);
  });

  test("選択範囲の置き換えは、選んだ分だけ入れ替わる(上限のまま)", async ({ page }) => {
    await setText(page, heading(page), "あ".repeat(80));
    await select(heading(page), 0, 2);
    await page.keyboard.type("XY");
    expect(await typed(heading(page))).toBe("XY" + "あ".repeat(78));
  });
});

test.describe("元に戻す", () => {
  test("打った文字は、元に戻すで戻り、やり直しで復活する", async ({ page }) => {
    await heading(page).click();
    await page.keyboard.press("End");
    await page.keyboard.type("です");
    await page.keyboard.press(`${MOD}+Z`);
    expect(await typed(heading(page))).not.toBe("入力の確認です");
    await page.keyboard.press(`${MOD}+Z`);
    expect(await typed(heading(page))).toBe("入力の確認");
    await page.keyboard.press(`${MOD}+Shift+Z`);
    expect(await typed(heading(page))).toContain("入力の確認");
  });

  test("上限で一部だけ入った貼り付けも、1 回の元に戻すで貼り付け前に戻る", async ({ page }) => {
    await setText(page, heading(page), "あ".repeat(78));
    await page.keyboard.press("End");
    await paste(page, "ABCDE");
    expect(await typed(heading(page))).toBe("あ".repeat(78) + "AB");
    await page.keyboard.press(`${MOD}+Z`);
    expect(await typed(heading(page))).toBe("あ".repeat(78));
  });
});

test.describe("日本語入力(変換)", () => {
  // CDP の Input.imeSetComposition で、Chromium に本物の変換イベント(compositionstart・update・end と beforeinput)を出させる。
  // 本物の IME(OS の日本語入力)ではない。変換候補の選択・OS ごとの違いは確かめていない
  async function compose(page: Page, cdp: CDPSession, steps: string[], commit: string) {
    // 確定の合図(compositionend)を受けてから、画面の更新が 1 回終わる(2 フレーム)まで待つ。決まった時間は待たない
    await page.evaluate(() => {
      (window as unknown as { __imeEnded: Promise<void> }).__imeEnded = new Promise<void>((done) => document.addEventListener("compositionend", () => done(), { once: true, capture: true }));
    });
    for (const t of steps) await cdp.send("Input.imeSetComposition", { text: t, selectionStart: t.length, selectionEnd: t.length });
    await cdp.send("Input.insertText", { text: commit });
    await page.evaluate(async () => {
      await (window as unknown as { __imeEnded: Promise<void> }).__imeEnded;
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    });
  }

  test("確定すると文字が入り、保存値にも入る", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await setText(page, heading(page), "");
    await compose(page, cdp, ["に", "にほ", "にほん"], "日本");
    expect(await typed(heading(page))).toBe("日本");
    await waitSaved(page);
    expect((await savedProps("input", "a1")).heading).toBe("日本");
  });

  test("上限(80 字)で、入る分だけ確定し、前後の文字は消えない", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await setText(page, heading(page), "あ".repeat(79));
    await select(heading(page), 0);
    await compose(page, cdp, ["に", "にほん"], "日本");
    expect(await typed(heading(page))).toBe("日" + "あ".repeat(79));
  });

  test("上限で一部だけ入った確定も、1 回の元に戻すで変換前に戻る(持ち越し課題)", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await setText(page, heading(page), "あ".repeat(79));
    await select(heading(page), 0);
    await compose(page, cdp, ["にほん"], "日本語");
    expect(await typed(heading(page))).toBe("日" + "あ".repeat(79));
    await page.keyboard.press(`${MOD}+Z`);
    expect(await typed(heading(page))).toBe("あ".repeat(79));
  });
});
