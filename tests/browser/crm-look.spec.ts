// MyCRM と同じ見た目の層(globals.css の .ab-app): 公開ページ・見本・プレビューは変わらないこと、管理画面の色・角・高さ・幅、編集の道具が動かないこと
import type { Locator, Page } from "@playwright/test";
import { expect, openDb, openEditor, publishDirect, resetPage, restorePage, snapshotPage, test, type PageSnapshot } from "./fixtures";
import { PAGE_ID, PAGE_SLUG, pageDoc } from "./docs";
import { BROWSER_COLOR, measurePage, ratio, type Rgba } from "./polish-util";
import { restoreSetting, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";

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

const rgba = (page: Page, colors: string[]) => measurePage<Rgba[]>(page, `(list) => { ${BROWSER_COLOR} return list.map((c) => parse(c)); }`, colors);
/** 紺か(暗くて、青が赤より強い)。紫 #4124fb は青が 251 なので外れる */
const isNavy = (c: Rgba) => c.r < 70 && c.g < 70 && c.b < 110 && c.b > c.r;

/** 部品の高さの中の各点(横の中央)のうち、上に別の部品が乗っている点 */
const covered = (el: Locator) =>
  el.evaluate((e) => {
    e.scrollIntoView({ block: "center" });
    const r = e.getBoundingClientRect();
    const bad: number[] = [];
    for (let y = Math.ceil(r.top) + 1; y < r.bottom - 1; y++) {
      const t = document.elementFromPoint(r.left + r.width / 2, y);
      if (t !== e && !e.contains(t)) bad.push(Math.round(y - r.top));
    }
    return bad;
  });

test.describe("選んだひな形の印と、縮小図", () => {
  for (const theme of THEMES)
    test(`${theme}: 選んだひな形の印は、地と ✓ の濃さの差が 3:1 以上`, async ({ page }) => {
      await useTheme(page, theme);
      for (const url of ["/admin/lp/new?mode=template&template=salon-luxe", "/admin/lp/setup?industry=all&template=salon-luxe"]) {
        await page.goto(url);
        const mark = page.locator('input[name="template"]:checked + span > span.absolute');
        await expect(mark).toBeVisible();
        const [bg, fg] = await rgba(page, await mark.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector("svg")!).color]));
        expect(bg.a, url).toBe(1);
        expect(ratio(fg, bg), url).toBeGreaterThanOrEqual(3);
      }
    });

  // 期待の値は、この層を入れる前(main)で測った、縮小図の枠の幅(埋め込みでないとき / MyCRM の枠の中)
  const THUMB = { 390: [332, 332], 1100: [368, 311.33], 1440: [328.66, 334] } as const;
  test("縮小図の実寸は、層を入れる前と同じ(幅 390・1100・1440)", async ({ page }) => {
    test.setTimeout(90_000);
    for (const width of [390, 1100, 1440] as const) {
      await page.setViewportSize({ width, height: 900 });
      for (const url of ["/admin/lp/new?mode=template", "/admin/lp/setup?industry=all"]) {
        await page.goto(url);
        const thumb = page.locator('input[name="template"] + span > div:first-child').first();
        await expect(thumb).toBeVisible();
        for (const embed of [0, 1]) {
          await page.evaluate((e) => (document.documentElement.dataset.embed = String(e)), embed);
          await expect.poll(async () => (await thumb.boundingBox())!.width, { message: `${url} 幅 ${width} embed=${embed}` }).toBeCloseTo(THUMB[width][embed], 0);
        }
      }
    }
  });
});

test.describe("段の間が狭い小さい部品は、となりの段にかぶらない", () => {
  let ai: Record<"ai", SavedSetting> | null = null;
  const pages: PageSnapshot[] = [];
  test.beforeAll(async () => {
    ai = await takeBaseline(["ai"] as const);
    await writeSetting("ai", { lpAi: { enabled: true, monthlyLimit: null } });
  });
  test.afterAll(async () => {
    if (ai) await restoreSetting("ai", ai.ai);
  });

  for (const width of [390, 1100])
    test(`幅 ${width}: 「AI に頼む」の「もっと短く」の下のほうを押すと「もっと短く」が送られる`, async ({ page }) => {
      await resetPage("direct");
      await page.setViewportSize({ width, height: 900 });
      await openEditor(page, "direct");
      await page.locator("[data-lp-canvas] [contenteditable]").nth(3).click();
      if (width < 768) {
        const open = page.getByRole("button", { name: /デザイン・内容|編集する|開く|詳しく/ }).filter({ visible: true }).first();
        if (await open.count()) await open.click();
      }
      await page.getByRole("tab", { name: /AI/ }).filter({ visible: true }).first().click();
      const chips = page.locator("button.chip").filter({ visible: true });
      const short = chips.filter({ hasText: "もっと短く" }).first();
      await expect(short).toBeVisible();
      for (const chip of await chips.all()) expect(await covered(chip), await chip.innerText()).toEqual([]);
      await short.scrollIntoViewIfNeeded();
      const box = (await short.boundingBox())!;
      // すぐ上の入力欄の下の端は、入力欄のまま
      const ins = page.locator("textarea[id$='-ins']").filter({ visible: true }).first();
      const i = (await ins.boundingBox())!;
      expect(await ins.evaluate((e, [x, y]) => document.elementFromPoint(x, y) === e, [i.x + 20, i.y + i.height - 2])).toBe(true);
      const sent = page.waitForRequest((r) => r.method() === "POST" && (r.postData() ?? "").includes('"instruction"'));
      await page.mouse.click(box.x + box.width / 2, box.y + box.height - 3);
      expect((await sent).postData()).toContain('"instruction":"もっと短く"');
      await expect(ins).toHaveValue("もっと短く");
      await expect(short).toBeEnabled({ timeout: 15_000 }); // 偽の AI の答えが返るまで
    });

  test("Google 連携の小さいリンクは、下の「LP 作成を開く」にかぶらない", async ({ page }) => {
    const c = await openDb();
    try {
      for (const kind of ["direct", "style"] as const) {
        pages.push(await snapshotPage(kind));
        const doc = pageDoc(kind);
        const section = { id: "crmrv", type: "reviews", variant: "cards", props: { heading: "お客様の声", count: 3, showSummary: false, showNames: false, linkLabel: "Google で見る" } };
        await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify({ ...doc, sections: [...doc.sections, section] }), PAGE_ID[kind]] });
      }
      await publishDirect("direct");
      for (const width of [390, 1100]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/admin/settings/google");
        const links = page.locator("main a.ab-tight").filter({ visible: true });
        await expect.poll(() => links.count()).toBeGreaterThanOrEqual(3);
        for (const link of await links.all()) expect(await covered(link), `${width} ${await link.innerText()}`).toEqual([]);
      }
    } finally {
      c.close();
      for (const [n, kind] of (["direct", "style"] as const).entries()) if (pages[n]) await restorePage(kind, pages[n]);
      pages.length = 0;
    }
  });
});

