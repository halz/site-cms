// Google の口コミ(Places API の道)を、本物の Chromium で確かめる。
//  ・読み取り口 /site-data/reviews は page.route で偽の応答にする(サーバーは Google へ行かない)。顔の画像の URL(googleusercontent)も偽の応答
//  ・確かめること: 近づくまで呼ばない・呼ぶのは 1 回 / 顔の画像・名前・リンク・時期と、下の 3 つの表示 / 6 件を選んでも 5 件 / 上限・上限 0・失敗はリンクだけ / 読み込みの前後で高さが大きく変わらない / 320px ではみ出さない・390px で押せる大きさ / 編集画面は呼ばない / オン・オフと上限の設定
// 触るもの: 設定(settings)の social・social_apps・places_reviews_* は、始める前の値を控えて戻す。ページは、作った id だけを消す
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
const KEYS = ["social", "social_apps", "places_reviews_enabled", "places_reviews_limit", "places_reviews_usage"] as const;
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
    await put("places_reviews_enabled", { on: true });
    await c.execute("delete from settings where key in ('places_reviews_limit', 'places_reviews_usage')");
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

const sql = async (query: string) => {
  const c = await openDb();
  try {
    return await c.execute(query);
  } finally {
    c.close();
  }
};
const setLimit = (limit: number) => sql(`insert into settings (key, value) values ('places_reviews_limit', '{"limit":${limit}}') on conflict(key) do update set value = excluded.value`);
const clearLimit = () => sql("delete from settings where key = 'places_reviews_limit'");

// ほかの試験より先に置く(この spec の公開ページのキャッシュが空の状態から)。読み取り口は本物(上限 0 なので、Google へは行かない)
test("公開ページ(上限 0): セクションは残り、リンクだけ。編集画面にはそのことを出す", async ({ page }) => {
  await setLimit(0);
  try {
    const id = await insertPage(created, slug("zero"), "口コミ", doc("cards"));
    const answered = page.waitForResponse("**/site-data/reviews");
    await page.goto(`/${slug("zero")}`);
    const box = page.locator("[data-lp-places]");
    await box.scrollIntoViewIfNeeded();
    expect(await (await answered).json()).toEqual({ reviews: null });
    await expect(box).toHaveAttribute("data-lp-places", "none");
    await expect(box.locator("article")).toHaveCount(0);
    await expect(box.getByRole("link", { name: "Google で口コミを見る" })).toHaveAttribute("href", /ChIJfake_place_id_browser/);
    expect((await sql("select 1 from settings where key = 'places_reviews_usage'")).rows).toHaveLength(0);

    await page.goto(`/admin/lp-preview/${id}`);
    await expect(page.getByText("公開ページには、Google へのリンクだけが出ます（口コミは出ません）")).toBeVisible();
  } finally {
    await clearLimit();
  }
});

// ふつうの長さ(名前は短く、本文は 60〜200 字)の 5 件
const NORMAL = {
  ...REVIEWS,
  items: [200, 60, 120, 200, 90].map((n, k) => ({ ...review(k + 4), text: "カットもカラーもとても丁寧で、仕上がりに満足しています。店内も落ち着いた雰囲気でした。".repeat(6).slice(0, n), translated: false })),
};

