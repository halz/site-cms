// MyCRM と同じ見た目の層(globals.css の .ab-app): 公開ページ・見本・プレビューは変わらないこと、管理画面の色・角・高さ・幅、編集の道具が動かないこと
import type { Page } from "@playwright/test";
import { expect, openEditor, publishDirect, resetPage, test } from "./fixtures";
import { PAGE_ID, PAGE_SLUG } from "./docs";
import { BROWSER_COLOR, measurePage, ratio, type Rgba } from "./polish-util";

const THEMES = ["light", "dark"] as const;
/** 主の色(MyCRM の値)。明るい画面は紺 oklch(0.27 0.04 262)、暗い画面は黄 oklch(0.85 0.155 88)。ビルドした CSS は lab() で出る */
const PRIMARY = { light: "lab(15.0732 0.160053 -14.381)", dark: "lab(82.9133 8.6883 70.552)" };
const useTheme = (page: Page, theme: string) => page.addInitScript((t) => localStorage.setItem("theme", t), theme);

/** LP の中に部品(リンク・ボタン・欄)を足して、色・角・高さ・フォーカスの枠と、伝わる色の変数を読む */
const probeInRoot = async (page: Page, rootSel: string) => {
  await page.addStyleTag({ content: "*{transition:none!important}" });
  await page.keyboard.press("Tab"); // キーボードで操作した状態にする(focus() で :focus-visible になる)
  return page.evaluate((sel) => {
    const root = document.querySelector(sel)!;
    const box = document.createElement("div");
    box.innerHTML = '<a href="#x">a</a><button class="btn-primary rounded-xl">b</button><input class="field">';
    root.appendChild(box);
    const parts = [...box.children].map((el) => {
      (el as HTMLElement).focus({ preventScroll: true });
      const c = getComputedStyle(el);
      return { color: c.color, bg: c.backgroundColor, radius: c.borderRadius, minHeight: c.minHeight, height: c.height, position: c.position, outline: `${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor} ${c.outlineOffset}` };
    });
    const style = getComputedStyle(root);
    const vars = ["--primary", "--primary-foreground", "--ring", "--focus-ring", "--radius", "--border", "--background", "--card", "--foreground", "--muted-foreground", "--accent", "--shadow-card"].map((v) => `${v}=${style.getPropertyValue(v).trim()}`);
    box.remove();
    return { parts, vars };
  }, rootSel);
};

/** 管理画面の層(.ab-app)を外す。前の見た目との比べ元 */
const removeLayer = (page: Page) => page.evaluate(() => document.querySelectorAll(".ab-app").forEach((e) => e.classList.remove("ab-app")));

/** ボタンの色・角・高さと、文字と地のコントラスト */
const look = async (page: Page, selector: string) => {
  const el = page.locator(selector).first();
  await expect(el).toBeVisible();
  const c = await el.evaluate((e) => {
    const s = getComputedStyle(e);
    return { radius: s.borderTopLeftRadius, height: e.getBoundingClientRect().height, bg: s.backgroundColor, color: s.color };
  });
  const [fg, bg] = await measurePage<Rgba[]>(page, `([a, b]) => { ${BROWSER_COLOR} return [parse(a), parse(b)]; }`, [c.color, c.bg]);
  return { ...c, contrast: ratio(fg, bg) };
};

test.describe("公開ページ・見本・プレビューは、管理画面の層の外", () => {
  for (const theme of THEMES)
    test(`${theme}: 公開ページに層はなく、見本とプレビューの LP の中は、層があってもなくても同じ色・角・高さ・フォーカスの枠`, async ({ page }) => {
      await resetPage("style");
      await publishDirect("style");
      await useTheme(page, theme);
      await page.goto(`/${PAGE_SLUG.style}`);
      await expect(page.locator(".ab-app")).toHaveCount(0);
      for (const p of (await probeInRoot(page, "[data-lp-root]")).parts) {
        expect(p.radius).not.toBe("4px");
        expect(p.outline).not.toContain("3px");
      }
      for (const [open, root] of [
        [() => openEditor(page, "style"), "[data-lp-canvas] [data-lp-root]"],
        [() => page.goto(`/admin/lp-preview/${PAGE_ID.style}`), "[data-lp-root]"],
      ] as const) {
        await open();
        await expect(page.locator(root).first()).toBeVisible();
        const withLayer = await probeInRoot(page, root);
        await removeLayer(page);
        expect(await probeInRoot(page, root)).toEqual(withLayer);
      }
    });
});

