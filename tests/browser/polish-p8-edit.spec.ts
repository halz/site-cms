// P8 の前の修正(design/polish-spec-before-p8.md)の、編集画面の項目を、本物の Chromium で確かめる。どれも、直す前のコードでは失敗する確認。
//  F3 色の帯の知らせの文字色  F11 空欄の案内の濃さ  F12 サイドバーのリンクの一覧  F13 キャンバスの、消えたページへのリンク
import type { Page } from "@playwright/test";
import { expect, openDb, openEditor, resetPage, savedProps, setSavedProp, test } from "./fixtures";
import { PAGE_ID, PAGE_SLUG } from "./docs";
import { THEME } from "./industry-docs";
import { LP_STYLE_IDS } from "@/lp/core/style";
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
  // 5 スタイル × お店の色 8 種(スタイルの標準・白・灰・黒・黄・橙・紺・赤)× 地 4 種(ふつう・面・強調色の帯・反転した帯)× 種類(見出し・本文・英字ラベル・ボタンの文字)。
  // 案内の色は、文字色を薄くする(color の透明度)だけ。ボタンの塗り・縁・地は薄くしない(祖先の opacity の積 = 1)。偽の斜体にしない(font-style: normal)。写真の上の薄い膜(veil)は、基準の参考で測らない
  const COLORS: [string, unknown][] = [["スタイルの標準", { kind: "style" }], ["白", WHITE], ["灰", { kind: "brand", hex: "#808080" }], ["黒", { kind: "brand", hex: "#000000" }], ["黄", { kind: "brand", hex: "#ffd400" }], ["橙", { kind: "brand", hex: "#fb8c00" }], ["紺", NAVY], ["赤", { kind: "brand", hex: "#d32f2f" }]];
  type Row = { kind: string; ground: string; pseudo: string; fg: Rgba; op: number; opAnc: number; bg: Rgba; fontStyle: string; typed: Rgba };
  for (const style of LP_STYLE_IDS) {
    test(`キャンバス・${style}: お店の色 8 種 × 4 種の地 × 見出し・本文・英字ラベル・ボタンの案内が、地に対して 4.5:1 以上。薄くするのは文字色だけ・斜体にしない`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      for (const [cname, color] of COLORS) {
        await resetPage("style");
        const empty = { heading: "", body: "", eyebrow: "" };
        await install("style", [sec("hero", "h", "center"), sec("concept", "c1", "center", empty), sec("concept", "c2", "center", empty), sec("concept", "c3", "center", empty), sec("cta", "b", "band", { ...empty, button: { kind: "url", label: "", url: "" } }), sec("stats", "n", "band", { heading: "", eyebrow: "", items: [{ value: "1", unit: "年", label: "営業", caption: "" }] }), sec("cta", "s", "split", { ...empty, button: { kind: "url", label: "", url: "" } })], THEME(style, color));
        await openEditor(page, "style");
        const rows = (await measurePage(page, `() => { ${BROWSER_COLOR}
          const inv = document.querySelector("[data-lp-root]")?.getAttribute("data-lp-accent-band") === "inv";
          return [...document.querySelectorAll("[contenteditable][data-placeholder]")].filter((e) => !e.textContent).flatMap((el) => {
            const accent = !!el.closest('section[class*="bg-(--lp-accent)"]');
            const band = el.closest("[data-lp-band]")?.getAttribute("data-lp-band");
            const ground = accent ? (inv ? "反転した帯" : "強調色の帯") : band === "b" ? "面" : "ふつう";
            const kind = el.closest('[data-lp-k~="btn"]') ? "ボタン" : el.className.includes("lp-eyebrow") ? "英字ラベル" : /^H[1-3]$/.test(el.tagName) ? "見出し" : "本文";
            let opAnc = 1; for (let e = el; e && e !== document.body; e = e.parentElement) opAnc *= parseFloat(getComputedStyle(e).opacity);
            return ["::before", "::after"].flatMap((pseudo) => {
              const cs = getComputedStyle(el, pseudo);
              if (!cs.content || ["none", "normal", '""'].includes(cs.content)) return [];
              return [{ kind, ground, pseudo, fg: parse(cs.color), op: parseFloat(cs.opacity), opAnc, bg: bgOf(el), fontStyle: cs.fontStyle, typed: parse(getComputedStyle(el).color) }];
            });
          }); }`, null)) as Row[];
        const seen = new Set(rows.map((r) => `${r.kind}/${r.ground}`));
        const band = rows.some((r) => r.ground === "反転した帯") ? "反転した帯" : "強調色の帯";
        for (const [k, g] of [["見出し", "ふつう"], ["本文", "ふつう"], ["英字ラベル", "ふつう"], ["見出し", "面"], ["本文", "面"], ["英字ラベル", "面"], ["見出し", band], ["本文", band], ["英字ラベル", band], ["ボタン", band]]) {
          expect(seen.has(`${k}/${g}`), `${style}・${cname}: ${g}の${k}の案内が測れている`).toBe(true);
        }
        for (const r of rows) {
          const what = `${style}・${cname}・${r.ground}の${r.kind}(${r.pseudo})`;
          expect(r.fontStyle, `${what}: 斜体にしない`).toBe("normal");
          expect(r.op * r.opAnc, `${what}: 全体を薄くしない(ボタンの塗り・縁を含む)`).toBe(1);
          expect(ratio(over(r.fg, r.bg), r.bg), `${what}: 案内と地`).toBeGreaterThanOrEqual(4.5);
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
    // 触っても保存値は変わらない(欄の終わりに 1 字足して、すぐ消す。足した字が一覧の件数を変えず、消すと欄の値が元に戻る)
    const body = page.getByLabel("本文", { exact: true });
    await body.evaluate((el: HTMLTextAreaElement) => { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }); // 欄の終わりに置く
    await body.pressSequentially("x");
    await expect(body).toHaveValue(`${value}x`);
    await expect(list.locator("li")).toHaveCount(2);
    await body.press("Backspace");
    await expect(body).toHaveValue(value);
    await expect(list.locator("li")).toHaveCount(2);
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

  // 5 スタイル × お店の色 8 種 × 地(ふつう・面・強調色の帯・反転した帯)で、波線の下線と ⚠ は地に対して 3:1 以上。
  // 相対色(oklch(from …))に対応しないブラウザの場合の色(強調色の帯・ボタンの上は currentColor = 帯の文字の色。明るい地は #dc2626)だけでも 3:1 以上であることを、計算で確かめる
  const FALLBACK_RED: Rgba = { r: 0xdc / 255, g: 0x26 / 255, b: 0x26 / 255, a: 1 };
  const COLORS: [string, unknown][] = [["スタイルの標準", { kind: "style" }], ["白", WHITE], ["灰", { kind: "brand", hex: "#808080" }], ["黒", { kind: "brand", hex: "#000000" }], ["黄", { kind: "brand", hex: "#ffd400" }], ["橙", { kind: "brand", hex: "#fb8c00" }], ["紺", NAVY], ["赤", { kind: "brand", hex: "#d32f2f" }]];
  for (const style of LP_STYLE_IDS) {
    test(`${style}・お店の色 8 種 × 地 4 種: 波線と ⚠ は地に対して 3:1 以上(対応しないブラウザの色だけでも 3:1 以上)`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      for (const [cname, color] of COLORS) {
        await resetPage("rich");
        const b = (id: string, v: string, h: string) => sec("cta", id, v, { heading: h, body: BODY });
        await install("rich", [sec("hero", "h", "center"), sec("concept", "c1", "center", { heading: "見出し", body: BODY }), sec("concept", "c2", "center", { heading: "見出し", body: BODY }), sec("concept", "c3", "center", { heading: "見出し", body: BODY }), b("b", "band", "ご予約"), sec("stats", "n", "band", { heading: "数字", items: [{ value: "1", unit: "年", label: "営業", caption: "" }] }), b("s", "split", "分割")], THEME(style, color));
        await openEditor(page, "rich");
        const rows = (await measurePage(page, `() => { ${BROWSER_COLOR}
          const inv = document.querySelector("[data-lp-root]")?.getAttribute("data-lp-accent-band") === "inv";
          return [...document.querySelectorAll(".lp-rich-dead")].map((el) => {
            const accent = !!el.closest('section[class*="bg-(--lp-accent)"], [class*="bg-(--lp-accent)"]');
            const band = el.closest("[data-lp-band]")?.getAttribute("data-lp-band");
            const cs = getComputedStyle(el);
            return { ground: accent ? (inv ? "反転した帯" : "強調色の帯") : band === "b" ? "面" : "ふつう", line: parse(cs.textDecorationColor), warn: parse(getComputedStyle(el, "::after").color), text: parse(cs.color), bg: bgOf(el) };
          }); }`, null)) as { ground: string; line: Rgba; warn: Rgba; text: Rgba; bg: Rgba }[];
        const grounds = new Set(rows.map((r) => r.ground));
        for (const g of ["ふつう", "面", rows.some((r) => r.ground === "反転した帯") ? "反転した帯" : "強調色の帯"]) expect(grounds.has(g), `${style}・${cname}: ${g}で測れている`).toBe(true);
        for (const r of rows) {
          const what = `${style}・${cname}・${r.ground}`;
          expect(ratio(r.line, r.bg), `${what}: 波線と地`).toBeGreaterThanOrEqual(3);
          expect(ratio(r.warn, r.bg), `${what}: ⚠ と地`).toBeGreaterThanOrEqual(3);
          const fallback = r.ground === "ふつう" || r.ground === "面" ? FALLBACK_RED : r.text;
          expect(ratio(fallback, r.bg), `${what}: 対応しないブラウザの色と地`).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});

// ---- F13(ボタン): 「ご予約はこちら」が灰・橙・紺の帯の上で薄く見える件の、事実の確認(この PR の前の base と同じ・編集画面だけ・行き先が無いときだけ) ----
// 文字の入った、行き先の無いボタン(url の種類で行き先が空)は、編集画面だけ、場所が分かるように全体を 45% の濃さで出す(opacity-45。base の 24b02cc から同じ)。
// お客様の画面(公開ページ・プレビュー)には出ない。行き先のあるボタンは、どこでも 100%(祖先を含む不透明度の積)。文字の無い(空の)ボタンは F11 で、塗りは 100% のまま案内の文字だけを薄くする
test.describe("F13. ボタン: 行き先の無いボタンの薄さ(編集画面だけ・base と同じ)", () => {
  const BAND_COLORS = [["灰", { kind: "brand", hex: "#808080" }], ["橙", { kind: "brand", hex: "#fb8c00" }], ["紺", NAVY]] as const;
  const LABEL = "ご予約はこちら";
  const btn = (url: string) => ({ kind: "url", label: LABEL, url });
  /** ボタン(行き先なし = span[title]・行き先あり = a[data-lp-btn])の、祖先を含む不透明度の積と、塗りの不透明度 */
  const effective = (page: Page, sel: string) =>
    page.locator(sel).evaluate((el) => {
      let op = 1;
      for (let e: Element | null = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
      return { op, text: el.textContent, bgAlpha: getComputedStyle(el).backgroundColor };
    });
  let n = 0;
  for (const style of ["natural", "pop"] as const) {
    for (const [cname, color] of BAND_COLORS) {
      test(`${style}・${cname}の帯: 行き先なしは編集画面だけ 45% で出て、行き先ありは 100%。プレビューと公開ページに行き先なしのボタンは出ない`, async ({ page }) => {
        await resetPage("style");
        await install("style", [sec("cta", "dead", "band", { heading: "ご予約", body: "お待ちしています", button: btn("") }), sec("cta", "live", "band", { heading: "ご予約", body: "お待ちしています", button: btn("https://example.com/") })], THEME(style, color));
        await page.setViewportSize({ width: 1100, height: 900 });
        // 編集画面
        await openEditor(page, "style");
        const dead = await effective(page, '[data-section-id="dead"] span[title*="表示されない"]');
        const live = await effective(page, '[data-section-id="live"] a[data-lp-btn]');
        expect(dead.text).toBe(LABEL);
        expect(live.text).toBe(LABEL);
        expect(dead.op, "行き先なし(編集画面だけ)").toBeCloseTo(0.45, 2);
        expect(live.op, "行き先あり").toBe(1);
        // プレビュー = お客様と同じ描き方: 行き先なしは出ない・行き先ありは 100%
        await page.goto(`/admin/lp-preview/${PAGE_ID.style}`);
        await expect(page.locator("[data-lp-root]")).toBeVisible();
        await expect(page.locator('a[data-lp-btn], [title*="表示されない"]')).toHaveCount(1); // 行き先ありの 1 つだけ
        await expect(page.getByText(LABEL)).toHaveCount(1);
        expect((await effective(page, "a[data-lp-btn]")).op).toBe(1);
        // 公開ページ(60 秒キャッシュに当たらない URL 名で取る。最初の公開が作る共通のヘッダー・ナビの設定は、終わったら戻す)
        const slug = `f13-btn-${style}-${n++}`;
        const c = await openDb();
        const siteBefore = (await c.execute("select value from settings where key = 'lp-site'")).rows[0]?.value ?? null;
        const pubBefore = (await c.execute({ sql: "select published, published_at from lp_pages where id = ?", args: [PAGE_ID.style] })).rows[0];
        try {
          await c.execute({ sql: "update lp_pages set published = draft, published_at = ?, slug = ? where id = ?", args: [new Date().toISOString(), slug, PAGE_ID.style] });
          await page.goto(`/${slug}`);
          await expect(page.locator("[data-lp-root]")).toBeVisible();
          await expect(page.getByText(LABEL)).toHaveCount(1);
          await expect(page.locator('[title*="表示されない"]')).toHaveCount(0);
          expect((await effective(page, "a[data-lp-btn]")).op).toBe(1);
        } finally {
          if (siteBefore === null) await c.execute("delete from settings where key = 'lp-site'");
          else await c.execute({ sql: "update settings set value = ? where key = 'lp-site'", args: [String(siteBefore)] });
          // 公開の状態も戻す(残すと、あとの site.spec の「公開中のページ数」が 1 つ増える)
          await c.execute({ sql: "update lp_pages set slug = ?, published = ?, published_at = ? where id = ?", args: [PAGE_SLUG.style, pubBefore.published as string | null, pubBefore.published_at as string | null, PAGE_ID.style] });
          c.close();
        }
      });
    }
  }
});
