// 「お客様の声」で Google マップの口コミを引用する: 編集画面の切り替えと、公開ページを本物の Chromium で確かめる。
//  ・読み取り口 /site-data/reviews と顔の画像は page.route の偽の応答(Google へは行かない)
// 触るもの: 設定(settings)の social・social_apps・places_reviews_* は、始める前の値を控えて戻す。ページは、作った id だけを消す
import type { Locator, Page } from "@playwright/test";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test } from "./fixtures";
import { PIXEL_PNG } from "./pixel";
import { deletePages, insertPage } from "./sns-util";
import { runAll } from "./teardown";

// 画像が必要なときだけ、VOICES_SHOTS=<フォルダー> を指定する
const shot = async (target: Page | Locator, name: string) => {
  if (process.env.VOICES_SHOTS) await target.screenshot({ path: `${process.env.VOICES_SHOTS}/${name}` });
};
const RUN = Date.now().toString(36);
const slug = (name: string) => `voices-${name}-${RUN}`;
const created: number[] = [];
const KEYS = ["social", "social_apps", "places_reviews_enabled", "places_reviews_limit", "places_reviews_usage"] as const;
const before = new Map<string, string | null>();

const sql = async (query: string, args: (string | number)[] = []) => {
  const c = await openDb();
  try {
    return await c.execute({ sql: query, args });
  } finally {
    c.close();
  }
};
const put = (key: string, value: object) => sql("insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", [key, JSON.stringify(value)]);

test.beforeAll(async () => {
  for (const key of KEYS) {
    const r = await sql("select value from settings where key = ?", [key]);
    before.set(key, r.rows.length ? String(r.rows[0].value) : null);
  }
  await put("social", { placeId: "ChIJfake_place_id_browser", instagramHandle: null, staffInstagram: {}, gbpAutoSync: false });
  await put("social_apps", { placesApiKey: "fake-places-key-for-browser-test" });
  await put("places_reviews_enabled", { on: true });
  await sql("delete from settings where key in ('places_reviews_limit', 'places_reviews_usage')");
});

test.afterAll(async () => {
  await runAll([
    ["作ったページの削除", () => deletePages(created)],
    [
      "設定を戻す",
      async () => {
        for (const [key, value] of before) {
          if (value === null) await sql("delete from settings where key = ?", [key]);
          else await sql("update settings set value = ? where key = ?", [value, key]);
        }
      },
    ],
  ]);
});

const VOICE = "手で入れた架空のご感想です。";
const NOTE = "架空の注記です。";
const MARKER = "公開ページで、Google マップの口コミが最大 5 件入ります";
const voices = (props: object = {}, variant = "cards") => ({ id: "vc1", type: "voices", variant, props: { heading: "お客様の声", note: NOTE, items: [{ text: VOICE, name: "K 様", attribute: "" }], ...props } });
const faq = { id: "fq1", type: "faq", props: { heading: "よくあるご質問", items: [{ q: "予約は必要ですか?", a: "ご予約がおすすめです。" }] } };
const doc = (...sections: object[]) => normalizeLpDoc({ meta: { title: "", description: "" }, sections: [{ id: "h1", type: "hero", props: { title: "テスト店のご案内" } }, ...sections, faq] });
const google = () => doc(voices({ source: "google", googleCount: 6 }));

const review = (i: number) => ({
  stars: 5,
  text: `架空の口コミ ${i}。とても丁寧に対応していただきました。`,
  author: i === 1 ? "とても長い名前の架空の投稿者さん_abcdefghijklmnopqrstuvwxyz0123456789" : `架空の投稿者${i}`,
  photo: `https://lh3.googleusercontent.com/a/fake-${i}`,
  profile: `https://www.google.com/maps/contrib/${i}`,
  url: `https://maps.google.com/review/${i}`,
  time: "1 週間前",
  flag: `https://www.google.com/local/review/report/${i}`,
  translated: i === 2,
});
const REVIEWS = { average: 4.6, total: 128, url: "https://maps.google.com/?cid=1", items: [1, 2, 3, 4, 5, 6].map(review) };

