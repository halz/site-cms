// 施工事例・年表(P7b)の編集と読みやすさを、本物の Chromium で確かめる:
//  ・画面上の直接編集: 文字・項目の追加/並べ替え/削除・写真の差し替え・札を書き換えると絞り込みの見本が変わる
//  ・編集画面は絞り込みを動かさない: 全部の事例が見え、札は押せない見本 + 案内
//  ・サイドバー: 軸の名前・年表の並び(新しい順は、表示だけ逆)
//  ・セクションを追加する画面の「業種向け」のまとまり(6 種類)
//  ・アクセシビリティ: 表の見出しの行・年表は順序つきの一覧・画像の alt
// 保存の待ちは「画面が変わったのを確かめる → 保存済みの表示になるのを待つ → 保存された値を読む」の順(固定の待ち・取り直しは使わない)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, openEditor, resetPage, savedProps, test, waitSaved } from "./fixtures";
import { FREEZE, THEME } from "./industry-docs";
import { timelineSec, tlItem, workItem, worksSec } from "./industry-b-docs";
import { colorPng } from "./pixel";
import { install, preview, sec } from "./rhythm-docs";

const sectionOf = (page: Page, id: string) => page.locator(`[data-section-id="${id}"]`);
const itemOf = (page: Page, id: string, path: string) => sectionOf(page, id).locator(`[data-lp-item="${path}"]`);
const selectSection = (page: Page, id: string) => sectionOf(page, id).locator("[contenteditable]").first().click();
/** セクションを選んで、サイドバーの「内容」を開く */
async function openContent(page: Page, id: string) {
  await sectionOf(page, id).locator("h2").click();
  await page.getByRole("tab", { name: "内容" }).click();
}
const toolbar = (page: Page, label: string, i: number) => page.getByRole("toolbar", { name: `${label} ${i + 1} の道具` });
async function hoverItem(page: Page, id: string, list: string, label: string, i: number) {
  await selectSection(page, id);
  await itemOf(page, id, `${list}.${i}`).hover({ position: { x: 6, y: 6 } });
  await expect(toolbar(page, label, i)).toBeVisible();
}

const named = (i: number) => ({ ...workItem(i, { photo: true }), title: ["あ", "い", "う", "え", "お", "か", "き", "く"][i] });
const doc = () => [
  worksSec("grid", 8, "w1", { items: Array.from({ length: 8 }, (_, i) => named(i)) }),
  worksSec("compare", 2, "w2", { items: [workItem(0, { photo: true, before: true }), workItem(1)] }),
  timelineSec("vertical", 3, "t1", { items: [tlItem(0), tlItem(1), tlItem(2)].map((x, i) => ({ ...x, title: ["あ", "い", "う"][i] })) }),
];

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await resetPage("direct");
  await install("direct", doc(), THEME("natural"));
  await openEditor(page, "direct");
});

test("確認用の画像: 編集画面(施工事例・年表)", async ({ page }) => {
  const shots = process.env.INDUSTRY_SHOTS;
  test.skip(!shots, "確認用の画像は INDUSTRY_SHOTS があるときだけ");
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addStyleTag({ content: FREEZE });
  for (const [id, name] of [["w1", "editor-works"], ["t1", "editor-timeline"]] as const) {
    await sectionOf(page, id).locator("h2").click();
    await sectionOf(page, id).scrollIntoViewIfNeeded();
    await expect(sectionOf(page, id)).toBeVisible();
    await page.screenshot({ path: join(shots, `${name}.png`) });
  }
});

