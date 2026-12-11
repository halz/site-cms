// 業種向けセクション(P7a)の編集と読みやすさを、本物の Chromium で確かめる:
//  ・画面上の直接編集: 文字・項目の追加/並べ替え/削除・ロゴの差し替え・地名の区切りの統一・要約が空のときの案内
//  ・セクションを追加する画面の「業種向け」のまとまり
//  ・アクセシビリティ: details/summary のキーボード操作・フォーカスの輪郭(3px・offset 2px・アクセントの文字色)・触る場所の高さ・画像の alt
// 保存の待ちは「画面が変わったのを確かめる → 保存済みの表示になるのを待つ → 保存された値を読む」の順(固定の待ち・取り直しは使わない)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, field, openEditor, resetPage, savedProps, select, test, typed, waitSaved } from "./fixtures";
import { clientItem, FREEZE, group, matrix, noteItem, PIXEL, svcItem, THEME } from "./industry-docs";
import { colorPng } from "./pixel";
import { install, preview, sec } from "./rhythm-docs";

const sectionOf = (page: Page, id: string) => page.locator(`[data-section-id="${id}"]`);
const itemOf = (page: Page, id: string, path: string) => sectionOf(page, id).locator(`[data-lp-item="${path}"]`);
/** セクションを選ぶ(中の文字の欄を押す。道具は、選んでいるセクションの中だけに出る) */
const selectSection = (page: Page, id: string) => sectionOf(page, id).locator("[contenteditable]").first().click();
const toolbar = (page: Page, label: string, i: number) => page.getByRole("toolbar", { name: `${label} ${i + 1} の道具` });
async function hoverItem(page: Page, id: string, list: string, label: string, i: number) {
  await selectSection(page, id);
  await itemOf(page, id, `${list}.${i}`).hover({ position: { x: 6, y: 6 } });
  await expect(toolbar(page, label, i)).toBeVisible();
}

const doc = () => [
  sec("service", "s1", "cards", { heading: "サービス一覧", lead: "要約です", items: [svcItem(0), svcItem(1), svcItem(2)].map((x, i) => ({ ...x, name: ["あ", "い", "う"][i] })) }),
  sec("notes", "n1", "box", { heading: "ご注意", lead: "要約です", items: [noteItem(0), noteItem(1)] }),
  sec("area", "a1", "tags", { heading: "対応エリア", lead: "要約です", groups: [group(0, 3)] }),
  sec("clients", "k1", "logos", { heading: "取引先", lead: "要約です", items: [clientItem(0, true), clientItem(1, true), clientItem(2)] }),
];

test.beforeEach(async ({ page }) => {
  await resetPage("direct");
  await install("direct", doc(), THEME("natural"));
  await openEditor(page, "direct");
});