for (const variant of ["cards", "scroll"] as const) {
  for (const width of [390, 1100]) {
    test(`読み込みの前後の高さの差(${variant}・幅 ${width})`, async ({ page }) => {
      const path = slug(`height-${variant}-${width}`);
      await insertPage(created, path, "口コミ", doc(variant, { spacer: true }));
      await fake(page, { reviews: NORMAL });
      let release = () => {};
      const gate = new Promise<void>((r) => (release = r));
      await page.route("**/site-data/reviews", async (route) => {
        await gate;
        await route.fallback();
      });
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${path}`);
      const box = page.locator("[data-lp-places]");
      const height = () => box.evaluate((el) => (el.closest("section") as HTMLElement).offsetHeight);
      await box.scrollIntoViewIfNeeded();
      await expect(box).toHaveAttribute("data-lp-places", "loading");
      const loading = await height();
      await shot(box, `loading-${variant}-${width}.png`);
      release();
      await expect(box).toHaveAttribute("data-lp-places", "ready");
      const ready = await height();
      await shot(box, `ready-${variant}-${width}.png`);
      console.log(`section height ${variant} ${width}: loading=${loading} ready=${ready} diff=${ready - loading}`);
      expect(ready - loading).toBeLessThanOrEqual(80); // 下の内容を大きく押し下げない
      // 縮む向きの目安も 80px。縦積みの狭い画面だけは、短い口コミのカードが枠(本文 8 行)より低くなる分、大きく縮む
      if (!(variant === "cards" && width < 768)) expect(loading - ready).toBeLessThanOrEqual(80);
    });
  }
}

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
    await expect(maps).toHaveCSS("background-color", "rgba(0, 0, 0, 0)"); // 白い札にしない(ボタンに見えないように)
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

// 読み込み中に次のセクションまで進んだ人の画面が、口コミが出た瞬間に飛ばないこと。Chromium と WebKit の両方で流す(playwright.config.ts)
const NEXT = { id: "nx", type: "faq", props: { heading: "次の見出し", items: Array.from({ length: 4 }, (_, i) => ({ q: `質問 ${i + 1}`, a: "ご案内します。" })) } };
const answers = [
  ["口コミあり", { reviews: NORMAL }, 200, "ready"],
  ["なし・上限", { reviews: null }, 200, "none"],
  ["失敗", {}, 500, "none"],
] as const;

for (const variant of ["cards", "scroll"] as const) {
  for (const width of [390, 1100]) {
    for (const long of [false, true]) {
      for (const [name, body, status, state] of answers) {
        test(`口コミが出ても次の見出しは動かない(${name}・${variant}・幅 ${width}・下が${long ? "長い" : "短い"})`, async ({ page, browserName }) => {
          const path = slug(`jump-${browserName}-${variant}-${width}-${long ? "l" : "s"}-${state}-${status}`);
          const base = doc(variant, { spacer: true });
          await insertPage(created, path, "口コミ", normalizeLpDoc({ ...base, sections: [...base.sections, NEXT, ...(long ? [SPACER("sp3"), SPACER("sp4")] : [])] }));
          await fake(page, body, status);
          let release = () => {};
          const gate = new Promise<void>((r) => (release = r));
          await page.route("**/site-data/reviews", async (route) => {
            await gate;
            await route.fallback();
          });
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.setViewportSize({ width, height: 800 });
          await page.goto(`/${path}`);
          const box = page.locator("[data-lp-places]");
          const asked = page.waitForRequest("**/site-data/reviews");
          await box.scrollIntoViewIfNeeded();
          await asked;
          const heading = page.getByRole("heading", { name: "次の見出し" });
          await heading.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 590, behavior: "instant" }));
          const top = () => heading.evaluate((el) => new Promise<number>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(el.getBoundingClientRect().top)))));
          const loading = await top();
          release();
          await expect(box).toHaveAttribute("data-lp-places", state);
          const after = await top();
          console.log(`next heading ${browserName} ${name} ${variant} ${width} ${long ? "long" : "short"}: ${Math.round(loading)} -> ${Math.round(after)}`);
          expect(Math.abs(after - loading)).toBeLessThanOrEqual(20);
        });
      }
    }
  }
}

/** 口コミの下に長い内容がある(または無い)ページを開く。answer() を呼ぶまで(delay を指定すれば、その時間だけ)読み取り口の返事を止める */
async function openPage(page: Page, name: string, variant: "cards" | "scroll", opts: { long?: boolean; width?: number; body?: object; status?: number; delay?: number; twice?: boolean; smooth?: boolean } = {}) {
  const path = slug(name);
  const base = doc(variant, { spacer: true });
  const second = { id: "rv2", type: "reviews", variant, props: { heading: "もう一つの口コミ", count: 3, showSummary: false, showNames: false, linkLabel: "Google で見る" } };
  const links = [{ sectionId: "nx", label: "次へ" }, { sectionId: "sp3", label: "遠く" }];
  // long: false = 下が短い(次のセクションは質問 1 つだけ)
  const tail = opts.long === false ? [{ ...NEXT, props: { ...NEXT.props, items: NEXT.props.items.slice(0, 1) } }] : [NEXT, SPACER("sp3"), SPACER("sp4")];
  const sections = [...base.sections, ...(opts.twice ? [second] : []), ...tail];
  await insertPage(created, path, "口コミ", normalizeLpDoc({ ...base, header: { ...base.header, show: "always", links }, sections }));
  await fake(page, opts.body ?? { reviews: NORMAL }, opts.status);
  let answer = () => {};
  const gate = new Promise<void>((r) => (answer = r));
  await page.route("**/site-data/reviews", async (route) => {
    if (opts.delay === undefined) await gate;
    else await new Promise((r) => setTimeout(r, opts.delay));
    await route.fallback();
  });
  if (!opts.smooth) await page.emulateMedia({ reducedMotion: "reduce" }); // 出てくる動きで位置がずれないように(ヘッダーのリンクは、なめらかな移動を残す)
  await page.setViewportSize({ width: opts.width ?? 390, height: 800 });
  await page.goto(`/${path}`);
  return { box: page.locator("[data-lp-places]").first(), answer: () => answer() };
}
/** el の上端が画面の上から top の所に来るまで動かし、読み取り口を呼んだのを待つ */
async function readAt(page: Page, el: Locator, top: number) {
  const asked = page.waitForRequest("**/site-data/reviews");
  await page.locator("[data-lp-places]").first().scrollIntoViewIfNeeded();
  await asked;
  await el.evaluate((node, t) => window.scrollTo({ top: node.getBoundingClientRect().top + window.scrollY - t, behavior: "instant" }), top);
}
const settled = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

for (const variant of ["cards", "scroll"] as const) {
  for (const delay of [0, 200]) {
    for (const [to, label] of [["nx", "近い"], ["sp3", "遠い"]] as const) {
      test(`位置の戻し: ヘッダーのリンクで移動中に口コミが届いても着く(${variant}・返事 ${delay}ms・${label})`, async ({ page, browserName }) => {
        const { box } = await openPage(page, `link-${browserName}-${variant}-${delay}-${to}`, variant, { delay, smooth: true });
        await expect(box).toHaveAttribute("data-lp-places", "loading");
        const link = page.locator(".lp-header-nav a").filter({ hasText: to === "nx" ? "次へ" : "遠く" });
        const id = (await link.getAttribute("href"))!.slice(1);
        await link.evaluate((a: HTMLElement) => a.click());
        await expect(box).toHaveAttribute("data-lp-places", "ready");
        const at = () => page.evaluate((i) => { const t = document.getElementById(i)!; return { top: t.getBoundingClientRect().top, want: parseFloat(getComputedStyle(t).scrollMarginTop) }; }, id);
        await expect.poll(async () => { const p = await at(); return Math.abs(p.top - p.want); }).toBeLessThanOrEqual(20);
        await page.waitForTimeout(500); // 着いたあとに、ずれないこと
        const p = await at();
        console.log(`header link ${browserName} ${variant} ${delay}ms ${label}: top=${Math.round(p.top)} want=${p.want}`);
        expect(Math.abs(p.top - p.want)).toBeLessThanOrEqual(20);
      });
    }
  }

  for (const ms of [1000, 2800]) {
    // 1000 = 動きが止まってから入れ替わる / 2800 = 2 秒の上限で、動いている最中に入れ替わる
    test(`位置の戻し: 動かし続けても押し戻されない(${variant}・${ms}ms 動かす)`, async ({ page, browserName }) => {
      const { box, answer } = await openPage(page, `keep-${browserName}-${variant}-${ms}`, variant);
      const heading = page.getByRole("heading", { name: "次の見出し" });
      await readAt(page, heading, 590);
      answer();
      const r = await heading.evaluate(async (h, total) => {
        const state = () => document.querySelector("[data-lp-places]")!.getAttribute("data-lp-places");
        const start = h.getBoundingClientRect().top;
        let last = start;
        let back = 0;
        let steps = 0;
        let during = false;
        const t0 = performance.now();
        while (performance.now() - t0 < total) {
          window.scrollBy({ top: 10, behavior: "instant" });
          steps++;
          await new Promise((ok) => setTimeout(ok, 30));
          const now = h.getBoundingClientRect().top;
          back = Math.max(back, now - last);
          last = now;
          during ||= state() === "ready";
        }
        return { back, lost: last - (start - steps * 10), during };
      }, ms);
      await expect(box).toHaveAttribute("data-lp-places", "ready");
      await settled(page);
      console.log(`keep scrolling ${browserName} ${variant} ${ms}ms: back=${Math.round(r.back)} lost=${Math.round(r.lost)} swappedWhileMoving=${r.during}`);
      if (ms > 2000) expect(r.during).toBe(true); // 上限で、動いている最中に入れ替わったこと
      expect(r.back).toBeLessThanOrEqual(1); // 逆へ動かない
      expect(Math.abs(r.lost)).toBeLessThanOrEqual(20); // 動かした分が打ち消されない
    });
  }

  for (const [at, offset] of [["次を見ている", null], ["口コミの途中", -100], ["口コミの手前", 300]] as const) {
    test(`位置の戻し: 下が短いページがリンクだけになっても、ページの終わりを超えない(${variant}・${at})`, async ({ page, browserName }) => {
      // WebKit の白い帯は、先に欄を画面へ出さず、1 回で目的の位置へ動いてから返事が届くと出る(返事は 1 秒後)
      const { box } = await openPage(page, `end-${browserName}-${variant}-${offset === null ? "next" : offset < 0 ? "mid" : "above"}`, variant, { long: false, body: {}, status: 500, delay: 1000 });
      const el = offset === null ? page.getByRole("heading", { name: "次の見出し" }) : box;
      await el.evaluate((n, t) => window.scrollTo({ top: n.getBoundingClientRect().top + window.scrollY - t, behavior: "instant" }), offset ?? 590);
      await expect(box).toHaveAttribute("data-lp-places", "none");
      await settled(page);
      const over = await page.evaluate(() => window.scrollY - (document.documentElement.scrollHeight - window.innerHeight));
      console.log(`page end ${browserName} ${variant} ${at}: past end=${Math.round(over)}`);
      expect(over).toBeLessThanOrEqual(1);
    });
  }
}

// 2 つの欄の試験は横に流す型だけ(縦に積む型は 1 つめが画面より高く、2 つめが近づくころには 1 つめを読み終えている)
for (const width of [390, 1100]) {
  for (const [name, body] of [["口コミあり", { reviews: NORMAL }], ["なし", { reviews: null }]] as const) {
    test(`位置の戻し: 口コミの欄が 2 つでも、1 つめを読んでいる画面は動かない(幅 ${width}・${name})`, async ({ page, browserName }) => {
      const { box, answer } = await openPage(page, `two-${browserName}-${width}-${body.reviews ? "ok" : "none"}`, "scroll", { twice: true, body, width });
      const second = page.locator("[data-lp-places]").nth(1);
      await readAt(page, box, 40);
      const at = () => box.evaluate((el) => ({ top: el.getBoundingClientRect().top, y: window.scrollY }));
      const before = await at();
      answer();
      const state = body.reviews ? "ready" : "none";
      await expect(box).toHaveAttribute("data-lp-places", state);
      await expect(second).toHaveAttribute("data-lp-places", state);
      await settled(page);
      const after = await at();
      console.log(`two boxes ${browserName} ${width} ${name}: first top ${Math.round(before.top)} -> ${Math.round(after.top)}, scroll ${Math.round(before.y)} -> ${Math.round(after.y)}`);
      expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    });
  }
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

  // オン・オフと上限の設定(Godmode)。押す所は 44px 以上
  await page.setViewportSize({ width: 390, height: 800 });
  const tall = async (target: Locator) => expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await tall(card.getByRole("button", { name: "上限を保存" }));
  await tall(card.getByRole("button", { name: "オフにする" }));
  for (const link of await card.locator("form a").all()) await tall(link);
  await card.getByRole("button", { name: "オフにする" }).click();
  await expect(card.getByText("オフ", { exact: true })).toBeVisible();

  const agree = card.getByRole("checkbox", { name: "このお店のサイトの利用規約に、上の 2 点が書いてあることを確かめた" });
  const turnOn = card.getByRole("button", { name: "オンにする" });
  await tall(turnOn);
  await tall(card.locator("label").filter({ has: page.getByRole("checkbox") }));
  await shot(card, "settings-off-390.png");
  await turnOn.click(); // チェックが無いので送られない
  expect(await agree.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);
  await expect(card.getByText("オフ", { exact: true })).toBeVisible();
  await agree.check();
  await turnOn.click();
  await expect(card.getByText("使える", { exact: true })).toBeVisible();
  await noOverflow(page);
});