test.describe("施工事例: 画面の上で直接編集する", () => {
  test("編集画面は絞り込みを動かさない: 全 8 件が見え(公開は最初の 6 件)、札は押せない見本 + 案内。「ほかの事例」のボタンは出ない", async ({ page }) => {
    const w = sectionOf(page, "w1");
    await expect(w.locator(".lp-ind-work:visible")).toHaveCount(8);
    await expect(w.locator("input")).toHaveCount(0);
    await expect(w.locator(".lp-wf-more")).toHaveCount(0);
    await expect(w.locator(".lp-wf-edit")).toBeVisible();
    await expect(w.locator(".lp-wf-note")).toHaveText("公開ページで、お客様がここから絞り込めます（編集中は動きません）。");
    await expect(w.locator(".lp-wf-chips").first()).toHaveAttribute("inert", "");
    await expect(w.locator(".lp-wf-edit .lp-wf-chip")).toHaveText(["すべて", "住宅", "店舗", "公共", "内装", "外装"]);
    // 見本の札を押しても、何も起きない(絞り込まれない)
    await w.locator(".lp-wf-chip", { hasText: "住宅" }).click({ force: true });
    await expect(w.locator(".lp-ind-work:visible")).toHaveCount(8);
  });

  test("文字を打つ・事例を足す・並べ替える・消す(画面の順 → 保存された順)", async ({ page }) => {
    const names = sectionOf(page, "w1").locator(".lp-ind-work h3");
    await expect(names).toHaveText(["あ", "い", "う", "え", "お", "か", "き", "く"]);
    await hoverItem(page, "w1", "items", "事例", 0);
    await toolbar(page, "事例", 0).getByRole("button", { name: "事例 1 の下に追加" }).click();
    await expect(names).toHaveCount(9);
    await expect(names.nth(1)).toHaveText("");
    await itemOf(page, "w1", "items.1").locator("h3 [contenteditable]").click();
    await page.keyboard.type("新");
    await expect(names.nth(1)).toHaveText("新");
    await hoverItem(page, "w1", "items", "事例", 0);
    await toolbar(page, "事例", 0).getByRole("button", { name: "事例 1 を下へ" }).click();
    await expect(names.nth(0)).toHaveText("新");
    await hoverItem(page, "w1", "items", "事例", 8);
    await toolbar(page, "事例", 8).getByRole("button", { name: "事例 9 を削除" }).click();
    await expect(names).toHaveCount(8);
    await waitSaved(page);
    expect(((await savedProps("direct", "w1")).items as { title: string }[]).map((x) => x.title)).toEqual(["新", "あ", "い", "う", "え", "お", "か", "き"]);
  });

  test("札(業種)を書き換えると、絞り込みの見本の札が変わる。仕様の値・題名は、打つと保存される", async ({ page }) => {
    const tag = itemOf(page, "w1", "items.0").locator(".lp-ind-tags li").first().locator("[contenteditable]");
    await tag.click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("新築");
    await expect(sectionOf(page, "w1").locator(".lp-wf-edit .lp-wf-chip").filter({ hasText: "新築" })).toHaveCount(1);
    const value = itemOf(page, "w1", "items.2").locator(".lp-ind-wspec dd [contenteditable]").first();
    await value.click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("世田谷区の店");
    await waitSaved(page);
    const saved = (await savedProps("direct", "w1")).items as { tagA: string; spec: string[] }[];
    expect(saved[0].tagA).toBe("新築");
    expect(saved[2].spec[0]).toBe("世田谷区の店");
  });

  test("写真: 空の枠にファイルを選ぶと入って保存される。入っている写真は変えられる(グリッド)", async ({ page }) => {
    await selectSection(page, "w1");
    // 2 番目は写真なし(面)
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を選ぶ（事例 2 番目）" }).first().click(); // 2 つめの施工事例(ビフォーアフター)にも同じ名前がある
    await (await chooser).setFiles({ name: "a.png", mimeType: "image/png", buffer: colorPng(30, 120, 200) });
    await expect(itemOf(page, "w1", "items.1").locator("img")).toHaveAttribute("src", /\/site-assets\/[0-9a-f]{32}$/);
    await waitSaved(page);
    expect(((await savedProps("direct", "w1")).items as { image: string | null }[])[1].image).toMatch(/^\/site-assets\/[0-9a-f]{32}$/);
    // 1 番目は写真あり → 変える。ほかは変わらない
    await itemOf(page, "w1", "items.0").locator("[data-lp-photo]").hover();
    const chooser2 = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を変える（事例 1 番目）" }).click();
    await (await chooser2).setFiles({ name: "b.png", mimeType: "image/png", buffer: colorPng(200, 30, 30) });
    await expect(itemOf(page, "w1", "items.0").locator("img")).not.toHaveAttribute("src", /000000000001$/);
    await waitSaved(page);
    const items = (await savedProps("direct", "w1")).items as { image: string | null }[];
    expect(items[0].image).toMatch(/^\/site-assets\/[0-9a-f]{32}$/);
    expect(items[0].image).not.toBe("/site-assets/00000000000000000000000000000001");
    expect(items[2].image, "3 番目は変わらない").toBe("/site-assets/00000000000000000000000000000001");
  });

  test("写真(ビフォーアフター): BEFORE と AFTER を別々に変えられる", async ({ page }) => {
    await selectSection(page, "w2");
    await itemOf(page, "w2", "items.0").locator(".lp-ind-pair .lp-ind-face").first().hover();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "写真を変える（事例 1 番目の BEFORE）" }).click();
    await (await chooser).setFiles({ name: "before.png", mimeType: "image/png", buffer: colorPng(10, 10, 200) });
    await expect(itemOf(page, "w2", "items.0").locator(".lp-ind-pair img").first()).not.toHaveAttribute("src", /000000000001$/);
    await waitSaved(page);
    const it = ((await savedProps("direct", "w2")).items as { image: string | null; imageBefore: string | null }[])[0];
    expect(it.imageBefore).toMatch(/^\/site-assets\/[0-9a-f]{32}$/);
    expect(it.imageBefore).not.toBe("/site-assets/00000000000000000000000000000001");
    expect(it.image, "AFTER は変わらない").toBe("/site-assets/00000000000000000000000000000001");
  });

  test("サイドバー: 軸の名前を変えると、絞り込みの見本の名前が変わる", async ({ page }) => {
    await openContent(page, "w1");
    const axis = page.getByLabel("軸 1", { exact: true });
    await axis.fill("分野");
    await expect(sectionOf(page, "w1").locator(".lp-wf-k").first()).toHaveText("分野");
    await waitSaved(page);
    expect(((await savedProps("direct", "w1")).axisLabels as string[])[0]).toBe("分野");
  });
});