test.describe("画面の上で直接編集する", () => {
  test("サービス一覧: 文字を打つ・項目を足す・並べ替える・消す(画面の順 → 保存された順)", async ({ page }) => {
    const names = itemOf(page, "s1", "items.0").locator("xpath=..").locator("[data-lp-item] h3");
    await expect(names).toHaveText(["あ", "い", "う"]);
    // 足す: 1 番目の下に空の項目が入る
    await hoverItem(page, "s1", "items", "サービス", 0);
    await toolbar(page, "サービス", 0).getByRole("button", { name: "サービス 1 の下に追加" }).click();
    await expect(names).toHaveText(["あ", "", "い", "う"]);
    // 打つ: 足した項目のサービス名
    await itemOf(page, "s1", "items.1").locator("h3 [contenteditable]").click();
    await page.keyboard.type("新");
    await expect(names).toHaveText(["あ", "新", "い", "う"]);
    // 並べ替え: 1 番目を下へ
    await hoverItem(page, "s1", "items", "サービス", 0);
    await toolbar(page, "サービス", 0).getByRole("button", { name: "サービス 1 を下へ" }).click();
    await expect(names).toHaveText(["新", "あ", "い", "う"]);
    // 消す: 4 番目
    await hoverItem(page, "s1", "items", "サービス", 3);
    await toolbar(page, "サービス", 3).getByRole("button", { name: "サービス 4 を削除" }).click();
    await expect(names).toHaveText(["新", "あ", "い"]);
    await waitSaved(page);
    expect(((await savedProps("direct", "s1")).items as { name: string }[]).map((x) => x.name)).toEqual(["新", "あ", "い"]);
  });

  test("注意事項: 文字を打つと、保存される。「重要」の札は、重要の項目にだけ出る", async ({ page }) => {
    const title = itemOf(page, "n1", "items.1").locator("[contenteditable]").first();
    await select(title, "注意事項 2".length); // 文字の終わりにカーソルを置く
    await page.keyboard.type("（追記）");
    await expect(title).toContainText("注意事項 2（追記）");
    await expect(itemOf(page, "n1", "items.0")).toContainText("重要");
    await expect(itemOf(page, "n1", "items.1")).not.toContainText("重要");
    await waitSaved(page);
    expect(((await savedProps("direct", "n1")).items as { title: string }[])[1].title).toBe("注意事項 2（追記）");
  });

  test("対応エリア: 地名は 1 つの欄。「,」「，」「、」の区切りは「、」にそろう", async ({ page }) => {
    const places = field(page, /地名を/);
    await places.click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("渋谷区,新宿区，世田谷区、中野区");
    await expect(places).toContainText("渋谷区");
    await waitSaved(page);
    expect(((await savedProps("direct", "a1")).groups as { places: string }[])[0].places).toBe("渋谷区、新宿区、世田谷区、中野区");
  });

  test("取引先(ロゴ): 空のロゴの枠にファイルを選ぶと、ロゴが入って保存される。入っているロゴは変えられる", async ({ page }) => {
    await selectSection(page, "k1");
    // 3 番目は名前だけ(ロゴなし): 「ロゴを選ぶ」
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を選ぶ（取引先 3 番目のロゴ）" }).click();
    await (await chooser).setFiles({ name: "logo.png", mimeType: "image/png", buffer: colorPng(30, 120, 200) });
    const logo = itemOf(page, "k1", "items.2").locator("img.lp-ind-logo");
    await expect(logo).toHaveAttribute("src", /\/site-assets\/[0-9a-f]{32}$/);
    await waitSaved(page);
    expect(((await savedProps("direct", "k1")).items as { logo: string | null }[])[2].logo).toMatch(/^\/site-assets\/[0-9a-f]{32}$/);
    // 入っている 1 番目は「変える」(ほかの項目は変わらない)
    await itemOf(page, "k1", "items.0").locator("[data-lp-photo]").hover();
    const chooser2 = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を変える（取引先 1 番目のロゴ）" }).click();
    await (await chooser2).setFiles({ name: "logo2.png", mimeType: "image/png", buffer: colorPng(200, 30, 30) });
    await expect(itemOf(page, "k1", "items.0").locator("img.lp-ind-logo")).not.toHaveAttribute("src", /000000000001$/);
    await waitSaved(page);
    const items = (await savedProps("direct", "k1")).items as { logo: string | null }[];
    expect(items[0].logo).toMatch(/^\/site-assets\/[0-9a-f]{32}$/);
    expect(items[0].logo).not.toBe("/site-assets/00000000000000000000000000000001");
    expect(items[1].logo, "ロゴのない 2 番目は変わらない").toBeNull();
  });

  test("要約が空のセクションには、編集画面だけに「要約を入れると…」の案内が出る(新方式のページ)", async ({ page }) => {
    await expect(page.locator('[data-lp-hint="lead"]')).toHaveCount(0);
    await install("direct", doc().map((s) => (s.id === "n1" ? sec("notes", "n1", "box", { heading: "ご注意", lead: "", items: [noteItem(0)] }) : s)), THEME("natural"));
    await openEditor(page, "direct");
    await expect(page.locator('[data-lp-hint="lead"]')).toHaveCount(1);
    await expect(sectionOf(page, "n1").locator('[data-lp-hint="lead"]')).toBeVisible();
  });
});

/** セクションを選んで、サイドバーの「内容」を開く */
async function openContent(page: Page, id: string) {
  await sectionOf(page, id).locator("h2").click();
  await page.getByRole("tab", { name: "内容" }).click();
}