test.describe("編集の印と、LP の中のチェック", () => {
  test("暗い管理画面でも、LP の中のチェックの見た目は、層がないときと同じ", async ({ page }) => {
    await resetPage("style");
    await useTheme(page, "dark");
    await openEditor(page, "style");
    await page.addStyleTag({ content: "*{transition:none!important}" });
    const read = () =>
      page.evaluate(() => {
        const box = document.createElement("div");
        box.innerHTML = '<input type="checkbox" class="checkbox" checked><input type="checkbox" class="checkbox">';
        document.querySelector("[data-lp-canvas] [data-lp-root]")!.appendChild(box);
        const looks = [...box.children].map((el) => {
          const c = getComputedStyle(el);
          return [c.backgroundImage, c.backgroundColor, c.borderTopColor, c.width, c.height, c.borderTopLeftRadius];
        });
        box.remove();
        return looks;
      });
    const withLayer = await read();
    await removeLayer(page);
    expect(await read()).toEqual(withLayer);
  });

  for (const theme of THEMES)
    test(`${theme}: 選んだ枠・札・「ここに追加」・文字の欄の枠は紺。選んでも乗せても、見本の中身の見た目は変わらない`, async ({ page }) => {
      test.setTimeout(90_000);
      await resetPage("direct");
      await useTheme(page, theme);
      await page.setViewportSize({ width: 1100, height: 900 });
      await openEditor(page, "direct");
      await page.addStyleTag({ content: "*{transition:none!important}" });
      const root = page.locator("[data-lp-canvas] [data-lp-root]");
      // 印そのもの(.ab-mark・操作の帯・「ここに追加」)を除いた、見本の中身の計算後の見た目。欄とヘッダーの枠(outline・box-shadow)は印なので読まない
      const contents = () =>
        root.evaluate((r) => {
          const o = r.getBoundingClientRect();
          return [...r.querySelectorAll("*")]
            .filter((e) => !e.closest(".ab-mark, [data-lp-opsbar], [class~='group/slot']") && !e.matches(":has(> [data-lp-opsbar])"))
            .map((e) => {
              const s = getComputedStyle(e);
              const b = e.getBoundingClientRect();
              return [e.tagName, s.color, s.backgroundColor, s.borderTopColor, s.fontSize, s.getPropertyValue("--primary"), ...[b.x - o.x, b.y - o.y, b.width, b.height].map(Math.round)].join("|");
            });
        });
      const style = (el: Locator, prop: "backgroundColor" | "outlineColor" | "boxShadow") => el.evaluate((e, p) => getComputedStyle(e)[p], prop);
      const navy = async (el: Locator, prop: "backgroundColor" | "outlineColor", name: string) => expect(isNavy((await rgba(page, [await style(el, prop)]))[0]), `${name}: ${await style(el, prop)}`).toBe(true);

      const before = await contents();
      const section = page.locator("[data-lp-canvas] [data-section-id]").nth(1);
      await section.hover({ position: { x: 4, y: 40 } });
      await navy(section.locator(":scope > span.ab-mark"), "backgroundColor", "乗せた札");
      expect(await contents()).toEqual(before);
      await section.click({ position: { x: 4, y: 40 } });
      await expect(section).toHaveAttribute("data-selected", "true");
      await navy(section.locator(":scope > span.ab-mark"), "backgroundColor", "選んだ札");
      const frame = await style(section.locator(":scope > div.ab-mark"), "boxShadow");
      expect(frame, "選んだ枠").toContain(await style(section.locator(":scope > span.ab-mark"), "backgroundColor"));
      await navy(root.locator("button.ab-mark").first(), "backgroundColor", "ここに追加");
      await navy(root.locator("span.ab-mark.h-0\\.5").first(), "backgroundColor", "追加の線");
      expect(await contents()).toEqual(before);

      const text = root.locator('[contenteditable="plaintext-only"]:not([data-lp-rich])').first();
      await text.hover();
      await navy(text, "outlineColor", "欄(乗せた)");
      await text.focus();
      await navy(text, "outlineColor", "欄(選んだ)");
      expect(await style(text, "boxShadow"), "暗い地のための白い線").toContain("255, 255, 255");
      expect(await contents()).toEqual(before);

      await openEditor(page, "direct"); // ヘッダーの設定を開くボタンは、何も選んでいないときのパネルにある
      await page.locator("[data-open-header]").click();
      const header = root.locator(".lp-header[data-selected]");
      await expect(header).toHaveCount(1);
      await navy(header, "outlineColor", "ヘッダーの枠");
    });
});