test.describe("年表: 画面の上で直接編集する", () => {
  test("年・題名・本文を打つ。出来事を足す・並べ替える・消す", async ({ page }) => {
    const names = sectionOf(page, "t1").locator("li h3");
    await expect(names).toHaveText(["あ", "い", "う"]);
    const year = itemOf(page, "t1", "items.0").locator(".lp-ind-tyr");
    await year.click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("1999");
    await expect(itemOf(page, "t1", "items.0").locator(".lp-ind-tyr")).toContainText("1999");
    await hoverItem(page, "t1", "items", "出来事", 0);
    await toolbar(page, "出来事", 0).getByRole("button", { name: "出来事 1 の下に追加" }).click();
    await expect(names).toHaveCount(4);
    await itemOf(page, "t1", "items.1").locator("h3 [contenteditable]").click();
    await page.keyboard.type("新");
    await hoverItem(page, "t1", "items", "出来事", 1);
    await toolbar(page, "出来事", 1).getByRole("button", { name: "出来事 2 を下へ" }).click();
    await expect(names).toHaveText(["あ", "い", "新", "う"]);
    await hoverItem(page, "t1", "items", "出来事", 3);
    await toolbar(page, "出来事", 3).getByRole("button", { name: "出来事 4 を削除" }).click();
    await expect(names).toHaveCount(3);
    await waitSaved(page);
    const saved = (await savedProps("direct", "t1")).items as { year: string; title: string }[];
    expect(saved.map((x) => x.title)).toEqual(["あ", "い", "新"]);
    expect(saved[0].year).toBe("1999");
  });

  test("並びを「新しい順」にすると、表示だけが逆になる(入力した順は変わらない)。編集の場所は、入力した順のまま", async ({ page }) => {
    await openContent(page, "t1");
    await page.getByLabel("並び").selectOption("desc");
    await expect(sectionOf(page, "t1").locator("li h3")).toHaveText(["う", "い", "あ"]);
    await waitSaved(page);
    const props = await savedProps("direct", "t1");
    expect(props.order).toBe("desc");
    expect((props.items as { title: string }[]).map((x) => x.title)).toEqual(["あ", "い", "う"]);
    // 画面の 1 番上は「う」だが、編集の場所(items.2)は入力の順のまま
    await expect(sectionOf(page, "t1").locator("li").first()).toHaveAttribute("data-lp-item", "items.2");
  });
});