test.describe("PR #20 の修正: 編集画面", () => {
  test("対応エリア: 画面上の地名の欄に、改行つきの文章を貼ると、改行は「、」になる(サイドバーと同じ結果)。空白にはならない", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: process.env.BROWSER_TEST_BASE });
    const places = field(page, /地名を/);
    await places.click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.evaluate((t) => navigator.clipboard.writeText(t), "渋谷区\n新宿区\r\n\n世田谷区,中野区\n");
    await page.keyboard.press("ControlOrMeta+V");
    await expect(places).toContainText("渋谷区、新宿区、世田谷区");
    const shown = await typed(places);
    expect(shown, "改行は空白にならない").not.toMatch(/\s/);
    expect(shown.startsWith("渋谷区、新宿区、世田谷区")).toBe(true);
    await waitSaved(page);
    expect(((await savedProps("direct", "a1")).groups as { places: string }[])[0].places).toBe("渋谷区、新宿区、世田谷区、中野区");
    // サイドバーの欄も同じ値
    await openContent(page, "a1");
    // (サイドバーの欄は、半角カンマを「、」にそろえる前の画面上の値をそのまま見せる = 画面上の欄と同じ文字)
    await expect(page.getByLabel("地名", { exact: true }).first()).toHaveValue(shown);
  });

  test("対応エリア: サイドバーの注意書きは、重複した地名・41 か所以上のときだけ。12 字を超える地名には出ない", async ({ page }) => {
    await openContent(page, "a1");
    const ta = page.getByLabel("地名", { exact: true }).first();
    const warn = page.getByText("重複した地名、または 40 か所を超える地名は");
    await ta.fill("神奈川県横浜市青葉区あざみ野、東京都");
    await expect(page.getByText("神奈川県横浜市青葉区あざみ野").first()).toBeVisible();
    await expect(warn).toHaveCount(0);
    await ta.fill("渋谷区、渋谷区、新宿区");
    await expect(warn).toHaveCount(1);
    await expect(warn).not.toContainText("12");
  });

  test("注意事項: 重要で題が空・本文だけの項目にも、画面の上に「重要」の札が出る(公開・プレビューと同じ)", async ({ page }) => {
    await install("direct", [sec("notes", "n1", "box", { heading: "ご注意", lead: "要約です", items: [{ title: "", body: "前日までにご連絡ください。", important: true }, { title: "通常", body: "通常のご案内", important: false }] })], THEME("natural"));
    await openEditor(page, "direct");
    await expect(itemOf(page, "n1", "items.0").locator(".lp-ind-tag-imp")).toHaveCount(1);
    await expect(itemOf(page, "n1", "items.1").locator(".lp-ind-tag-imp")).toHaveCount(0);
  });

  test("取引先: ロゴだけで名前が空の項目には、サイドバーに「名前を入れてください」の案内が出る。名前を入れると消える", async ({ page }) => {
    await install("direct", [sec("clients", "k1", "logos", { heading: "取引先", lead: "要約です", items: [{ name: "", kind: "", logo: PIXEL }, { name: "B 社", kind: "", logo: PIXEL }, { name: "", kind: "", logo: null }] })], THEME("natural"));
    await openEditor(page, "direct");
    await openContent(page, "k1");
    const prompt = page.getByText(/取引先の名前を入れてください/);
    await expect(prompt).toHaveCount(1);
    await expect(prompt).toBeVisible();
    await page.getByLabel("名前", { exact: true }).first().fill("A 社");
    await expect(prompt).toHaveCount(0);
  });
});

