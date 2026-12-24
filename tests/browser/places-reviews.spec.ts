// Google の口コミ(Places API の道)を、本物の Chromium で確かめる。
//  ・読み取り口 /site-data/reviews は page.route で偽の応答にする(サーバーは Google へ行かない)。顔の画像の URL(googleusercontent)も偽の応答
//  ・確かめること: 近づくまで呼ばない・呼ぶのは 1 回 / 顔の画像・名前・リンク・時期と、下の 3 つの表示 / 6 件を選んでも 5 件 / 上限・失敗はリンクだけ / 320px ではみ出さない・390px で押せる大きさ / 編集画面は呼ばない
// 触るもの: 設定(settings)の social・social_apps は、始める前の値を控えて戻す。ページは、作った id だけを消す
import type { Locator, Page } from "@playwright/test";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test } from "./fixtures";
import { PIXEL_PNG } from "./pixel";
import { deletePages, insertPage, SPACER } from "./sns-util";
import { runAll } from "./teardown";

// 画像が必要なときだけ、PLACES_SHOTS=<フォルダー> を指定する
const shot = async (target: Locator, name: string) => {
  if (process.env.PLACES_SHOTS) await target.screenshot({ path: `${process.env.PLACES_SHOTS}/${name}` });
};
const RUN = Date.now().toString(36);
const slug = (name: string) => `places-${name}-${RUN}`;
const created: number[] = [];
const KEYS = ["social", "social_apps"] as const;
const before = new Map<string, string | null>();

const doc = (variant: "cards" | "scroll", opts: { spacer?: boolean } = {}) =>
  normalizeLpDoc({
    meta: { title: "", description: "" },
    sections: [
      { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
      ...(opts.spacer ? [SPACER("sp1"), SPACER("sp2")] : []),
      { id: "rv1", type: "reviews", variant, props: { heading: "お客様の声", count: 6, showSummary: true, showNames: false, linkLabel: "Google で口コミを見る" } },
    ],
  });

test.beforeAll(async () => {
  const c = await openDb();
  try {
    for (const key of KEYS) {
      const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
      before.set(key, r.rows.length ? String(r.rows[0].value) : null);
    }
    const put = (key: string, value: object) => c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, JSON.stringify(value)] });
    await put("social", { placeId: "ChIJfake_place_id_browser", instagramHandle: null, staffInstagram: {}, gbpAutoSync: false });
    await put("social_apps", { placesApiKey: "fake-places-key-for-browser-test" });
  } finally {
    c.close();
  }
});

test.afterAll(async () => {
  await runAll([
    ["作ったページの削除", () => deletePages(created)],
    [
      "設定を戻す",
      async () => {
        const c = await openDb();
        try {
          for (const [key, value] of before) {
            if (value === null) await c.execute({ sql: "delete from settings where key = ?", args: [key] });
            else await c.execute({ sql: "update settings set value = ? where key = ?", args: [value, key] });
          }
        } finally {
          c.close();
        }
      },
    ],
  ]);
});

const review = (i: number) => ({
  stars: 5,
  text: `架空の口コミ ${i}。${"とても丁寧に対応していただきました。".repeat(3)}`,
  author: i === 1 ? "とても長い名前の架空の投稿者さん_abcdefghijklmnopqrstuvwxyz0123456789" : `架空の投稿者${i}`,
  photo: `https://lh3.googleusercontent.com/a/fake-${i}`,
  profile: `https://www.google.com/maps/contrib/${i}`,
  url: `https://maps.google.com/review/${i}`,
  time: "1 週間前",
  flag: `https://www.google.com/local/review/report/${i}`,
  translated: i === 2,
});
const REVIEWS = { average: 4.6, total: 128, url: "https://maps.google.com/?cid=1", items: [1, 2, 3, 4, 5, 6].map(review) };