test.describe("セクションを追加する画面", () => {
  test("「業種向け」のまとまりに 6 種類が並び、施工事例・年表を選ぶとページに入る", async ({ page }) => {
    await page.getByRole("button", { name: "セクションを追加" }).first().click();
    const group = page.getByRole("region", { name: "業種向け" });
    await expect(group).toBeVisible();
    const shots = process.env.INDUSTRY_SHOTS;
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await group.getByRole("heading", { name: "業種向け" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: join(shots, "add-screen-industry.png") });
    }
    for (const label of ["サービス一覧", "施工事例", "年表", "注意事項", "対応エリア", "取引先"]) await expect(group.getByRole("button", { name: new RegExp(label) }).first()).toBeVisible();
    const others = page.getByRole("region", { name: "そのほかのセクション" });
    await expect(others.getByRole("button", { name: /施工事例/ })).toHaveCount(0);
    await expect(others.getByRole("button", { name: /年表/ })).toHaveCount(0);
    await group.getByRole("button", { name: /施工事例/ }).first().click();
    await expect(page.locator("[data-lp-canvas] section.lp-ind-works")).toHaveCount(3);
  });

  test("年表を選ぶとページに入る", async ({ page }) => {
    await page.getByRole("button", { name: "セクションを追加" }).first().click();
    await page.getByRole("region", { name: "業種向け" }).getByRole("button", { name: /年表/ }).first().click();
    await expect(page.locator("[data-lp-canvas] section.lp-ind-timeline")).toHaveCount(2);
  });
});

test.describe("アクセシビリティ(プレビュー = 公開と同じ描き方)", () => {
  test("一覧表は本物の表(見出しの行・行の見出し)・年表は順序つきの一覧・写真の alt は近くの文字(題)", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("table", 3, "wt"), worksSec("grid", 3, "wg"), timelineSec("vertical", 9, "tv"), timelineSec("photo", 3, "tp")], THEME("natural"));
    await preview(page, "styleAll", 390);
    await page.addStyleTag({ content: FREEZE });
    const table = page.locator("table.lp-ind-wtable");
    await expect(table.locator("thead th[scope=col]")).toHaveCount(5);
    await expect(table.locator("tbody th[scope=row]")).toHaveCount(3);
    // 縦の年表(9 件 = 2 つの ol。2 つめは 6 番から続く)
    const tv = page.locator("section.lp-ind-timeline").filter({ hasText: "T-timeline-vertical" });
    await expect(tv.locator("ol")).toHaveCount(2);
    await expect(tv.locator("ol").nth(1)).toHaveAttribute("start", "6");
    await expect(tv.locator("ol li")).toHaveCount(9);
    // 写真: alt は自分の説明がなければ近くの文字(題)。空にならない・80 字まで(P9b)
    for (const sel of ["section.lp-ind-works img", "section.lp-ind-timeline img"]) {
      const alts = await page.locator(sel).evaluateAll((els) => els.map((e) => e.getAttribute("alt")));
      expect(alts.length).toBeGreaterThan(0);
      for (const alt of alts) {
        expect(alt).not.toBe("");
        expect(alt!.length).toBeLessThanOrEqual(80);
      }
    }
    // 年表の点は読み上げない
    expect(await page.locator("section.lp-ind-timeline .lp-ind-tdot").evaluateAll((els) => els.every((e) => e.getAttribute("aria-hidden") === "true"))).toBe(true);
  });
});

test.describe("従来方式(スタイルなし)の既存のページ", () => {
  test("施工事例・年表を足しても、見えて、絞り込める", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "w"), timelineSec("story", 3, "t")], { style: undefined, font: "sans" });
    await preview(page, "styleAll", 1100);
    await page.addStyleTag({ content: FREEZE });
    const w = page.locator("section.lp-ind-works");
    await expect(w.locator(".lp-ind-work:visible")).toHaveCount(6);
    await w.locator(".lp-wf label").getByText("店舗", { exact: true }).click();
    await expect(w.locator(".lp-ind-work:visible")).toHaveCount(3);
    await expect(page.locator("section.lp-ind-timeline li")).toHaveCount(3);
  });
});