test.describe("セクションを追加する画面", () => {
  test("「業種向け」のまとまりに 4 種類が並び、選ぶとページに入る", async ({ page }) => {
    await page.getByRole("button", { name: "セクションを追加" }).first().click();
    const group_ = page.getByRole("region", { name: "業種向け" });
    await expect(group_).toBeVisible();
    const shots = process.env.INDUSTRY_SHOTS; // 写真(PR の確認用): 「業種向け」の見出しが見える所で撮る
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await group_.getByRole("heading", { name: "業種向け" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: join(shots, "add-screen-industry.png") });
    }
    for (const label of ["サービス一覧", "注意事項", "対応エリア", "取引先"]) await expect(group_.getByRole("button", { name: new RegExp(label) }).first()).toBeVisible();
    // 「そのほか」のまとまりには、この 4 種類がない(重ねて出さない)
    const others = page.getByRole("region", { name: "そのほかのセクション" });
    await expect(others.getByRole("button", { name: /サービス一覧/ })).toHaveCount(0);
    await group_.getByRole("button", { name: /サービス一覧/ }).first().click();
    await expect(page.locator("[data-lp-canvas] section.lp-ind-service")).toHaveCount(2);
  });
});

test.describe("アクセシビリティ(プレビュー = 公開と同じ描き方)", () => {
  test("注意事項(アコーディオン): キーボードで開閉でき、フォーカスの輪郭が見え、触る場所は 48px 以上", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), ...matrix()], THEME("natural"));
    await preview(page, "styleAll", 390);
    await page.addStyleTag({ content: FREEZE });
    const acc = page.locator("section.lp-ind-notes").filter({ hasText: "T-notes-accordion" });
    const sums = acc.locator("details > summary");
    await expect(sums).toHaveCount(3);
    // 1 番目は開いている・2 番目は閉じている(見本の既定)
    const d2 = acc.locator("details").nth(1);
    await expect(d2).not.toHaveAttribute("open", "");
    await sums.nth(1).focus();
    await page.keyboard.press("Enter");
    await expect(d2).toHaveAttribute("open", "");
    await page.keyboard.press("Space");
    await expect(d2).not.toHaveAttribute("open", "");
    await page.keyboard.press("Space");
    await expect(d2).toHaveAttribute("open", "");
    await page.keyboard.press("Enter");
    await expect(d2).not.toHaveAttribute("open", "");
    // フォーカスの輪郭: 3px・実線・offset 2px・アクセントの文字色
    const ring = await sums.nth(1).evaluate((el) => {
      const cs = getComputedStyle(el);
      const probe = document.createElement("i");
      probe.style.color = "var(--lp-accent-text)";
      el.append(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      return { w: cs.outlineWidth, st: cs.outlineStyle, off: cs.outlineOffset, color: cs.outlineColor, accent, h: el.getBoundingClientRect().height };
    });
    expect(ring.w).toBe("3px");
    expect(ring.st).toBe("solid");
    expect(ring.off).toBe("2px");
    expect(ring.color).toBe(ring.accent);
    for (let i = 0; i < 3; i++) expect((await sums.nth(i).boundingBox())!.height, `見出し ${i + 1} の高さ`).toBeGreaterThanOrEqual(48);
  });

  test("画像: 写真の alt は近くの文字(名前)・ロゴは alt が取引先の名前", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), ...matrix()], THEME("natural"));
    await preview(page, "styleAll", 1100);
    const photo = page.locator("section.lp-ind-service").filter({ hasText: "T-service-photo" }).locator("img");
    expect(await photo.count()).toBeGreaterThan(0);
    // 中身の写真の alt は、自分の説明がなければ近くの文字(サービスの名前)。空にならない(P9b)
    const names = await page.locator("section.lp-ind-service").filter({ hasText: "T-service-photo" }).locator("h3, h4, .lp-ind-sname").allTextContents();
    for (const alt of await photo.evaluateAll((els) => els.map((e) => e.getAttribute("alt")))) {
      expect(alt).not.toBe("");
      expect(alt!.length).toBeLessThanOrEqual(80);
      expect(names.some((n) => n.includes(alt!)), `alt「${alt}」が近くの名前のどれかと同じ`).toBe(true);
    }
    const logos = page.locator("section.lp-ind-clients").filter({ hasText: "T-clients-logos" }).locator("img.lp-ind-logo");
    expect(await logos.evaluateAll((els) => els.map((e) => e.getAttribute("alt")))).toEqual(["お取引先 1", "お取引先 3", "お取引先 5", "お取引先 7"]);
  });
});