/** 読み取り口と顔の画像を偽にする。3 番の画像は失敗させる。呼ばれた回数を返す */
async function fake(page: Page, body: object, status = 200) {
  const calls = { n: 0 };
  await page.route("**/site-data/reviews", (route) => {
    calls.n++;
    return route.fulfill({ status, contentType: "application/json", headers: { "cache-control": "no-store" }, body: JSON.stringify(body) });
  });
  await page.route("https://lh3.googleusercontent.com/**", (route) => (route.request().url().endsWith("fake-3") ? route.fulfill({ status: 404, body: "no" }) : route.fulfill({ status: 200, contentType: "image/png", body: PIXEL_PNG })));
  return calls;
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

for (const variant of ["cards", "scroll"] as const) {
  test(`公開ページ(${variant}): 近づいたときに 1 回呼び、決まりの表示がそろう`, async ({ page }) => {
    await insertPage(created, slug(variant), "口コミ", doc(variant, { spacer: true }));
    const calls = await fake(page, { reviews: REVIEWS });
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto(`/${slug(variant)}`);
    const box = page.locator("[data-lp-places]");
    await expect(box).toHaveAttribute("data-lp-places", "loading");
    await page.waitForLoadState("networkidle");
    expect(calls.n).toBe(0);
    await box.scrollIntoViewIfNeeded();
    await expect(box).toHaveAttribute("data-lp-places", "ready");
    expect(calls.n).toBe(1);

    const cards = box.locator("article");
    await expect(cards).toHaveCount(5); // 6 件を選んでいて、6 件返ってきても 5 件
    const first = cards.first();
    const img = first.getByRole("img", { name: `${REVIEWS.items[0].author}さんのプロフィール画像` });
    await expect(img).toHaveAttribute("src", REVIEWS.items[0].photo);
    await expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    await expect(img).toHaveAttribute("loading", "lazy");
    await expect(first.getByRole("link", { name: REVIEWS.items[0].author })).toHaveAttribute("href", REVIEWS.items[0].profile);
    await expect(first.getByRole("link", { name: "Google マップで見る" })).toHaveAttribute("href", REVIEWS.items[0].url);
    await expect(first.getByRole("link", { name: "報告する" })).toHaveAttribute("href", REVIEWS.items[0].flag);
    await expect(first.getByText("1 週間前")).toBeVisible();
    await expect(cards.nth(1).getByText("Google による翻訳")).toBeVisible();
    // 画像が読めなくても、名前とリンクは残る
    await cards.nth(2).scrollIntoViewIfNeeded();
    await expect(cards.nth(2).getByRole("img", { name: /プロフィール画像/ })).toHaveCount(0);
    await expect(cards.nth(2).getByRole("link", { name: "架空の投稿者3" })).toBeVisible();

    await expect(box.getByText("4.6", { exact: true })).toBeVisible();
    await expect(box.getByText("（Google の口コミ 128 件）")).toBeVisible();
    const maps = box.getByText("Google Maps", { exact: true });
    await expect(maps).toHaveAttribute("translate", "no");
    await expect(maps).toHaveCSS("white-space", "nowrap");
    await expect(maps).toHaveCSS("font-size", "14px");
    await expect(maps).toHaveCSS("color", "rgb(94, 94, 94)");
    await expect(box.getByText("本文のある口コミを、Google の関連度順に表示しています")).toBeVisible();
    await expect(box.getByText("口コミは、Google が確認したものではありません")).toBeVisible();

    for (const link of await box.getByRole("link").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await noOverflow(page);
    await shot(box, `${variant}-390.png`);
    await page.setViewportSize({ width: 1100, height: 800 });
    await shot(box, `${variant}-1100.png`);
    await page.setViewportSize({ width: 320, height: 700 });
    await noOverflow(page);
    for (const card of await cards.all()) expect((await card.boundingBox())!.width).toBeLessThanOrEqual(320);
  });
}

for (const [name, body, status] of [
  ["上限・なし", { reviews: null }, 200],
  ["失敗", {}, 500],
] as const) {
  test(`公開ページ(${name}): カードを出さず、リンクだけ`, async ({ page }) => {
    const path = slug(`none-${status}`);
    await insertPage(created, path, "口コミ", doc("cards"));
    await fake(page, body, status);
    await page.goto(`/${path}`);
    const box = page.locator("[data-lp-places]");
    await box.scrollIntoViewIfNeeded();
    await expect(box).toHaveAttribute("data-lp-places", "none");
    await expect(box.locator("article")).toHaveCount(0);
    await expect(box.getByRole("link", { name: "Google で口コミを見る" })).toBeVisible();
    await expect(page.getByText("Google の関連度順")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "お客様の声" })).toBeVisible();
  });
}

test("編集画面とプレビューは Google を呼ばず、目印だけ。設定の画面にカードが出る", async ({ page }) => {
  const id = await insertPage(created, slug("editor"), "口コミ", doc("cards"));
  const calls = await fake(page, { reviews: REVIEWS });
  const marker = page.getByText("公開ページで、Google マップの口コミが最大 5 件入ります").first();
  for (const path of [`/admin/lp-editor/${id}`, `/admin/lp-preview/${id}`]) {
    await page.goto(path);
    await marker.scrollIntoViewIfNeeded();
    await expect(marker).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[data-lp-places]")).toHaveCount(0);
  }
  expect(calls.n).toBe(0);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/admin/settings/google");
  const card = page.getByRole("region", { name: "Google マップの口コミ（最大 5 件）" });
  await expect(card).toBeVisible();
  await expect(card.getByText("使える", { exact: true })).toBeVisible();
  await expect(card.getByText(/今月の読み込み: 0 回 \/ 上限 1,000 回/)).toBeVisible();
  await shot(card, "settings-320.png");
  await noOverflow(page);
});
