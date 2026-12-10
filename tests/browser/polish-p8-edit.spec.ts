// P8 の前の修正(design/polish-spec-before-p8.md)の、編集画面の項目を、本物の Chromium で確かめる。どれも、直す前のコードでは失敗する確認。
//  F3 色の帯の知らせの文字色  F11 空欄の案内の濃さ  F12 サイドバーのリンクの一覧  F13 キャンバスの、消えたページへのリンク
import type { Page } from "@playwright/test";
import { expect, openEditor, resetPage, savedProps, setSavedProp, test } from "./fixtures";
import { PAGE_ID } from "./docs";
import { THEME } from "./industry-docs";
import { BROWSER_COLOR, measureEl, measurePage, over, ratio, type Rgba } from "./polish-util";
import { install, sec } from "./rhythm-docs";

const NAVY = { kind: "brand", hex: "#1f3a68" } as const;
const WHITE = { kind: "brand", hex: "#ffffff" } as const;

// ---- F3 ----
test("F3. 色の帯の知らせの文字は #555555 以下の明るさ(各チャンネル 0x55 以下)で、地との比が 4.5:1 以上", async ({ page }) => {
  const stat = { items: [{ value: "12", unit: "年", label: "営業", caption: "" }] };
  await resetPage("style");
  await install("style", [sec("hero", "h", "center"), sec("stats", "a", "band", stat), sec("cta", "b", "band", { heading: "ご予約", body: "お待ちしています" }), sec("campaign", "ca", "card", { title: "冬のキャンペーン" })], THEME("natural"));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openEditor(page, "style");
  await page.locator('[data-section-id="ca"]').scrollIntoViewIfNeeded();
  await page.locator('[data-section-id="ca"] [contenteditable]').first().click();
  await page.getByRole("button", { name: /^色の帯/ }).first().click();
  const notice = page.locator("[data-lp-band-notice]");
  await expect(notice).toBeVisible();
  const m = (await measureEl(notice, `(el) => { ${BROWSER_COLOR} return { fg: parse(getComputedStyle(el).color), bg: bgOf(el) }; }`)) as { fg: Rgba; bg: Rgba };
  for (const c of [m.fg.r, m.fg.g, m.fg.b]) expect(Math.round(c * 255)).toBeLessThanOrEqual(0x55);
  expect(ratio(m.fg, m.bg)).toBeGreaterThanOrEqual(4.5);
});

// ---- F11 ----
test.describe("F11. 空欄の案内(placeholder)", () => {
  /** 空の見出し・本文の案内(キャンバスの ::before)と、地の比。typed = 入力した文字(不透明 100%)より薄い */
  async function canvasRatios(page: Page, ids: string[]) {
    return measurePage(page, `(ids) => { ${BROWSER_COLOR}
      return ids.map((id) => [...document.querySelectorAll('[data-section-id="' + id + '"] [contenteditable][data-placeholder]')].filter((el) => !el.textContent && !el.classList.contains("lp-eyebrow")).map((el) => {
        const cs = getComputedStyle(el, "::before"); const fg = parse(cs.color); const op = parseFloat(cs.opacity);
        return { id, name: el.getAttribute("data-placeholder"), fg, op, bg: bgOf(el), typedFg: parse(getComputedStyle(el).color), content: cs.content };
      })); }`, ids) as Promise<{ id: string; name: string; fg: Rgba; op: number; bg: Rgba; typedFg: Rgba; content: string }[][]>;
  }

  for (const [name, color] of [["紺(色の帯は濃い地)", NAVY], ["白(色の帯は反転した濃い地)", WHITE]] as const) {
    test(`キャンバス・${name}: 普通・surface・色の帯の地で、案内と地の比が 4.5:1 以上。入力した文字より薄い`, async ({ page }) => {
      await resetPage("style");
      await install("style", [sec("hero", "h", "center"), sec("concept", "c1", "center", { heading: "", body: "" }), sec("concept", "c2", "center", { heading: "", body: "" }), sec("cta", "b", "band", { heading: "", body: "" })], THEME("natural", color));
      await page.setViewportSize({ width: 1280, height: 800 });
      await openEditor(page, "style");
      const rows = await canvasRatios(page, ["c1", "c2", "b"]);
      for (const list of rows) {
        expect(list.length, "空の欄の案内がある").toBeGreaterThanOrEqual(2);
        for (const r of list) {
          expect(r.content).not.toBe("none");
          const eff = over({ ...r.fg, a: r.fg.a * r.op }, r.bg);
          expect(ratio(eff, r.bg), `${r.id}「${r.name}」の案内と地`).toBeGreaterThanOrEqual(4.5);
          expect(r.fg.a * r.op, "入力した文字(100%)より薄い").toBeLessThan(0.99);
        }
      }
    });
  }

  test("サイドバー: 欄の案内(placeholder)の色は、文字色の 68% で、欄の地に対して 4.5:1 以上", async ({ page }) => {
    await resetPage("style");
    await install("style", [sec("hero", "h", "center"), sec("campaign", "ca", "card", { title: "冬のキャンペーン", eyebrow: "" })], THEME("natural"));
    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page, "style");
    await page.locator('[data-section-id="ca"] [contenteditable]').first().click();
    await page.getByRole("tab", { name: "内容" }).click();
    const input = page.locator("[data-lp-panel] .field[placeholder]").first();
    await expect(input).toBeVisible();
    const m = (await measureEl(input, `(el) => { ${BROWSER_COLOR} const fg = parse(getComputedStyle(el, "::placeholder").color); return { fg, bg: bgOf(el), typed: parse(getComputedStyle(el).color) }; }`)) as { fg: Rgba; bg: Rgba; typed: Rgba };
    expect(m.fg.a).toBeLessThan(0.99);
    expect(m.fg.a).toBeGreaterThan(0.6);
    expect(ratio(over(m.fg, m.bg), m.bg)).toBeGreaterThanOrEqual(4.5);
  });
});