/** 読み取り口と顔の画像を偽にする。呼ばれた回数を返す */
async function fake(page: Page, body: object = { reviews: REVIEWS }, status = 200) {
  const calls = { n: 0 };
  await page.route("**/site-data/reviews", (route) => {
    calls.n++;
    return route.fulfill({ status, contentType: "application/json", headers: { "cache-control": "no-store" }, body: JSON.stringify(body) });
  });
  await page.route("https://lh3.googleusercontent.com/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: PIXEL_PNG }));
  return calls;
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
const tall = async (target: Locator) => expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
const saved = async (id: number) => (JSON.parse(String((await sql("select draft from lp_pages where id = ?", [id])).rows[0].draft)) as { sections: { id: string; props: Record<string, unknown> }[] }).sections.find((s) => s.id === "vc1")!.props;

for (const width of [1100, 390, 320]) {
  test(`編集画面(幅 ${width}): 切り替えると欄が入れ替わり、手で入れた声は残る。Google は呼ばない`, async ({ page }) => {
    const id = await insertPage(created, slug(`editor-${width}`), "声", doc(voices()), false);
    const calls = await fake(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/admin/lp-editor/${id}`);
    const section = page.locator('[data-section-id="vc1"]');
    await section.locator("h2").click();
    await page.getByRole("tab", { name: "内容" }).click();

    const own = page.getByRole("button", { name: "自分で入力する", exact: true });
    const quote = page.getByRole("button", { name: "Google マップの口コミを引用する" });
    const add = page.getByRole("button", { name: "お客様の声を追加", exact: true });
    const note = page.getByRole("textbox", { name: "注記" });
    const kept = page.getByText("入力した声は残っています。「自分で入力する」に戻すと出ます。");
    await expect(own).toHaveAttribute("aria-pressed", "true");
    await expect(add).toBeVisible();
    if (width < 400) for (const b of [own, quote]) await tall(b);

    await quote.click();
    await expect(quote).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "お客様の声を追加" })).toHaveCount(0); // 欄の下も、画面の上の追加ボタンも無い
    await expect(page.getByText("作った声や、内容を変えた声は載せないでください", { exact: false })).toHaveCount(0);
    await expect(kept).toBeVisible();
    await expect(page.getByText("この方式は最大 5 件です。")).toBeVisible();
    await expect(page.getByText("口コミの本文はそのまま出します", { exact: false })).toBeVisible();
    await expect(section.getByText(MARKER)).toBeVisible();
    await expect(section.getByText(VOICE)).toHaveCount(0);
    await expect(section.getByText(NOTE)).toHaveCount(0);
    const six = page.getByRole("button", { name: "6 件", exact: true });
    if (width < 400) for (const b of [quote, six]) await tall(b);
    await six.click();
    await expect.poll(async () => saved(id), { timeout: 15_000 }).toMatchObject({ source: "google", googleCount: 6, note: NOTE, items: [{ text: VOICE }] });
    await noOverflow(page);
    await shot(page, `editor-${width}.png`);

    // 「元に戻す」1 回で 1 手戻る(件数 → 出どころ)
    const undo = page.getByRole("button", { name: "元に戻す", exact: true }).first();
    await undo.click();
    await expect(page.getByRole("button", { name: "3 件", exact: true })).toHaveAttribute("aria-pressed", "true");
    await undo.click();
    await expect(own).toHaveAttribute("aria-pressed", "true");
    await expect(section.getByText(VOICE)).toBeVisible();

    await quote.click();
    await own.click();
    await expect(add).toBeVisible();
    await expect(note).toHaveValue(NOTE);
    await expect(section.getByText(VOICE)).toBeVisible();
    await expect.poll(async () => "source" in (await saved(id)), { timeout: 15_000 }).toBe(false);

    expect(calls.n).toBe(0);
  });
}

test("公開ページ: 投稿者・リンク・時期と、決まりの 3 つの表示。手で入れた声と注記は出ない。6 件を選んでも 5 件", async ({ page }) => {
  await insertPage(created, slug("public"), "声", google());
  const calls = await fake(page);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`/${slug("public")}`);
  const box = page.locator("[data-lp-places]");
  await box.scrollIntoViewIfNeeded();
  await expect(box).toHaveAttribute("data-lp-places", "ready");
  expect(calls.n).toBe(1);

  const cards = box.locator("article");
  await expect(cards).toHaveCount(5);
  const first = cards.first();
  await expect(first.getByRole("img", { name: `${REVIEWS.items[0].author}さんのプロフィール画像` })).toHaveAttribute("src", REVIEWS.items[0].photo);
  await expect(first.getByRole("link", { name: REVIEWS.items[0].author })).toHaveAttribute("href", REVIEWS.items[0].profile);
  await expect(first.getByRole("link", { name: "Google マップで見る" })).toHaveAttribute("href", REVIEWS.items[0].url);
  await expect(first.getByRole("link", { name: "報告する" })).toHaveAttribute("href", REVIEWS.items[0].flag);
  await expect(first.getByText("1 週間前")).toBeVisible();
  await expect(cards.nth(1).getByText("Google による翻訳")).toBeVisible();
  await expect(box.getByText("（Google の口コミ 128 件）")).toBeVisible();
  await expect(box.getByText("Google Maps", { exact: true })).toBeVisible();
  await expect(box.getByText("本文のある口コミを、Google の関連度順に表示しています")).toBeVisible();
  await expect(box.getByText("口コミは、Google が確認したものではありません")).toBeVisible();
  await expect(box.getByRole("link", { name: "Google で口コミを見る" })).toBeVisible();
  await expect(page.getByText(VOICE)).toHaveCount(0);
  await expect(page.getByText(NOTE)).toHaveCount(0);

  // カードは、セクションの地と違う色(地に溶けない)
  const bg = (el: Element) => getComputedStyle(el).backgroundColor;
  expect(await first.evaluate(bg)).not.toBe(await box.locator("xpath=ancestor::section[1]").evaluate(bg));

  for (const link of await box.getByRole("link").all()) await tall(link);
  await noOverflow(page);
  await shot(box, "public-390.png");
  await page.setViewportSize({ width: 320, height: 700 });
  await noOverflow(page);
  await page.setViewportSize({ width: 1100, height: 800 });
  await shot(box, "public-1100.png");
});

test("公開ページ: 「Google の口コミ」と両方置いても、読み取り口を呼ぶのは 1 回", async ({ page }) => {
  const reviews = { id: "rv1", type: "reviews", props: { heading: "Google の口コミ", count: 3 } };
  await insertPage(created, slug("both"), "声", doc(reviews, voices({ source: "google" })));
  const calls = await fake(page);
  await page.goto(`/${slug("both")}`);
  const boxes = page.locator("[data-lp-places]");
  await expect(boxes).toHaveCount(2);
  for (const box of await boxes.all()) {
    await box.scrollIntoViewIfNeeded();
    await expect(box).toHaveAttribute("data-lp-places", "ready");
    await expect(box.locator("article")).toHaveCount(3);
  }
  expect(calls.n).toBe(1);
});

for (const [name, body, status] of [
  ["上限・なし", { reviews: null }, 200],
  ["失敗", {}, 500],
] as const) {
  test(`公開ページ(${name}): カードを出さず、リンクだけ。ほかの部分はそのまま`, async ({ page }) => {
    const path = slug(`none-${status}`);
    await insertPage(created, path, "声", google());
    await fake(page, body, status);
    await page.goto(`/${path}`);
    const box = page.locator("[data-lp-places]");
    await box.scrollIntoViewIfNeeded();
    await expect(box).toHaveAttribute("data-lp-places", "none");
    await expect(box.locator("article")).toHaveCount(0);
    await expect(box.getByRole("link", { name: "Google で口コミを見る" })).toBeVisible();
    await expect(page.getByText(VOICE)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "よくあるご質問" })).toBeVisible();
  });
}

test("公開ページ(使えない): 「お客様の声」はセクションごと出ない", async ({ page }) => {
  await put("places_reviews_enabled", { on: false });
  try {
    // 公開ページのキャッシュは URL ごと。はじめて開くページなので、いまの設定で作られる
    await insertPage(created, slug("off"), "声", google());
    const calls = await fake(page);
    await page.goto(`/${slug("off")}`);
    await expect(page.getByRole("heading", { name: "よくあるご質問" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "お客様の声" })).toHaveCount(0);
    await expect(page.locator("[data-lp-places]")).toHaveCount(0);
    await expect(page.getByText(VOICE)).toHaveCount(0);
    expect(calls.n).toBe(0);
  } finally {
    await put("places_reviews_enabled", { on: true });
  }
});