test.describe("管理画面の見た目", () => {
  for (const theme of THEMES)
    test(`${theme}: 主のボタン・欄・左メニューは 44px 以上・角 4px・主の色。主の色の上の文字は 4.5:1 以上`, async ({ page, browser }) => {
      await useTheme(page, theme);
      await page.setViewportSize({ width: 1100, height: 900 });
      await page.goto("/admin/lp");
      const primary = await look(page, "a.btn-primary");
      expect([primary.radius, primary.bg]).toEqual(["4px", PRIMARY[theme]]);
      expect(primary.height).toBeGreaterThanOrEqual(44);
      expect(primary.contrast).toBeGreaterThanOrEqual(4.5);
      const row = page.locator('aside a[data-active="true"]');
      const r = await row.evaluate((e) => {
        const s = getComputedStyle(e);
        return { height: e.getBoundingClientRect().height, size: s.fontSize, weight: s.fontWeight, shadow: s.boxShadow };
      });
      expect(r.height).toBeGreaterThanOrEqual(44);
      expect([r.size, r.weight]).toEqual(["15px", "600"]);
      expect(r.shadow).toContain("inset");

      await page.goto("/admin/settings");
      const input = await look(page, "input.field");
      expect(input.radius).toBe("4px");
      expect(input.height).toBeGreaterThanOrEqual(44);

      const guest = await browser.newContext({ storageState: { cookies: [], origins: [] }, baseURL: process.env.BROWSER_TEST_BASE });
      const login = await guest.newPage();
      await useTheme(login, theme);
      await login.goto("/admin/login");
      const password = await look(login, 'input[type="password"]');
      expect(password.radius).toBe("4px");
      expect(password.height).toBeGreaterThanOrEqual(44);
      const submit = await look(login, "button.btn-primary");
      expect([submit.radius, submit.bg]).toEqual(["4px", PRIMARY[theme]]);
      expect(submit.contrast).toBeGreaterThanOrEqual(4.5);
      await guest.close();
    });

  test("中身の幅は画面いっぱい。設定の欄は広い画面でも伸びきらない", async ({ page }) => {
    await resetPage("style");
    await page.setViewportSize({ width: 1920, height: 1000 });
    await page.goto("/admin/lp");
    const list = await page.locator(".ab-app ul.list").first().boundingBox();
    expect(list!.width).toBeGreaterThan(1500);
    await page.goto("/admin/settings");
    const field = await page.locator("input.field").first().boundingBox();
    expect(field!.width).toBeLessThanOrEqual(768);
  });

  for (const theme of THEMES)
    test(`${theme}: 幅 390・1100・1440 で横にはみ出さない(MyCRM の枠の中の形も)。位置を決めて置いた物は、そのまま`, async ({ page }) => {
      test.setTimeout(120_000);
      await resetPage("direct");
      await useTheme(page, theme);
      for (const width of [390, 1100, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const url of ["/admin/lp", "/admin/settings", "/admin/lp/setup", "/admin/audit", `/admin/lp-editor/${PAGE_ID.direct}`]) {
          await page.goto(url);
          await expect(page.locator(".ab-app")).toBeVisible();
          for (const embed of ["0", "1"]) {
            const bad = await page.evaluate((e) => {
              document.documentElement.dataset.embed = e;
              const over = [document.documentElement, ...document.querySelectorAll(".ab-app .overflow-y-auto")].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => `はみ出し: ${el.className}`);
              const moved = ["absolute", "fixed", "sticky"].flatMap((p) => [...document.querySelectorAll(`.ab-app .${p}`)].filter((el) => getComputedStyle(el).position === "relative").map((el) => `${p} が relative: ${el.className}`));
              return [...over, ...moved];
            }, embed);
            expect(bad, `${url} 幅 ${width} embed=${embed}`).toEqual([]);
          }
        }
      }
    });

  test("見本に重ねる道具の位置は、層を外した画面(前の見た目)と同じ", async ({ page }) => {
    await resetPage("direct");
    for (const width of [390, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await openEditor(page, "direct");
      await page.locator('[data-lp-canvas] [contenteditable="plaintext-only"]').first().click();
      const rects = () =>
        page.evaluate(() => {
          const root = document.querySelector("[data-lp-canvas] [data-lp-root]")!;
          const o = root.getBoundingClientRect();
          return [...root.parentElement!.querySelectorAll("button, [data-lp-tools]")]
            .filter((e) => !e.closest("[data-lp-root]"))
            .map((e) => {
              const b = e.getBoundingClientRect();
              return [e.getAttribute("aria-label") ?? e.textContent, ...[b.x - o.x, b.y - o.y, b.width, b.height].map(Math.round)];
            });
        });
      await expect.poll(async () => (await rects()).length).toBeGreaterThan(0);
      await page.waitForTimeout(400); // 道具を置き直す動きが終わるまで
      const after = await rects();
      await removeLayer(page);
      expect(await rects(), `幅 ${width}`).toEqual(after);
    }
  });
});