// ---- F12 ----
test.describe("F12. サイドバーの文章の欄の下の、リンクの一覧", () => {
  const openContent = async (page: Page) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openEditor(page, "rich");
    await page.locator('[data-section-id="r1"] [contenteditable]').first().click();
    await page.getByRole("tab", { name: "内容" }).click();
  };
  test("リンク 2 つ(1 つはページが無い)で 2 行。2 行目は ⚠ と文言。文字は 4.5:1 以上。欄の保存値は変わらない", async ({ page }) => {
    const value = `お電話か[ご予約](page:${PAGE_ID.input})か[消えた](page:999)から。`;
    await resetPage("rich");
    await setSavedProp("rich", "r1", "body", value);
    await openContent(page);
    const list = page.locator("[data-lp-panel] [data-lp-link-list]");
    await expect(list.locator("li")).toHaveCount(2);
    await expect(list.locator("li").nth(0)).toHaveText("「ご予約」→ テスト input");
    await expect(list.locator("li").nth(1)).toHaveText("「消えた」→ ⚠ リンク先のページが見つかりません");
    await expect(page.getByLabel("本文", { exact: true })).toHaveValue(value);
    const m = (await measureEl(list, `(ul) => { ${BROWSER_COLOR}
      const rows = [...ul.querySelectorAll("li")]; const warn = rows[1].querySelector("span");
      return { soft: { fg: parse(getComputedStyle(rows[0]).color), bg: bgOf(rows[0]), px: getComputedStyle(rows[0]).fontSize }, danger: { fg: parse(getComputedStyle(warn).color), bg: bgOf(warn) } }; }`)) as { soft: { fg: Rgba; bg: Rgba; px: string }; danger: { fg: Rgba; bg: Rgba } };
    expect(m.soft.px).toBe("12px");
    expect(ratio(m.soft.fg, m.soft.bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(m.danger.fg, m.danger.bg)).toBeGreaterThanOrEqual(4.5);
    // 触っても保存値は変わらない(欄に 1 字足して消す)
    await page.getByLabel("本文", { exact: true }).press("End");
    expect(String((await savedProps("rich", "r1")).body)).toBe(value);
  });
  test("リンクが 1 つも無い欄には、何も出さない(page: を含む普通の文字・外のリンクだけの欄も)", async ({ page }) => {
    await resetPage("rich");
    await setSavedProp("rich", "r1", "body", "[外](https://example.com/)と page:1 と [かっこ](#)");
    await openContent(page);
    await expect(page.getByLabel("本文", { exact: true })).toBeVisible();
    await expect(page.locator("[data-lp-panel] [data-lp-link-list]")).toHaveCount(0);
  });
});

// ---- F13 ----
test.describe("F13. キャンバスの、消えたページへのリンク", () => {
  const BODY = `[生きている](page:${PAGE_ID.input})と[消えた](page:999)です`;
  for (const [name, color] of [["明るい地", NAVY], ["濃い地(色の帯)", NAVY], ["反転した濃い帯", WHITE]] as const) {
    test(`${name}: 波線の下線 2px・末尾の ⚠(0.8em)・title。下線と ⚠ は地に対して 3:1 以上。生きているリンクは今のまま`, async ({ page }) => {
      await resetPage("rich");
      const id = name === "明るい地" ? "c1" : "b";
      await install("rich", [sec("concept", "c1", "center", { heading: "見出し", body: BODY }), sec("cta", "b", "band", { heading: "ご予約", body: BODY })], THEME("natural", color));
      await page.setViewportSize({ width: 1280, height: 900 });
      await openEditor(page, "rich");
      const dead = page.locator(`[data-section-id="${id}"] .lp-rich-dead`);
      await expect(dead).toHaveCount(1);
      await expect(dead).toHaveText("消えた");
      await expect(dead).toHaveAttribute("title", "リンク先のページが消えています");
      const live = page.locator(`[data-section-id="${id}"] a.lp-rich-link`);
      await expect(live).toHaveCount(1);
      await expect(live).toHaveText("生きている");
      expect(await live.evaluate((a) => a.querySelector(".lp-rich-dead, [title]") === null && a.textContent === "生きている")).toBe(true);
      const m = (await measureEl(dead, `(el) => { ${BROWSER_COLOR}
        const cs = getComputedStyle(el); const after = getComputedStyle(el, "::after"); const bg = bgOf(el);
        return { style: cs.textDecorationStyle, line: cs.textDecorationLine, width: cs.textDecorationThickness, line_c: parse(cs.textDecorationColor), warn: after.content, warnPx: parseFloat(after.fontSize) / parseFloat(cs.fontSize), warn_c: parse(after.color), bg }; }`)) as { style: string; line: string; width: string; line_c: Rgba; warn: string; warnPx: number; warn_c: Rgba; bg: Rgba };
      expect([m.style, m.line, m.width]).toEqual(["wavy", "underline", "2px"]);
      expect(m.warn).toContain("⚠");
      expect(m.warnPx).toBeCloseTo(0.8, 2);
      expect(ratio(m.line_c, m.bg), "波線と地").toBeGreaterThanOrEqual(3);
      expect(ratio(m.warn_c, m.bg), "⚠ と地").toBeGreaterThanOrEqual(3);
      // 保存値は変わらない
      expect(String((await savedProps("rich", id)).body)).toBe(BODY);
    });
  }
});
