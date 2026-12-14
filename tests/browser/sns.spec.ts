// P10: セクション「SNS・動画」を、本物の Chromium で確かめる(公開ページ・編集画面・ページの下の SNS のバッジ)。
//  ・外へは本当には通信しない: 外部のホストは全部 fixtures.ts の blocked がふさぎ(試みがあればテストが失敗)、決めた 6 つのホストにだけ、このページに限って偽のスクリプト・偽の iframe を返す(sns-util.ts)
//  ・確かめること: サーバーの HTML に外部の読み込みが無い / 画面に近づくまで通信ゼロ / 近づくと読む / X は押すまで読まない / 設定「確認する」がオンなら全部、押すまで読まない
//                 8 秒で失敗の表示(Playwright の時計を進める。テスト専用の裏口は無い)/ スクリプトの失敗 / リンクカードは通信ゼロで、URL は ID から作り直した形だけ / 使えない URL は出ない
//                 1 本を大きく / 表示できる項目が無ければセクションごと出ない(編集画面は理由つきで全部出す) / 編集画面は外へ通信せず、目印の枠 / ページの下のバッジ(順・44px・新しいタブ)
// 触る設定(lp・lp-site・lp-line-qr・shop・permissions。key の一覧は sns-util.ts)は、あったか・値まで控えて、終わりに(途中で失敗しても)元へ戻す。作るページ(URL 名 p10-…)は、作ったときの id だけを消す。
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { DEFAULT_LP_HEADER, normalizeLpDoc, siteHeaderOf } from "@/lp/core/doc";
import { phoneDigits } from "@/lp/core/phone";
import { SNS_LOAD_TIMEOUT_MS } from "@/lp/core/sns";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { expect, openDb, test } from "./fixtures";
import { fakeExternals, deletePages, insertPage, item, type Item, SNS_SETTING_KEYS, SPACER, snsDoc, URLS } from "./sns-util";
import { restoreSteps, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { runAll } from "./teardown";

const SHOTS = process.env.P10_SHOTS ?? "";
const shot = async (target: Page | Locator, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await target.screenshot({ path: join(SHOTS, name) });
};

const KEYS = SNS_SETTING_KEYS;
let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
const created: number[] = [];
const ID: Record<string, number> = {};

// 公開ページの内容は、サーバーが 60 秒(と、作り直すまでの古い値)キャッシュする。キャッシュは、サーバーを止めても(ビルドの中に)残る。
// このテストは設定をデータベースへ直接書く(アプリの保存の操作ではないので、キャッシュは消えない)ので、ページの URL 名は、実行ごと・設定の組み合わせごとに別にする
const RUN = Date.now().toString(36);
const slug = (name: string) => `p10-${name}-${RUN}`;

/** 設定の lp を、控えた値を土台に、sns と連絡手段だけ指定して書く */
async function setLp(sns: Record<string, unknown>) {
  const base = baseline!.lp.value ? (JSON.parse(baseline!.lp.value) as Record<string, unknown>) : {};
  await writeSetting("lp", { ...base, indexable: true, contacts: [], sns });
}

/** 共通のナビ・フッター(lp-site)を書く。この行があって公開ページが 2 つ以上なら、フッターが出る */
async function setSite(sns: boolean) {
  await writeSetting("lp-site", { nav: { kind: "pages", homeLabel: "ホーム", items: [], autoAdd: true }, footer: { pages: true, hours: true, sns, note: "" }, header: null });
}

/** Threads の項目(投稿の ID だけ違う架空のもの) */
/** 「◯◯ で見る」リンクの読み上げの名前(見えない注記は、間に空白が入って読まれる) */
const see = (name: string) => new RegExp(`^${name} で見る\\s*（別のタブで開きます）$`);
const thr = (n: number): Item => ({ kind: "threads", url: `https://www.threads.com/@sample.shop/post/Cabc123XY${n}`, title: `Threads ${n}` });
const thrs = (n: number) => Array.from({ length: n }, (_, i) => thr(i + 1));
const ig = (n: number): Item => ({ kind: "instagram", url: `https://www.instagram.com/p/Cabc123XY${n}/`, title: `Instagram ${n}` });
const xs = (n: number): Item => ({ kind: "x", url: `https://x.com/sample_shop/status/12345678901234567${n}`, title: `X ${n}` });
/** SNS・動画のセクションを、グループごとに 1 つずつ並べたページ(spacer = 先頭に背の高いセクションを足す) */
const sections = (groups: Item[][], spacer = false) =>
  normalizeLpDoc({
    meta: { title: "", description: "" },
    sections: [
      { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
      ...(spacer ? [SPACER("sp1"), SPACER("sp2")] : []),
      ...groups.map((items, i) => ({ id: `sns${i + 1}`, type: "sns", variant: "cards", props: { eyebrow: "", heading: `SNS ${i + 1}`, lead: "", items } })),
    ],
  });
const PAGES = ["cards", "consent", "links", "feature", "empty", "fail", "threads", "foot-on", "foot-off", "foot-none", "iframes", "notitle", "thr2off", "thr3off", "thr2on", "thr3on", "thrblock", "thr3one", "thrmix", "thrlate", "x2", "ig2"];

const ALL_KINDS: Item[] = [item("x", "X の投稿"), item("instagram", "Instagram の投稿"), item("youtube", "YouTube の動画"), item("tiktok", "TikTok の動画"), item("facebook", "Facebook ページ"), item("threads", "Threads の投稿")];

test.beforeAll(async () => {
  const c = await openDb();
  try {
    for (const name of PAGES) {
      const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug(name)] });
      if (taken.rows.length) throw new Error(`URL 名「${slug(name)}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    }
  } finally {
    c.close();
  }
  baseline = await takeBaseline(KEYS);
  const shop = baseline.shop.value ? (JSON.parse(baseline.shop.value) as object) : {};
  await writeSetting("shop", { ...shop, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
  await writeSetting("permissions", { staffCanEditLp: true, staffCanPublishLp: true });
  await setLp({});
  ID.cards = await insertPage(created, slug("cards"), "p10 カード並び", snsDoc("cards", ALL_KINDS, { spacer: true }));
  ID.consent = await insertPage(created, slug("consent"), "p10 確認つき", snsDoc("cards", ALL_KINDS, { spacer: true }));
  ID.links = await insertPage(created, slug("links"), "p10 リンクカード", snsDoc("links", [
    { kind: "x", url: "https://x.com/sample_shop", title: "公式 X" },
    { kind: "youtube", url: "https://www.youtube.com/@sampleshop", title: "公式チャンネル" },
    { kind: "tiktok", url: "https://www.tiktok.com/@sample.shop", title: "" },
    { kind: "threads", url: "https://www.threads.com/@sample.shop", title: "" },
    { kind: "facebook", url: "https://www.facebook.com/sample.shop", title: "" },
    // 使えない URL(別のサイトに見せかけた・スクリプトの URL)は、出ない
    { kind: "youtube", url: "https://evil.example/watch?v=dQw4w9WgXcQ", title: "偽の動画" },
    { kind: "x", url: "javascript:alert(1)", title: "スクリプト" },
  ]));
  ID.feature = await insertPage(created, slug("feature"), "p10 1 本を大きく", snsDoc("feature", [item("youtube", "新作のご案内"), item("x", "X の投稿"), item("instagram", "Instagram の投稿")]));
  ID.empty = await insertPage(created, slug("empty"), "p10 出せる項目なし", snsDoc("cards", [{ kind: "line", url: "", title: "" }, { kind: "youtube", url: "https://evil.example/x", title: "" }], { heading: "出ないはずの見出し" }));
  ID.fail = await insertPage(created, slug("fail"), "p10 失敗", snsDoc("cards", [item("youtube", "動画"), item("x", "投稿")]));
  ID.threads = await insertPage(created, slug("threads"), "p10 Threads", snsDoc("cards", [item("threads", "Threads の投稿")]));
  ID.iframes = await insertPage(created, slug("iframes"), "p10 iframe の種類", snsDoc("cards", [item("youtube", "動画"), item("tiktok", "動画")]));
  ID.notitle = await insertPage(created, slug("notitle"), "p10 見出しなし", snsDoc("cards", [{ kind: "youtube", url: URLS.youtube, title: "" }, { kind: "facebook", url: URLS.facebook, title: "" }]));
  ID.thr2off = await insertPage(created, slug("thr2off"), "p10 Threads 2 件", snsDoc("cards", thrs(2), { spacer: true }));
  ID.thr3off = await insertPage(created, slug("thr3off"), "p10 Threads 3 件(3 つのセクション)", sections([[thr(1)], [thr(2)], [thr(3)]], true));
  ID.thr2on = await insertPage(created, slug("thr2on"), "p10 Threads 2 件(確認つき)", snsDoc("cards", thrs(2), { spacer: true }));
  ID.thr3on = await insertPage(created, slug("thr3on"), "p10 Threads 3 件(確認つき)", sections([[thr(1)], [thr(2)], [thr(3)]], true));
  ID.thrblock = await insertPage(created, slug("thrblock"), "p10 Threads 3 件(ふさぐ)", sections([[thr(1)], [thr(2)], [thr(3)]], true));
  ID.thr3one = await insertPage(created, slug("thr3one"), "p10 Threads 3 件(1 つのセクション)", snsDoc("cards", thrs(3), { spacer: true }));
  ID.thrmix = await insertPage(created, slug("thrmix"), "p10 Threads 広い 1 + 狭い 2", sections([[thr(1)], [thr(2), thr(3)]]));
  ID.thrlate = await insertPage(created, slug("thrlate"), "p10 Threads 狭いまま開く", snsDoc("cards", thrs(2), { spacer: true }));
  ID.x2 = await insertPage(created, slug("x2"), "p10 X 2 件", snsDoc("cards", [xs(1), xs(2)]));
  ID.ig2 = await insertPage(created, slug("ig2"), "p10 Instagram 2 件", snsDoc("cards", [ig(1), ig(2)]));
  for (const n of ["foot-on", "foot-off", "foot-none"]) ID[n] = await insertPage(created, slug(n), `p10 ページの下 ${n}`, snsDoc("links", [{ kind: "x", url: "https://x.com/sample_shop", title: "" }]));
});

test.afterAll(async () => {
  await runAll([["作ったページの削除", () => deletePages(created)], ...restoreSteps(KEYS, () => baseline)]);
});

const emb = (page: Page, kind: string) => page.locator(`.lp-sns-emb[data-kind="${kind}"]`);
const noExternalMarkup = (rawHtml: string) => {
  // 画面のデータ(<script> の中の文字。通信ではない)は除いて、HTML の部分だけを見る
  const html = rawHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => (/\ssrc=/i.test(m) ? m : "<script></script>"));
  expect(html, "iframe を出さない").not.toMatch(/<iframe/i);
  expect(html, "外部のスクリプトを読まない").not.toMatch(/<script[^>]+src="https?:\/\//i);
  expect(html, "外部のホストを書かない").not.toMatch(/platform\.twitter\.com|connect\.facebook\.net|instagram\.com\/embed|threads\.com\/embed|youtube\.com\/embed|tiktok\.com\/player/);
};

test.describe("公開ページ: 外部の表示(カード並び)", () => {
  test("確認オフ: HTML に外部の読み込みは無い・近づくまで通信ゼロ・近づいたら読む・X は押してから", async ({ page }) => {
    await setLp({});
    noExternalMarkup(await (await page.request.get(`/${slug("cards")}`)).text());
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("cards")}`);
    await page.waitForLoadState("networkidle");
    const top = await page.locator(".lp-sns").evaluate((e) => e.getBoundingClientRect().top);
    expect(top, "SNS・動画は、画面から 200px より下にある(近づくまで読まない動きを見るための前提)").toBeGreaterThan(700 + 300);
    // 通信ゼロ。X は押してから、ほかは近づくまで link のまま
    expect(f.seen).toEqual([]);
    await expect(emb(page, "x")).toHaveAttribute("data-state", "consent");
    for (const k of ["youtube", "instagram", "tiktok", "facebook"]) await expect(emb(page, k)).toHaveAttribute("data-state", "link");
    // サーバーが出したのは、リンクだけ(ID から作り直した URL)
    await expect(emb(page, "youtube").getByRole("link", { name: /YouTube で見る/ })).toHaveAttribute("href", URLS.youtube);
    // 近づくと読む(YouTube・TikTok は iframe・Instagram・Facebook は偽のスクリプトが描く)
    for (const k of ["youtube", "instagram", "tiktok", "facebook"]) {
      await emb(page, k).scrollIntoViewIfNeeded();
      // iframe の種類(YouTube・TikTok)は、枠が読み込めただけ(shown)。スクリプトで描く種類は、外部の表示が現れたこと(ready)
      await expect(emb(page, k)).toHaveAttribute("data-state", k === "youtube" || k === "tiktok" ? "shown" : "ready");
      await expect(emb(page, k).locator("iframe")).toHaveCount(1);
    }
    await expect(page.locator(".lp-sns-shown"), "「表示されないときは」の 1 行は、YouTube と TikTok だけ").toHaveCount(2);
    expect(new Set(f.seen.map((s) => s.split("/")[0]))).toEqual(new Set(["www.youtube.com", "www.instagram.com", "www.tiktok.com", "connect.facebook.net"]));
    // 読んだ先は、ID から作った 1 本ずつ(動画の ID・動画のページ)だけ
    expect(f.seen).toContain("www.youtube.com/embed/dQw4w9WgXcQ");
    expect(f.seen).toContain("www.tiktok.com/player/v1/7234567890123456789");
    // X はまだ。Threads は別のテスト(カードの幅で決まる)
    await expect(emb(page, "x")).toHaveAttribute("data-state", "consent");
    expect(f.seen.some((s) => s.startsWith("platform.twitter.com"))).toBe(false);
    await emb(page, "x").getByRole("button", { name: "X の投稿を表示する" }).click();
    await expect(emb(page, "x")).toHaveAttribute("data-state", "ready");
    expect(f.seen).toContain("platform.twitter.com/widgets.js");
    expect(f.stray).toEqual([]);
    await shot(page.locator(".lp-sns"), "cards-1100-ready.png");
  });

  test("設定「確認する」がオン: 近づいても、押すまで全部読まない・押した 1 つだけ読む", async ({ page }) => {
    await setLp({ confirmEmbeds: true });
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("consent")}`);
    await page.waitForLoadState("networkidle");
    for (const k of ["x", "instagram", "youtube", "tiktok", "facebook"]) {
      await emb(page, k).scrollIntoViewIfNeeded();
      await expect(emb(page, k), `${k} は、近づいても確認の状態のまま`).toHaveAttribute("data-state", "consent");
    }
    // Threads の枠は、カードの幅が狭いと出ない(リンクだけ)。出ない枠は、押せない・読まない
    await expect(page.locator(".lp-sns-narrow").getByRole("link", { name: /Threads で見る/ })).toBeVisible();
    expect(f.seen, "押すまで、外へは何も出ない").toEqual([]);
    await emb(page, "youtube").getByRole("button", { name: "YouTube の動画を表示する" }).click();
    await expect(emb(page, "youtube")).toHaveAttribute("data-state", "shown");
    expect(f.seen).toEqual(["www.youtube.com/embed/dQw4w9WgXcQ"]);
    await expect(emb(page, "instagram")).toHaveAttribute("data-state", "consent");
    await shot(page.locator(".lp-sns"), "cards-1100-consent.png");
    await setLp({});
  });

  test("読み込みが終わらない: 8 秒で「表示できませんでした」+リンク / スクリプトが読めない: すぐ失敗", async ({ page }) => {
    await setLp({});
    await page.clock.install();
    const f = await fakeExternals(page, { hold: ["www.youtube.com"], abort: ["platform.twitter.com"] });
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("fail")}`);
    const yt = emb(page, "youtube");
    await yt.scrollIntoViewIfNeeded();
    await expect(yt).toHaveAttribute("data-state", "loading");
    await expect(yt.getByRole("status")).toHaveText("YouTube を読み込んでいます…");
    await shot(page.locator(".lp-sns"), "cards-1100-loading.png");
    // 8 秒の手前では、まだ読み込み中
    await page.clock.fastForward(SNS_LOAD_TIMEOUT_MS - 1000);
    await expect(yt).toHaveAttribute("data-state", "loading");
    await page.clock.fastForward(1000);
    await expect(yt).toHaveAttribute("data-state", "failed");
    await expect(yt.getByRole("status")).toContainText("表示できませんでした");
    await expect(yt.getByRole("link", { name: /YouTube で見る/ })).toHaveAttribute("href", URLS.youtube);
    await expect(yt.getByRole("link", { name: /YouTube で見る/ })).toHaveAttribute("target", "_blank");
    await shot(page.locator(".lp-sns"), "cards-1100-failed.png");
    // X: 押す → スクリプトの読み込みが失敗 → すぐ失敗の表示
    const x = emb(page, "x");
    await x.getByRole("button", { name: "X の投稿を表示する" }).click();
    await expect(x).toHaveAttribute("data-state", "failed");
    await expect(x.getByRole("link", { name: /X で見る/ })).toHaveAttribute("href", URLS.x);
    expect(f.stray).toEqual([]);
  });

  test("Threads: カードの幅が 368px 以上なら埋め込み・未満ならリンクだけ(外へは何も出ない)", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page);
    // 幅 390: カードは 368px より狭い → リンクだけ(埋め込みの枠は出ない)
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`/${slug("threads")}`);
    await page.waitForLoadState("networkidle");
    const narrow = page.locator(".lp-sns-narrow");
    await expect(narrow.getByRole("link", { name: /Threads で見る/ })).toBeVisible();
    await expect(narrow.getByRole("link", { name: /Threads で見る/ })).toHaveAttribute("href", URLS.threads);
    await expect(emb(page, "threads")).toBeHidden();
    await page.locator(".lp-sns").scrollIntoViewIfNeeded();
    expect(f.seen, "狭いときは、Threads へ通信しない").toEqual([]);
    await shot(page.locator(".lp-sns"), "threads-390-link.png");
    expect(f.seen, "写真を撮ったあとも、狭いときは Threads へ通信しない").toEqual([]);
    // 幅 1100: 広いカード → 埋め込み。画面を広げると、開いたままのページはその場で読み込みを始める(正しい動き)ので、先に空のページへ移ってから広げる
    await page.goto("about:blank");
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.goto(`/${slug("threads")}`);
    await emb(page, "threads").scrollIntoViewIfNeeded();
    await expect(emb(page, "threads")).toHaveAttribute("data-state", "ready");
    await expect(page.locator(".lp-sns-narrow")).toBeHidden();
    expect(f.seen).toEqual(["www.threads.com/embed.js"]);
    expect(f.stray).toEqual([]);
  });

  test("「個人の情報」の注意: 外部の表示がある並びだけに出る・使ってはいけない言葉は無い", async ({ page }) => {
    await setLp({});
    await fakeExternals(page);
    await page.goto(`/${slug("cards")}`);
    const note = page.locator(".lp-sns-privacy");
    await expect(note).toBeVisible();
    await expect(note).toContainText("表示すると、各サービスがあなたの閲覧情報を受け取ることがあります");
    for (const w of ["oEmbed", "iframe", "SDK", "スクリプト"]) expect(await page.locator("main, body").first().innerText(), w).not.toContain(w);
    // リンクカード(外部の表示なし)には出ない
    await page.goto(`/${slug("links")}`);
    await expect(page.locator(".lp-sns")).toBeVisible();
    await expect(page.locator(".lp-sns-privacy")).toHaveCount(0);
  });

  test("幅 390 と 1100: 横にはみ出さない・押せるものは 44px 以上", async ({ page }) => {
    await setLp({});
    await fakeExternals(page);
    for (const w of [390, 1100]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(`/${slug("cards")}`);
      await page.locator(".lp-sns").scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `幅 ${w} ではみ出さない`).toBe(true);
      const small = await page.locator(".lp-sns").locator("a, button").evaluateAll((els) =>
        els
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .map((e) => ({ t: (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 24), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width }))
          .filter((x) => x.h < 43.5 || x.w < 43.5),
      );
      expect(small, `幅 ${w}: 44px 未満の押すもの`).toEqual([]);
    }
  });
});

test.describe("YouTube・TikTok: 枠が読み込めただけでは「表示できた」にしない(shown)", () => {
  const KINDS = [
    { kind: "youtube", host: "www.youtube.com", name: "YouTube", href: URLS.youtube },
    { kind: "tiktok", host: "www.tiktok.com", name: "TikTok", href: URLS.tiktok },
  ] as const;

  test("正常な偽の枠: shown・枠の下に 1 行(表示されないときは + 「◯◯ で見る」)・ready にはならない・状態の読み上げは出し続けない", async ({ page }) => {
    await setLp({});
    await page.clock.install();
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`/${slug("iframes")}`);
    for (const k of KINDS) {
      const e = emb(page, k.kind);
      await e.scrollIntoViewIfNeeded();
      await expect(e).toHaveAttribute("data-state", "shown");
      await expect(e.locator("iframe")).toHaveCount(1);
      const card = page.locator(`.lp-sns-card[data-kind="${k.kind}"]`);
      const line = card.locator(".lp-sns-shown");
      await expect(line).toHaveCount(1);
      await expect(line.locator(":scope > span")).toHaveText("表示されないときは");
      const a = line.getByRole("link", { name: see(k.name) });
      await expect(a).toHaveAttribute("href", k.href);
      await expect(a).toHaveAttribute("target", "_blank");
      await expect(a).toHaveAttribute("rel", "noopener noreferrer");
      expect((await a.boundingBox())!.height, "押せる大きさ").toBeGreaterThanOrEqual(43.5);
      // 枠の真下(同じ幅の中・枠より下)
      const [eb, lb] = await Promise.all([e.boundingBox(), line.boundingBox()]);
      expect(lb!.y, "枠の下").toBeGreaterThanOrEqual(eb!.y + eb!.height - 1);
      expect(lb!.y - (eb!.y + eb!.height), "枠の真下").toBeLessThan(8);
      // 「読み込んでいます」は消え、状態の読み上げ(role=status)は出ていない。1 行は status ではない
      await expect(card.getByText("を読み込んでいます")).toHaveCount(0);
      await expect(card.getByRole("status")).toHaveCount(0);
      expect(await line.getAttribute("role")).toBeNull();
      await shot(card, `shown-390-${k.kind}.png`);
    }
    // 8 秒たっても、shown のまま(ready にも failed にもならない)
    await page.clock.fastForward(SNS_LOAD_TIMEOUT_MS + 1000);
    for (const k of KINDS) await expect(emb(page, k.kind)).toHaveAttribute("data-state", "shown");
    await expect(page.locator('.lp-sns-emb[data-state="ready"]')).toHaveCount(0);
    expect(f.stray).toEqual([]);
    // 幅 1100 でも同じ
    await page.goto("about:blank");
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto(`/${slug("iframes")}`);
    for (const k of KINDS) {
      await emb(page, k.kind).scrollIntoViewIfNeeded();
      await expect(emb(page, k.kind)).toHaveAttribute("data-state", "shown");
      await expect(page.locator(`.lp-sns-card[data-kind="${k.kind}"] .lp-sns-shown`)).toHaveCount(1);
    }
    await shot(page.locator(".lp-sns"), "shown-1100.png");
  });

  test("通信をふさがれた枠(load だけ届く): shown + 1 行・8 秒たっても ready にならない(「表示された」と言い切らない)", async ({ page }) => {
    await setLp({});
    await page.clock.install();
    const f = await fakeExternals(page, { abort: ["www.youtube.com", "www.tiktok.com"] });
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`/${slug("iframes")}`);
    for (const k of KINDS) {
      const e = emb(page, k.kind);
      await e.scrollIntoViewIfNeeded();
      await expect(e).toHaveAttribute("data-state", "shown");
      await expect(page.locator(`.lp-sns-card[data-kind="${k.kind}"] .lp-sns-shown`).getByRole("link", { name: see(k.name) })).toHaveAttribute("href", k.href);
    }
    expect(f.seen.length, "ふさがれた通信は、試みたことが記録される").toBeGreaterThan(0);
    await page.clock.fastForward(SNS_LOAD_TIMEOUT_MS + 1000);
    for (const k of KINDS) {
      await expect(emb(page, k.kind)).toHaveAttribute("data-state", "shown");
      await expect(page.locator(`.lp-sns-card[data-kind="${k.kind}"] .lp-sns-shown`)).toHaveCount(1);
    }
    await expect(page.locator('.lp-sns-emb[data-state="ready"]')).toHaveCount(0);
    expect(f.stray).toEqual([]);
  });

  test("応答が返らない(load が届かない): 8 秒で failed・枠は外れる・説明と「◯◯ で見る」・1 行は出ない", async ({ page }) => {
    await setLp({});
    await page.clock.install();
    await fakeExternals(page, { hold: ["www.youtube.com", "www.tiktok.com"] });
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`/${slug("iframes")}`);
    for (const k of KINDS) {
      const e = emb(page, k.kind);
      await e.scrollIntoViewIfNeeded();
      await expect(e).toHaveAttribute("data-state", "loading");
      await expect(e.getByRole("status")).toHaveText(`${k.name} を読み込んでいます…`);
    }
    await page.clock.fastForward(SNS_LOAD_TIMEOUT_MS - 1000);
    for (const k of KINDS) await expect(emb(page, k.kind)).toHaveAttribute("data-state", "loading");
    await page.clock.fastForward(1000);
    for (const k of KINDS) {
      const e = emb(page, k.kind);
      await expect(e).toHaveAttribute("data-state", "failed");
      await expect(e.locator("iframe"), "枠は外れる").toHaveCount(0);
      await expect(e.getByRole("status")).toHaveCount(1);
      await expect(e.getByRole("status")).toContainText("表示できませんでした");
      await expect(e.getByRole("link", { name: see(k.name) })).toHaveAttribute("href", k.href);
      expect((await e.boundingBox())!.height, "失敗の高さは 120px 以上").toBeGreaterThanOrEqual(120);
      await expect(page.locator(`.lp-sns-card[data-kind="${k.kind}"] .lp-sns-shown`)).toHaveCount(0);
    }
  });

  test("スクリプトで描く種類(Instagram・Facebook)は、これまでどおり ready・1 行は出ない", async ({ page }) => {
    await setLp({});
    await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("cards")}`);
    for (const k of ["instagram", "facebook"]) {
      await emb(page, k).scrollIntoViewIfNeeded();
      await expect(emb(page, k)).toHaveAttribute("data-state", "ready");
      await expect(page.locator(`.lp-sns-card[data-kind="${k}"] .lp-sns-shown`)).toHaveCount(0);
      await expect(page.locator(`.lp-sns-card[data-kind="${k}"]`).getByRole("status")).toHaveCount(0);
    }
  });
});

test.describe("Threads: ページに 1 回だけ、まとめて読み込む", () => {
  const SCRIPT = "www.threads.com/embed.js";
  const reqs = (f: { seen: string[] }) => f.seen.filter((x) => x === SCRIPT).length;
  const scriptEls = (page: Page) => page.locator('script[src*="threads.com/embed.js"]').count();
  const threads = (page: Page) => page.locator('.lp-sns-emb[data-kind="threads"]');

  test("確認オフ・2 件(1 セクション)と 3 件(3 つのセクション): 近づくまで 0・近づくと全部が同時に読み込みへ・全部 ready・リクエスト 1・script 要素 1", async ({ page }) => {
    await setLp({});
    for (const [name, n] of [["thr2off", 2], ["thr3off", 3]] as const) {
      await page.goto("about:blank");
      const f = await fakeExternals(page);
      await page.setViewportSize({ width: 1100, height: 700 });
      await page.goto(`/${slug(name)}`);
      await page.waitForLoadState("networkidle");
      await expect(threads(page)).toHaveCount(n);
      expect(f.seen, `${name}: 近づく前は通信ゼロ`).toEqual([]);
      expect(await scriptEls(page)).toBe(0);
      // 先頭の 1 つへ近づくと、全部が読み込みへ進み、描かれる(画面の外にあるものも)
      await threads(page).first().scrollIntoViewIfNeeded();
      for (let i = 0; i < n; i++) await expect(threads(page).nth(i), `${name} の ${i + 1} 件目`).toHaveAttribute("data-state", "ready");
      for (let i = 0; i < n; i++) await expect(threads(page).nth(i).locator("iframe")).toHaveCount(1);
      expect(reqs(f), `${name}: スクリプトのリクエスト`).toBe(1);
      expect(await scriptEls(page), `${name}: script 要素`).toBe(1);
      expect(f.stray).toEqual([]);
      for (let i = 0; i < (n === 3 ? 3 : 1); i++) await shot(page.locator(".lp-sns").nth(i), `threads-${n}-1100-${i + 1}.png`);
    }
  });

  test("1 つのセクションに Threads が 3 件(PC は 3 列でカードが 368px に足りない): 3 件ともリンクだけ・通信ゼロ・ボタンも失敗の文も出ない", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("thr3one")}`);
    await page.waitForLoadState("networkidle");
    await page.locator(".lp-sns").scrollIntoViewIfNeeded();
    const widths = await page.locator(".lp-sns-card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(widths.length).toBe(3);
    expect(Math.max(...widths), "3 列のカードは 368px に足りない").toBeLessThan(368);
    for (let i = 0; i < 3; i++) {
      await expect(threads(page).nth(i)).toHaveAttribute("data-state", "link");
      await expect(page.locator(".lp-sns-card").nth(i).getByRole("link", { name: see("Threads") })).toBeVisible();
      await expect(page.locator(".lp-sns-card").nth(i).getByRole("button")).toHaveCount(0);
      await expect(page.locator(".lp-sns-card").nth(i).getByRole("status")).toHaveCount(0);
    }
    expect(f.seen, "枠が出ないので、外へは出ない").toEqual([]);
    expect(await scriptEls(page)).toBe(0);
    await shot(page.locator(".lp-sns"), "threads-3-in-one-section-1100.png");
  });

  test("確認オン・2 件: 押すまで 0・1 件目を押すと全部表示(ボタンの文は変わらない)・リクエスト 1・script 要素 1", async ({ page }) => {
    await setLp({ confirmEmbeds: true });
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("thr2on")}`);
    await page.waitForLoadState("networkidle");
    for (const order of [[0, 1], [1, 0]]) {
      if (order[0] === 1) {
        // 2 回目: 同じページを開き直し、2 件目を先に押す(リクエストの数は、開き直しごとに数え直す)
        await page.goto("about:blank");
        await page.goto(`/${slug("thr2on")}`);
        await page.waitForLoadState("networkidle");
        f.seen.length = 0;
      }
      for (const i of [0, 1]) {
        await threads(page).nth(i).scrollIntoViewIfNeeded();
        await expect(threads(page).nth(i), "近づいても確認の状態のまま").toHaveAttribute("data-state", "consent");
        await expect(threads(page).nth(i).getByRole("button", { name: "Threads の投稿を表示する" })).toBeVisible();
      }
      expect(f.seen, "押すまで外へは出ない").toEqual([]);
      expect(await scriptEls(page)).toBe(0);
      await threads(page).nth(order[0]).getByRole("button", { name: "Threads の投稿を表示する" }).click();
      for (const i of [0, 1]) await expect(threads(page).nth(i), `${order[0] + 1} 件目を押したあとの ${i + 1} 件目`).toHaveAttribute("data-state", "ready");
      for (const i of [0, 1]) await expect(threads(page).nth(i).locator("iframe")).toHaveCount(1);
      expect(reqs(f)).toBe(1);
      expect(await scriptEls(page)).toBe(1);
      expect(f.stray).toEqual([]);
    }
  });

  test("確認オン・3 件(3 つのセクション): 1 件目・2 件目・3 件目のどれを押しても、3 件とも表示・リクエスト 1・script 要素 1", async ({ page }) => {
    await setLp({ confirmEmbeds: true });
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 700 });
    for (const first of [0, 1, 2]) {
      await page.goto("about:blank");
      await page.goto(`/${slug("thr3on")}`);
      await page.waitForLoadState("networkidle");
      f.seen.length = 0;
      await expect(threads(page)).toHaveCount(3);
      await threads(page).nth(first).scrollIntoViewIfNeeded();
      await threads(page).nth(first).getByRole("button", { name: "Threads の投稿を表示する" }).click();
      for (let i = 0; i < 3; i++) await expect(threads(page).nth(i), `${first + 1} 件目を押したあとの ${i + 1} 件目`).toHaveAttribute("data-state", "ready");
      expect(reqs(f)).toBe(1);
      expect(await scriptEls(page)).toBe(1);
      expect(f.stray).toEqual([]);
    }
  });

  test("幅が狭いまま開いて、あとから広げた: 最初の読み込みとして、普通に(まとめて 1 回で)読み込まれる", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto(`/${slug("thrlate")}`);
    await page.waitForLoadState("networkidle");
    await expect(threads(page).first()).toBeHidden();
    await page.locator(".lp-sns").scrollIntoViewIfNeeded();
    expect(f.seen, "狭いあいだは、通信ゼロ").toEqual([]);
    await page.setViewportSize({ width: 1100, height: 700 });
    await threads(page).first().scrollIntoViewIfNeeded();
    for (let i = 0; i < 2; i++) await expect(threads(page).nth(i)).toHaveAttribute("data-state", "ready");
    expect(reqs(f)).toBe(1);
    expect(await scriptEls(page)).toBe(1);
    expect(f.stray).toEqual([]);
  });

  test("最初の読み込みのとき枠が出ていなかった項目(狭いカード)は、あとで広がってもリンクだけのまま・読み直さない・ボタンも失敗の文も出ない", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page);
    // 幅 800: 1 つ目のセクション(1 項目)は広いカード・2 つ目(2 項目)は 2 列で、どちらのカードも 368px 未満
    await page.setViewportSize({ width: 800, height: 700 });
    await page.goto(`/${slug("thrmix")}`);
    await page.waitForLoadState("networkidle");
    const widths = await page.locator(".lp-sns-card[data-kind='threads']").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(widths.length).toBe(3);
    expect(widths[0], "1 つ目のカードは広い").toBeGreaterThanOrEqual(368);
    expect(Math.max(widths[1], widths[2]), "2 つ目のセクションのカードは狭い").toBeLessThan(368);
    await threads(page).first().scrollIntoViewIfNeeded();
    await expect(threads(page).first()).toHaveAttribute("data-state", "ready");
    expect(reqs(f)).toBe(1);
    // 画面を広げる: 2 つ目のセクションのカードが 368px 以上になる(枠が出てくる)
    await page.setViewportSize({ width: 1400, height: 700 });
    await page.locator(".lp-sns").nth(1).scrollIntoViewIfNeeded();
    const after = await page.locator(".lp-sns-card[data-kind='threads']").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(Math.min(...after), "広げたあとは、全部のカードが 368px 以上").toBeGreaterThanOrEqual(368);
    for (const i of [1, 2]) {
      await expect(threads(page).nth(i)).toHaveAttribute("data-state", "link");
      await expect(threads(page).nth(i).getByRole("link", { name: see("Threads") })).toHaveAttribute("href", /^https:\/\/www\.threads\.com\/@sample\.shop\/post\//);
      await expect(threads(page).nth(i).getByRole("button")).toHaveCount(0);
      await expect(threads(page).nth(i).getByRole("status")).toHaveCount(0);
      expect(await threads(page).nth(i).innerText()).not.toContain("表示できませんでした");
      await expect(threads(page).nth(i).locator("iframe")).toHaveCount(0);
    }
    expect(reqs(f), "広げても、読み直さない").toBe(1);
    expect(await scriptEls(page)).toBe(1);
    expect(f.stray).toEqual([]);
  });

  test("Threads のスクリプトが読めない: 読み込みに入った全部が failed・リクエスト 1", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page, { abort: ["www.threads.com"] });
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("thrblock")}`);
    await threads(page).first().scrollIntoViewIfNeeded();
    for (let i = 0; i < 3; i++) {
      await expect(threads(page).nth(i)).toHaveAttribute("data-state", "failed");
      await expect(threads(page).nth(i).getByRole("link", { name: see("Threads") })).toBeVisible();
      await expect(threads(page).nth(i).getByRole("status")).toHaveCount(1);
    }
    expect(reqs(f), "ふさがれても、2 回目の要求は出ない").toBe(1);
    expect(await scriptEls(page), "失敗した script 要素は残らない").toBe(0);
    expect(f.stray).toEqual([]);
  });
});

test.describe("同じスクリプトは、失敗しても 1 回だけ(X・Instagram)", () => {
  test("X 2 件・スクリプトがふさがれた: 1 件目を押す → failed・2 件目を押す → すぐ failed・リクエスト 1", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page, { abort: ["platform.twitter.com"] });
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("x2")}`);
    const x = page.locator('.lp-sns-emb[data-kind="x"]');
    await expect(x).toHaveCount(2);
    await x.first().getByRole("button", { name: "X の投稿を表示する" }).click();
    await expect(x.first()).toHaveAttribute("data-state", "failed");
    await x.nth(1).getByRole("button", { name: "X の投稿を表示する" }).click();
    await expect(x.nth(1)).toHaveAttribute("data-state", "failed");
    await expect(x.nth(1).getByRole("link", { name: see("X") })).toBeVisible();
    expect(f.seen.filter((s) => s === "platform.twitter.com/widgets.js").length, "スクリプトのリクエスト").toBe(1);
    expect(await page.locator('script[src*="platform.twitter.com"]').count()).toBe(0);
    expect(f.stray).toEqual([]);
  });

  test("Instagram 2 件・スクリプトがふさがれた: 両方 failed・リクエスト 1", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page, { abort: ["www.instagram.com"] });
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto(`/${slug("ig2")}`);
    const g = page.locator('.lp-sns-emb[data-kind="instagram"]');
    await expect(g).toHaveCount(2);
    await g.first().scrollIntoViewIfNeeded();
    await expect(g.first()).toHaveAttribute("data-state", "failed");
    await expect(g.nth(1)).toHaveAttribute("data-state", "failed");
    expect(f.seen.filter((s) => s === "www.instagram.com/embed.js").length, "スクリプトのリクエスト").toBe(1);
    expect(f.stray).toEqual([]);
  });
});

test.describe("見出しが空の項目の名前(S4)", () => {
  test("カード: 太い字は ◯◯(サービスの名前)・ドメインはその下に 1 回・見出しがあるときは今までどおり", async ({ page }) => {
    await setLp({});
    await fakeExternals(page);
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`/${slug("notitle")}`);
    const cards = page.locator(".lp-sns-card");
    expect(await cards.locator(".lp-sns-name").allInnerTexts()).toEqual(["YouTube", "Facebook"]);
    expect(await cards.locator(".lp-sns-sub").allInnerTexts()).toEqual(["youtube.com", "facebook.com"]);
    await shot(page.locator(".lp-sns"), "notitle-390.png");
    // 見出しがあるとき(今までどおり): 太い字 = 見出し・下 = サービスの名前
    await page.goto(`/${slug("cards")}`);
    const first = page.locator(".lp-sns-card").first();
    await expect(first.locator(".lp-sns-name")).toHaveText("X の投稿");
    await expect(first.locator(".lp-sns-sub")).toHaveText("X");
  });

  test("リンクカード: 見出しが空 = 太い字は ◯◯・ドメインは 1 回だけ・読み上げの名前に ◯◯ が入る / 見出しがあるときは今までどおり", async ({ page }) => {
    await setLp({});
    await fakeExternals(page);
    await page.goto(`/${slug("links")}`);
    const rows = page.locator(".lp-sns a.lp-sns-link");
    expect(await rows.locator(".lp-sns-name").allInnerTexts()).toEqual(["公式 X", "公式チャンネル", "TikTok", "Threads", "Facebook"]);
    expect(await rows.locator(".lp-sns-host").allInnerTexts()).toEqual(["x.com", "youtube.com", "tiktok.com", "threads.com", "facebook.com"]);
    for (const [i, name, host] of [[2, "TikTok", "tiktok.com"], [3, "Threads", "threads.com"], [4, "Facebook", "facebook.com"]] as const) {
      const text = await rows.nth(i).innerText();
      expect(text.split("\n").filter((t) => t.trim() === host), `${name}: ドメインは 1 回だけ`).toHaveLength(1);
      await expect(page.getByRole("link", { name: `${name} ${host} 別のタブで開きます` })).toHaveCount(1);
    }
  });
});

test.describe("公開ページ: リンクカード・1 本を大きく・出せる項目なし", () => {
  test("リンクカード: 通信ゼロ・iframe なし・リンクは ID から作り直した URL だけ・使えない URL は出ない", async ({ page }) => {
    await setLp({});
    const html = await (await page.request.get(`/${slug("links")}`)).text();
    noExternalMarkup(html);
    expect(html).not.toContain("evil.example");
    expect(html).not.toContain("javascript:");
    const f = await fakeExternals(page);
    for (const w of [390, 1100]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(`/${slug("links")}`);
      const links = page.locator(".lp-sns a.lp-sns-link");
      await expect(links).toHaveCount(5); // 7 件のうち、使えるのは 5 件
      expect(await links.evaluateAll((els) => els.map((e) => e.getAttribute("href")))).toEqual([
        "https://x.com/sample_shop",
        "https://www.youtube.com/@sampleshop",
        "https://www.tiktok.com/@sample.shop",
        "https://www.threads.com/@sample.shop",
        "https://www.facebook.com/sample.shop",
      ]);
      for (const a of await links.all()) {
        await expect(a).toHaveAttribute("target", "_blank");
        await expect(a).toHaveAttribute("rel", "noopener noreferrer");
        expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
        await expect(a.locator(".lp-sns-sr")).toHaveText("別のタブで開きます");
      }
      await expect(page.locator(".lp-sns iframe")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `幅 ${w} ではみ出さない`).toBe(true);
    }
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.locator(".lp-sns").scrollIntoViewIfNeeded();
    expect(f.seen, "リンクカードは外へ通信しない").toEqual([]);
    await shot(page.locator(".lp-sns"), "links-1100.png");
  });

  test("1 本を大きく: 先頭が大きなカード・残りは札(リンク)", async ({ page }) => {
    await setLp({});
    const f = await fakeExternals(page);
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto(`/${slug("feature")}`);
    await expect(page.locator(".lp-sns-feature .lp-sns-card")).toHaveCount(1);
    await expect(emb(page, "youtube")).toHaveAttribute("data-state", "shown");
    const chips = page.locator(".lp-sns-chips a.lp-sns-chip");
    expect(await chips.evaluateAll((els) => els.map((e) => e.getAttribute("href")))).toEqual([URLS.x, URLS.instagram]);
    for (const c of await chips.all()) {
      await expect(c).toHaveAttribute("target", "_blank");
      expect((await c.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    }
    // 外部の表示は先頭の 1 つだけ(札は読まない)
    expect(f.seen).toEqual(["www.youtube.com/embed/dQw4w9WgXcQ"]);
    await expect(page.locator(".lp-sns-privacy")).toContainText("外部サービス(YouTube)");
    await shot(page.locator(".lp-sns"), "feature-1100.png");
  });

  test("表示できる項目が無い: 公開ページではセクションごと出ない", async ({ page }) => {
    await setLp({}); // LINE は未登録(連絡手段も空)
    const html = await (await page.request.get(`/${slug("empty")}`)).text();
    expect(html).not.toContain("出ないはずの見出し");
    expect(html).not.toContain("lp-sns");
    await page.goto(`/${slug("empty")}`);
    await expect(page.getByRole("heading", { name: "テスト店のご案内" })).toBeVisible();
    await expect(page.locator(".lp-sns")).toHaveCount(0);
  });
});

test.describe("編集画面", () => {
  test("外へ通信しない・目印の枠だけ・表示されない項目は理由つきで薄く出る", async ({ page }) => {
    await setLp({});
    await page.setViewportSize({ width: 1280, height: 900 });
    // blocked(自動)が、外への通信が 1 つでもあれば、テストを失敗にする
    await page.goto(`/admin/lp-editor/${ID.cards}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    const sec = page.locator("[data-lp-canvas] .lp-sns").first();
    await sec.scrollIntoViewIfNeeded();
    await expect(sec.locator(".lp-sns-ph")).toHaveCount(6);
    await expect(sec.locator(".lp-sns-ph").first()).toContainText("公開ページで表示されます");
    // Threads の枠だけ、「幅が狭いときはリンクになります」も添える(公開ページの動きを先に伝える)
    const th = sec.locator(".lp-sns-ph[data-kind='threads']");
    await expect(th).toContainText("公開ページで表示されます");
    await expect(th).toContainText("幅が狭いときはリンクになります");
    expect((await th.locator("span").allInnerTexts()).slice(0, 2)).toEqual(["公開ページで表示されます", "幅が狭いときはリンクになります"]);
    await expect(sec.locator(".lp-sns-ph[data-kind='youtube']")).not.toContainText("幅が狭いとき");
    await expect(sec.locator("iframe")).toHaveCount(0);
    await expect(sec.locator(".lp-sns-emb[data-state='link']")).toHaveCount(6);
    // 枠の高さは、公開ページの読み込み前と同じ(動かない)
    expect(await sec.locator(".lp-sns-emb[data-kind='instagram']").evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(480);
    await shot(sec, "editor-placeholders.png");
    for (const w of ["oEmbed", "iframe", "SDK", "スクリプト"]) expect(await sec.innerText(), w).not.toContain(w);

    await page.goto(`/admin/lp-editor/${ID.empty}`);
    await expect(page.locator("[data-lp-canvas]")).toBeVisible();
    const off = page.locator("[data-lp-canvas] .lp-sns").first();
    await expect(off.locator(".lp-sns-off")).toHaveCount(2);
    await expect(off).toContainText("LINE が登録されていません");
    await expect(off).toContainText("この項目は表示されません");
    await shot(off, "editor-hidden-items.png");
  });
});

test.describe("ページの下の SNS のバッジ", () => {
  const ACCOUNTS = { x: "https://x.com/sample_shop", youtube: "https://www.youtube.com/@sampleshop", tiktok: "https://www.tiktok.com/@sample.shop", facebook: "https://www.facebook.com/sample.shop", threads: "https://www.threads.com/@sample.shop", lineId: "@sample123" };

  test("X・YouTube・TikTok・Facebook・Threads・LINE の順・新しいタブ・44px・読み上げの名前", async ({ page }) => {
    await setLp(ACCOUNTS);
    await setSite(true);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`/${slug("foot-on")}`);
    const badges = page.locator("footer ul a[aria-label$='（新しいタブで開きます）']");
    expect(await badges.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")))).toEqual(["X（新しいタブで開きます）", "YouTube（新しいタブで開きます）", "TikTok（新しいタブで開きます）", "Facebook（新しいタブで開きます）", "Threads（新しいタブで開きます）", "LINE（新しいタブで開きます）"]);
    expect(await badges.evaluateAll((els) => els.map((e) => e.getAttribute("href")))).toEqual([ACCOUNTS.x, ACCOUNTS.youtube, ACCOUNTS.tiktok, ACCOUNTS.facebook, ACCOUNTS.threads, "https://line.me/R/ti/p/%40sample123"]);
    for (const b of await badges.all()) {
      await expect(b).toHaveAttribute("target", "_blank");
      await expect(b).toHaveAttribute("rel", "noopener noreferrer");
      const box = (await b.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      expect(box.width).toBeGreaterThanOrEqual(43.5);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page.locator("footer"), "footer-390.png");
  });

  test("「SNS を出す」がオフなら出ない・何も登録していなければ出ない", async ({ page }) => {
    await setLp(ACCOUNTS);
    await setSite(false);
    await page.goto(`/${slug("foot-off")}`);
    await expect(page.locator("footer")).toBeVisible();
    await expect(page.locator("footer ul a[aria-label$='（新しいタブで開きます）']")).toHaveCount(0);
    // オンで、登録が空
    await setSite(true);
    await setLp({});
    await page.goto(`/${slug("foot-none")}`);
    await expect(page.locator("footer")).toBeVisible();
    await expect(page.locator("footer ul a[aria-label$='（新しいタブで開きます）']")).toHaveCount(0);
    const foot = await page.locator("footer").innerHTML();
    for (const w of ["x.com", "line.me"]) expect(foot, `${w} は登録していないので出ない`).not.toContain(w);
  });
});

test.describe("電話番号の行(設定の補足の注意書き・番号の途中で折り返さない)", () => {
  const PHONES = [
    "03-1234-5678(受付は午前 10 時から午後 6 時まで・日曜を除く)",
    "03-1234-5678（平日のみ・祝日はお休みです）",
    "090-1234-5678 (店長直通・つながらないときは留守電へ)",
    "03(1234)5678（受付 10 時〜午後 6 時・日曜はお休みです）",
    "+81 (0)3-1234-5678（受付は午前 10 時から午後 6 時まで）",
  ];
  /** 補足が無い電話(番号の中のかっこは、補足ではない): 番号を包む span も、空白も足さない */
  const PLAIN = ["03(1234)5678", "+81 (0)3-1234-5678"];

  test("設定 → 店舗情報: 電話番号の欄の下に、2 列ぶんの幅の注意書き(欄から読み上げにもつながる)", async ({ page }) => {
    for (const width of [320, 390, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/admin/settings");
      const input = page.locator("#shopPhone");
      const name = page.locator("#shopName");
      const note = page.getByText("番号だけを入れてください。受付時間などの補足は、ページの「基本情報の表」に項目を追加して書けます", { exact: true });
      await expect(note).toBeVisible();
      await expect(input).toHaveAttribute("aria-describedby", await note.getAttribute("id") ?? "");
      const [ib, nb, mb] = await Promise.all([input.boundingBox(), note.boundingBox(), name.boundingBox()]);
      expect(nb!.y, `幅 ${width}: 注意書きは入力欄の下`).toBeGreaterThanOrEqual(ib!.y + ib!.height - 0.5);
      expect(nb!.x, `幅 ${width}: 注意書きは店舗名の欄と同じ左端(2 列ぶんの幅の左端)`).toBeCloseTo(mb!.x, 0);
      expect(nb!.x + nb!.width, `幅 ${width}: 注意書きは電話番号の欄の右端まで(2 列ぶんの幅)`).toBeGreaterThanOrEqual(ib!.x + ib!.width - 1);
      // 決め14(D その 3): 幅 320 は 1 列(欄の幅 = 注意書きの幅)。幅 360 以上は、これまでどおり 2 列ぶんの幅
      if (width === 320) expect(nb!.width, `幅 ${width}: 1 列なので、注意書きは欄と同じ幅`).toBeGreaterThanOrEqual(ib!.width - 1);
      else expect(nb!.width, `幅 ${width}: 半分の幅ではない`).toBeGreaterThan(ib!.width * 1.6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `幅 ${width}: 横にはみ出さない`).toBe(true);
    }
    // 入力の検査は変えない: 補足つきの文字も、そのまま入れられる
    await page.locator("#shopPhone").fill(PHONES[0]);
    await expect(page.locator("#shopPhone")).toHaveValue(PHONES[0]);
  });

  test("公開ページの情報の表・「面」の大きな電話・アクセス: 補足つきの電話番号でも、番号は途中で折り返さない(幅 320・390)・補足は番号のうしろに流れる・横にはみ出さない", async ({ page }) => {
    await setLp({});
    const base = baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {};
    const all = [...PHONES, ...PLAIN];
    try {
      for (const [i, phone] of all.entries()) {
        const plain = PLAIN.includes(phone);
        await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: phone, shopAddress: "東京都千代田区1-1" });
        // スタイルのあるページでは、電話のリンクが 44px の横並びの箱になる(これまでの 2 列の崩れはここで起きた)。スタイルの無い(従来の)ページも見る
        for (const style of [null, "natural", "bold"] as const) {
        const doc = normalizeLpDoc({
          meta: { title: "", description: "" },
          ...(style ? { theme: { palette: "linen", font: "style", style, color: { kind: "style" } } } : {}),
          sections: [
            { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
            { id: "info1", type: "info", variant: "table", props: { heading: "店舗情報", rows: [], shopRows: true } },
            { id: "info2", type: "info", variant: "panel", props: { heading: "地図の面", rows: [], shopRows: true } },
            { id: "acc1", type: "access", props: {} },
          ],
        });
        const pageSlug = slug(`phone${i}-${style ?? "legacy"}`);
        await insertPage(created, pageSlug, `p10 電話 ${i} ${style ?? "従来"}`, doc);
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(`/${pageSlug}`);
          const result = await page.evaluate(() => {
            const rows: { where: string; num: string; lines: number; sup: boolean; wrapped: number; flows: boolean }[] = [];
            for (const a of Array.from(document.querySelectorAll('a[href^="tel:"]'))) {
              const heading = a.closest("section")?.querySelector("h2")?.textContent;
              // 情報の表 / 「面」の大きな電話 / アクセス(ヘッダー・フッターなど、セクションの外の電話は other)
              const where = heading === "店舗情報" ? "info" : heading === "地図の面" ? "panel" : heading === "アクセス・営業時間" ? "access" : "other";
              const spans = Array.from(a.querySelectorAll(".whitespace-nowrap"));
              const nowrap = spans[spans.length - 1];
              if (!nowrap) { rows.push({ where, num: a.textContent ?? "", lines: 1, sup: false, wrapped: 0, flows: true }); continue; }
              // 番号は、空白で区切った一つ一つが 1 行(「+81 (0)3-…」は、幅が足りなければ空白のところで折れる。ハイフンの途中では折れない)
              const head = document.createRange();
              head.selectNodeContents(nowrap);
              const lines = Math.max(...spans.map((sp) => new Set(Array.from(sp.getClientRects()).map((r) => Math.round(r.top))).size));
              // 補足(番号の span のうしろから、リンクの終わりまで)
              const rest = document.createRange();
              rest.setStartAfter(nowrap);
              rest.setEndAfter(a.lastChild!);
              const headRects = Array.from(head.getClientRects());
              const last = headRects[headRects.length - 1];
              const left = (a.firstElementChild ?? a).getBoundingClientRect().left;
              // 補足の文字の一つ一つの行は、(a) 番号と同じ行なら、番号の右。(b) それ以外の行は、リンクの左端から始まる。
              // = 番号の右に細く並ぶ 2 列(補足が何行にも折れて、どの行も番号の右の端から始まる)ではなく、文として流れている
              const lines2 = Array.from(rest.getClientRects()).filter((r) => r.width > 0);
              const sameLine = (r: DOMRect) => r.top < last.bottom - 1 && r.bottom > last.top + 1;
              const below = lines2.filter((r) => !sameLine(r));
              rows.push({
                where,
                num: spans.map((sp) => sp.textContent).join(" "),
                lines,
                sup: (a.textContent ?? "").length > spans.map((sp) => sp.textContent).join(" ").length,
                wrapped: below.length,
                flows: lines2.every((r) => (sameLine(r) ? r.left >= last.right - 1 : Math.abs(r.left - left) <= 2)),
              });
            }
            const over = Array.from(document.querySelectorAll("main *, section *")).filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 50)}`);
            return { rows, fit: document.documentElement.scrollWidth <= window.innerWidth, over };
          });
          expect(result.fit, `幅 ${width}・${phone}: 横にはみ出さない(${result.over.join(" | ")})`).toBe(true);
          for (const w of ["info", "panel", "access"]) expect(result.rows.some((r) => r.where === w), `幅 ${width}・${phone}: ${w} に電話がある`).toBe(true);
          for (const r of result.rows) {
            // 情報の表・「面」の大きな電話・アクセスは、どれも同じ見た目(番号は折り返さず、補足は番号のうしろ)。ヘッダー・フッターの電話は、見た目を変えていない
            if (r.where === "other") continue;
            if (plain) {
              // 補足が無い: 番号を包む span は無く、文字のまま(電話の文字が全部、リンクの中にある)
              expect(r.sup, `${r.where}: 補足なし(番号の中のかっこは補足ではない): ${phone}`).toBe(false);
              expect(r.num, `${r.where}: 補足なしは文字のまま(番号を包む箱も空白も足さない)`).toBe(phone);
              continue;
            }
            expect(r.sup, `${r.where}: 補足も残っている`).toBe(true);
            expect(r.lines, `幅 ${width}・${r.where}・${r.num}: 番号は(空白で区切った一つ一つが)1 行`).toBe(1);
            expect(r.flows, `幅 ${width}・${phone}・${style ?? "従来"}: 補足は番号のうしろに文として流れる(2 列にならない)`).toBe(true);
          }
        }
        }
      }
    } finally {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
    }
  });

  test("補足つきの電話: 公開ページのどの電話のリンクも、行き先は番号だけ(情報の表・「面」・アクセス・ヘッダーの電話とボタン・フッター・電話のボタン)。構造化データの telephone も番号だけ", async ({ page }) => {
    await setLp({});
    const base = baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {};
    const header = siteHeaderOf({ ...DEFAULT_LP_HEADER, show: "always", phone: true, showButton: true, button: { label: "お電話はこちら", kind: "tel", url: "" } });
    const doc = normalizeLpDoc({
      meta: { title: "", description: "" },
      sections: [
        { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
        { id: "info1", type: "info", variant: "table", props: { heading: "店舗情報", rows: [], shopRows: true } },
        { id: "info2", type: "info", variant: "panel", props: { heading: "地図の面", rows: [], shopRows: true } },
        { id: "acc1", type: "access", props: {} },
        { id: "cta1", type: "cta", props: { heading: "お電話で", body: "", button: { label: "電話する", kind: "tel", url: "" } } },
      ],
    });
    try {
      await writeSetting("lp-site", { nav: { kind: "pages", homeLabel: "ホーム", items: [], autoAdd: true }, footer: { pages: true, hours: true, sns: false, note: "" }, header });
      for (const [i, phone] of ["03-1234-5678(受付 10 時〜)", "03-1234-5678"].entries()) {
        await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: phone, shopAddress: "東京都千代田区1-1" });
        const name = slug(`tel-${i}`);
        await insertPage(created, name, `p10 電話の行き先 ${i}`, doc);
        await page.setViewportSize({ width: 1100, height: 900 });
        await page.goto(`/${name}`);
        const got = await page.evaluate(() => {
          const links = Array.from(document.querySelectorAll('a[href^="tel:"]')).map((a) => {
            const heading = a.closest("section")?.querySelector("h2")?.textContent ?? "";
            const where = a.closest("header") ? "header" : a.closest("footer") ? "footer" : heading === "店舗情報" ? "info" : heading === "地図の面" ? "panel" : heading === "お電話で" ? "cta" : heading === "アクセス・営業時間" ? "access" : "other";
            return { where, href: a.getAttribute("href") };
          });
          const ld = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent ?? "");
          return { links, ld };
        });
        const places = new Set(got.links.map((l) => l.where));
        for (const w of ["header", "footer", "info", "panel", "access", "cta"]) expect(places.has(w), `${phone}: ${w} に電話のリンクがある`).toBe(true);
        expect(got.links.filter((l) => l.where === "header").length, `${phone}: ヘッダーは電話とボタンの 2 つ`).toBeGreaterThanOrEqual(2);
        for (const l of got.links) expect(l.href, `${phone}: ${l.where} の行き先は番号だけ`).toBe("tel:0312345678");
        const tels = got.ld.flatMap((t) => { const j = JSON.parse(t) as { telephone?: string } | { telephone?: string }[]; return (Array.isArray(j) ? j : [j]).map((x) => x.telephone).filter((x): x is string => !!x); });
        expect(tels.length, `${phone}: 構造化データに telephone がある`).toBeGreaterThan(0);
        for (const t of tels) expect(t, `${phone}: telephone は番号だけ(補足が付かない)`).toBe("03-1234-5678");
      }
    } finally {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
      await setSite(false);
    }
  });

  test("かっこのない補足つきの電話(「03-1234-5678 10:00〜18:00」など): 電話のリンク(情報の表・連絡手段・固定のボタン)も構造化データも、番号だけ。連絡手段と固定のボタンに電話が出る", async ({ page }) => {
    await setLp({});
    const base = baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {};
    const doc = normalizeLpDoc({
      meta: { title: "", description: "" },
      fixedCta: { mode: "bottom", items: [] },
      sections: [
        { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
        { id: "info1", type: "info", variant: "table", props: { heading: "店舗情報", rows: [], shopRows: true } },
        { id: "ct1", type: "contact", props: { heading: "ご連絡", methods: [{ ref: "auto:tel", label: "", note: "", primary: true }] } },
      ],
    });
    try {
      for (const [i, phone] of ["03-1234-5678 10:00〜18:00", "03-1234-5678 水曜定休", "090-1234-5678 店長直通", "０３−１２３４−５６７８ 受付 10 時から"].entries()) {
        await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: phone, shopAddress: "東京都千代田区1-1" });
        const name = slug(`telnote-${i}`);
        await insertPage(created, name, `p10 電話の補足 ${i}`, doc);
        await page.goto(`/${name}`);
        const want = phone.startsWith("090") ? "tel:09012345678" : "tel:0312345678";
        const got = await page.evaluate(() => ({
          contact: Array.from(document.querySelectorAll('a[href^="tel:"]')).filter((a) => a.closest("section")?.querySelector("h2")?.textContent === "ご連絡").map((a) => a.getAttribute("href")),
          info: Array.from(document.querySelectorAll('a[href^="tel:"]')).filter((a) => a.closest("section")?.querySelector("h2")?.textContent === "店舗情報").map((a) => a.getAttribute("href")),
          fixed: Array.from(document.querySelectorAll('[data-lp-fixed-cta] a[href^="tel:"]')).map((a) => a.getAttribute("href")),
          all: Array.from(document.querySelectorAll('a[href^="tel:"]')).map((a) => a.getAttribute("href")),
          ld: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((x) => x.textContent ?? ""),
        }));
        expect(got.fixed, `${phone}: 固定のボタンに電話が出る`).toEqual([want]);
        expect(got.contact, `${phone}: 連絡手段の電話(電話のリンクだけを足したもの)が出る`).toEqual([want]);
        // 先に件数(0 件が、中身を調べる繰り返しを素通りして通らないように)。そのあとで中身
        expect(got.info.length, `${phone}: 情報の表に電話のリンクがある`).toBeGreaterThan(0);
        for (const h of got.info) expect(h, `${phone}: 情報の表の電話のリンクは番号だけ`).toBe(want);
        for (const h of got.all) expect(h, `${phone}: どの電話のリンクも番号だけ`).toBe(want);
        const tels = got.ld.flatMap((t) => { const j = JSON.parse(t) as { telephone?: string } | { telephone?: string }[]; return (Array.isArray(j) ? j : [j]).map((x) => x.telephone).filter((x): x is string => !!x); });
        expect(tels.length, `${phone}: 構造化データに telephone がある`).toBeGreaterThan(0);
        for (const t of tels) expect(t.normalize("NFKC").replace(/\D/g, ""), `${phone}: telephone も番号だけ(全角の数字は、数字として読む)`).toBe(want.slice(4));
      }
    } finally {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
    }
  });

  // 見た目ではない分 その 3 の A: 全角の数字・ふつうと違う横線の電話も、番号として読む(公開ページの行き先・構造化データ・編集画面の「未設定」)
  const READ_PHONES = ["０３−１２３４−５６７８", "03—1234—5678", "０３−１２３４−５６７８（受付 １０ 時〜）"];

  test("全角の数字・ふつうと違う横線の電話: 公開ページのどの電話のリンクも tel:0312345678(見える文字は入力のまま)。構造化データの telephone は半角の番号だけ(03-1234-5678)", async ({ page }) => {
    await setLp({});
    const base = baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {};
    const header = siteHeaderOf({ ...DEFAULT_LP_HEADER, show: "always", phone: true, showButton: true, button: { label: "お電話はこちら", kind: "tel", url: "" } });
    const doc = normalizeLpDoc({
      meta: { title: "", description: "" },
      sections: [
        { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
        { id: "info1", type: "info", variant: "table", props: { heading: "店舗情報", rows: [], shopRows: true } },
        { id: "info2", type: "info", variant: "panel", props: { heading: "地図の面", rows: [], shopRows: true } },
        { id: "acc1", type: "access", props: {} },
        { id: "cta1", type: "cta", props: { heading: "お電話で", body: "", button: { label: "電話する", kind: "tel", url: "" } } },
      ],
    });
    try {
      await writeSetting("lp-site", { nav: { kind: "pages", homeLabel: "ホーム", items: [], autoAdd: true }, footer: { pages: true, hours: true, sns: false, note: "" }, header });
      for (const [i, phone] of READ_PHONES.entries()) {
        await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: phone, shopAddress: "東京都千代田区1-1" });
        const name = slug(`telread-${i}`);
        await insertPage(created, name, `p10 電話を読む ${i}`, doc);
        await page.setViewportSize({ width: 1100, height: 900 });
        await page.goto(`/${name}`);
        const got = await page.evaluate(() => {
          const links = Array.from(document.querySelectorAll('a[href^="tel:"]')).map((a) => {
            const heading = a.closest("section")?.querySelector("h2")?.textContent ?? "";
            const where = a.closest("header") ? "header" : a.closest("footer") ? "footer" : heading === "店舗情報" ? "info" : heading === "地図の面" ? "panel" : heading === "お電話で" ? "cta" : heading === "アクセス・営業時間" ? "access" : "other";
            return { where, href: a.getAttribute("href") };
          });
          const ld = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent ?? "");
          return { links, ld };
        });
        const places = new Set(got.links.map((l) => l.where));
        for (const w of ["header", "footer", "info", "panel", "access", "cta"]) expect(places.has(w), `${phone}: ${w} に電話のリンクがある`).toBe(true);
        for (const l of got.links) expect(l.href, `${phone}: ${l.where} の行き先は番号だけ(半角)`).toBe("tel:0312345678");
        const tels = got.ld.flatMap((t) => { const j = JSON.parse(t) as { telephone?: string } | { telephone?: string }[]; return (Array.isArray(j) ? j : [j]).map((x) => x.telephone).filter((x): x is string => !!x); });
        expect(tels.length, `${phone}: 構造化データに telephone がある`).toBeGreaterThan(0);
        for (const t of tels) expect(t, `${phone}: telephone は半角の番号だけ`).toBe("03-1234-5678");
        // 情報の表に出る電話の文字は、入力のまま(行き先だけ半角)
        const shown = await page.locator('a[href^="tel:"]').evaluateAll((as) => as.filter((a) => a.closest("section")?.querySelector("h2")?.textContent === "店舗情報").map((a) => a.textContent ?? ""));
        expect(shown.length, `${phone}: 情報の表に電話のリンクがある`).toBeGreaterThan(0);
        for (const t of shown) expect(t.replace(/\s/g, ""), `${phone}: 見える文字は入力のまま(補足も残る)`).toBe(phone.replace(/\s/g, ""));
      }
    } finally {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
      await setSite(false);
    }
  });

  test("全角の数字・ふつうと違う横線の電話: ヘッダーの設定の画面で、「電話」の説明とボタンの行き先の注意が「未設定」にならない。電話が空なら「未設定」と出る", async ({ page }) => {
    await setLp({});
    const base = baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {};
    const header = siteHeaderOf({ ...DEFAULT_LP_HEADER, show: "always", phone: true, showButton: true, button: { label: "お電話はこちら", kind: "tel", url: "" } });
    try {
      await writeSetting("lp-site", { nav: { kind: "pages", homeLabel: "ホーム", items: [], autoAdd: true }, footer: { pages: true, hours: true, sns: false, note: "" }, header });
      await page.setViewportSize({ width: 1280, height: 900 });
      for (const phone of [...READ_PHONES, ""]) {
        await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: phone, shopAddress: "東京都千代田区1-1" });
        await page.goto("/admin/lp/site/header");
        const hint = page.getByText("PC の広い画面では番号も出します");
        const unset = page.getByText("お店の電話番号が未設定のため出せません");
        const noteUnset = page.getByText("お店の電話番号が未設定のため、ボタンは表示されません");
        if (phone) {
          await expect(hint, `${phone}: 電話の説明は番号を出すと言う`).toBeVisible();
          await expect(unset, `${phone}: 未設定とは言わない`).toHaveCount(0);
          await expect(noteUnset, `${phone}: ボタンの注意も未設定とは言わない`).toHaveCount(0);
        } else {
          await expect(unset, "空の電話は未設定と言う").toBeVisible();
          await expect(noteUnset, "空の電話はボタンの注意も出る").toBeVisible();
          await expect(hint).toHaveCount(0);
        }
      }
    } finally {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
      await setSite(false);
    }
  });

  // N5: 全角の数字の番号 + かっこの補足は、全角の数字を含む塊を折れない箱に入れない。幅 320 の情報の表・「面」・アクセスで、ページが横にはみ出さない
  test("全角の数字の電話 + かっこの補足(「０３−１２３４−５６７８（受付 １０ 時〜）」): 幅 320 で、ページが横にはみ出さない(従来・ナチュラル・ボールド × 情報の表・「面」・アクセス)。補足は残る", async ({ page }) => {
    await setLp({});
    const base = baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {};
    const phone = "０３−１２３４−５６７８（受付 １０ 時〜）";
    try {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: phone, shopAddress: "東京都千代田区1-1" });
      for (const style of [null, "natural", "bold"] as const) {
        const doc = normalizeLpDoc({
          meta: { title: "", description: "" },
          ...(style ? { theme: { palette: "linen", font: "style", style, color: { kind: "style" } } } : {}),
          sections: [
            { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
            { id: "info1", type: "info", variant: "table", props: { heading: "店舗情報", rows: [], shopRows: true } },
            { id: "info2", type: "info", variant: "panel", props: { heading: "地図の面", rows: [], shopRows: true } },
            { id: "acc1", type: "access", props: {} },
          ],
        });
        const name = slug(`pfull-${style ?? "legacy"}`);
        await insertPage(created, name, `p10 全角の電話と補足 ${style ?? "従来"}`, doc);
        await page.setViewportSize({ width: 320, height: 900 });
        await page.goto(`/${name}`);
        const got = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          inner: window.innerWidth,
          links: Array.from(document.querySelectorAll('a[href^="tel:"]')).flatMap((a) => {
            const heading = a.closest("section")?.querySelector("h2")?.textContent;
            const where = heading === "店舗情報" ? "info" : heading === "地図の面" ? "panel" : heading === "アクセス・営業時間" ? "access" : null;
            return where ? [{ where, text: (a.textContent ?? "").replace(/\s/g, ""), href: a.getAttribute("href") }] : [];
          }),
        }));
        const where = new Set(got.links.map((l) => l.where));
        for (const w of ["info", "panel", "access"]) expect(where.has(w), `${style ?? "従来"}: ${w} に電話のリンクがある`).toBe(true);
        for (const l of got.links) {
          expect(l.href, `${style ?? "従来"} ${l.where}: 行き先は番号だけ`).toBe("tel:0312345678");
          expect(l.text, `${style ?? "従来"} ${l.where}: 補足も残る`).toBe(phone.replace(/\s/g, ""));
        }
        expect(got.scroll, `${style ?? "従来"}: 幅 320 でページが横にはみ出さない`).toBeLessThanOrEqual(got.inner);
      }
    } finally {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
    }
  });

  // 決め 8(D その 3 の B): かっこでない補足つきの電話。番号の塊(半角の数字・+・かっこ・ハイフンだけで 5〜14 文字)を、途中で折り返さない箱に入れる
  const NOTE_CHUNK = /^[+\d()-]{5,14}$/;
  const NOTE_PHONES = ["03-1234-5678 / 090-1234-5678", "TEL 03-1234-5678 平日のみ", "03-1234-5678 受付 10 時〜", "03-1234-5678 10:00〜18:00", "+81 (0)3-1234-5678 受付 10 時〜"];
  /** 箱を足さない電話(今までどおり文字のまま): 番号だけ・全角の数字・空白のない並び・変わった横線(U+2011)・15 文字と 16 文字の塊(上の限りの外。HTML は main と同じ) */
  const NO_BOX_PHONES = ["03-1234-5678", "０３−１２３４−５６７８ 受付", "03-1234-5678/090-1234-5678", "03\u20111234\u20115678 受付 10 時〜", "+81-3-1234-5678 受付 10 時〜", "+81-90-1234-5678 受付 10 時〜"];

  test("かっこのない補足つきの電話: 番号の塊は途中で折り返さない・補足は残る・横にはみ出さない・押せる高さは変わらない(幅 320・390 × 従来・ナチュラル・ボールド × 情報の表・「面」・アクセス)。番号だけ・全角・空白なしは箱を足さない。行き先は番号だけ", async ({ page }) => {
    test.setTimeout(240_000);
    await setLp({});
    const base = baseline!.shop.value ? (JSON.parse(baseline!.shop.value) as object) : {};
    try {
      for (const [i, phone] of [...NOTE_PHONES, ...NO_BOX_PHONES].entries()) {
        const noBox = NO_BOX_PHONES.includes(phone);
        const chunks = phone.split(/\s+/).filter((c) => NOTE_CHUNK.test(c));
        if (!noBox) expect(chunks.length, `${phone}: 番号の塊がある(この試験の前提)`).toBeGreaterThan(0);
        await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: phone, shopAddress: "東京都千代田区1-1" });
        for (const style of [null, "natural", "bold"] as const) {
          const doc = normalizeLpDoc({
            meta: { title: "", description: "" },
            ...(style ? { theme: { palette: "linen", font: "style", style, color: { kind: "style" } } } : {}),
            sections: [
              { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
              { id: "info1", type: "info", variant: "table", props: { heading: "店舗情報", rows: [], shopRows: true } },
              { id: "info2", type: "info", variant: "panel", props: { heading: "地図の面", rows: [], shopRows: true } },
              { id: "acc1", type: "access", props: {} },
            ],
          });
          const pageSlug = slug(`pnote${i}-${style ?? "legacy"}`);
          await insertPage(created, pageSlug, `p10 電話の塊 ${i} ${style ?? "従来"}`, doc);
          for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto(`/${pageSlug}`);
            // 電話のリンク(情報の表・「面」・アクセス)の、箱・行・高さ・行き先を、今の状態と、箱の「折り返さない」をなくした状態(= 変える前と同じ折れ方)の両方で測る
            const measure = () =>
              page.evaluate(() => {
                return Array.from(document.querySelectorAll('a[href^="tel:"]')).flatMap((a) => {
                  const heading = a.closest("section")?.querySelector("h2")?.textContent;
                  const where = heading === "店舗情報" ? "info" : heading === "地図の面" ? "panel" : heading === "アクセス・営業時間" ? "access" : null;
                  if (!where) return [];
                  const boxes = Array.from(a.querySelectorAll(".whitespace-nowrap"));
                  const tops = (e: Element) => new Set(Array.from(e.getClientRects()).map((r) => Math.round(r.top))).size;
                  return [{
                    where,
                    text: a.textContent ?? "",
                    href: a.getAttribute("href") ?? "",
                    boxes: boxes.map((b) => b.textContent ?? ""),
                    boxLines: boxes.map(tops),
                    linkLines: (() => {
                      const rg = document.createRange();
                      rg.selectNodeContents(a);
                      return new Set(Array.from(rg.getClientRects()).filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
                    })(),
                    height: a.getBoundingClientRect().height,
                  }];
                });
              });
            const now = await measure();
            const fit = await page.evaluate(() => ({ ok: document.documentElement.scrollWidth <= window.innerWidth, ld: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((x) => x.textContent ?? "") }));
            const tag = await page.addStyleTag({ content: ".whitespace-nowrap{white-space:normal !important}" });
            const before = await measure();
            await tag.evaluate((e) => (e as Element).remove());
            const key = `幅 ${width}・${phone}・${style ?? "従来"}`;
            expect(fit.ok, `${key}: 横にはみ出さない`).toBe(true);
            expect(now.map((r) => r.where).sort(), `${key}: 情報の表・「面」(表の行と大きな電話の 2 つ)・アクセスに電話がある`).toEqual(["access", "info", "panel", "panel"]);
            for (const [k, r] of now.entries()) {
              const b = before[k];
              const at = `${key}・${r.where}`;
              expect(r.text, `${at}: 電話の文字は、補足も含めて全部残る`).toBe(phone);
              if (noBox) {
                expect(r.boxes, `${at}: 箱を足さない(HTML は今までどおり)`).toEqual([]);
              } else {
                expect(r.boxes.slice().sort(), `${at}: 番号の塊だけが箱に入る`).toEqual(chunks.slice().sort());
                for (const [j, n] of r.boxLines.entries()) expect(n, `${at}: 番号の塊「${r.boxes[j]}」は 1 行`).toBe(1);
                // 押せる箱の高さは、行の数が同じなら変えない(箱を足したことで、押せる範囲が変わらない)
                if (b.linkLines === r.linkLines) expect(Math.abs(r.height - b.height), `${at}: 押せる高さは今までと同じ`).toBeLessThanOrEqual(0.5);
              }
              if (style) expect(r.height, `${at}: 押せる高さは 44px 以上`).toBeGreaterThanOrEqual(44);
              expect(r.href, `${at}: 行き先は番号だけ`).toBe(`tel:${phoneDigits(phone)}`);
              expect(r.href, `${at}: 行き先は数字と + だけ`).toMatch(/^tel:\+?\d+$/);
            }
            const tels = fit.ld.flatMap((t) => { const j = JSON.parse(t) as { telephone?: string } | { telephone?: string }[]; return (Array.isArray(j) ? j : [j]).map((x) => x.telephone).filter((x): x is string => !!x); });
            expect(tels.length, `${key}: 構造化データに telephone がある`).toBeGreaterThan(0);
            for (const t of tels) expect(t.normalize("NFKC").replace(/\D/g, ""), `${key}: telephone は変わらない(番号だけ)`).toBe(phoneDigits(phone).replace(/\D/g, ""));
          }
        }
      }
    } finally {
      await writeSetting("shop", { ...base, shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
    }
  });
});

test.describe("同意カードの枠(C5)・編集画面の狭い枠の見出し(C7)", () => {
  /** スタイルを決めたページ(SNS は YouTube と X。設定「確認する」がオンのとき、どちらも同意カードになる) */
  const styled = (style: string) =>
    normalizeLpDoc({
      meta: { title: "", description: "" },
      theme: { palette: "linen", font: "style", style, color: { kind: "style" } },
      sections: [
        { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
        { id: "sns1", type: "sns", variant: "cards", props: { eyebrow: "", heading: "SNS・動画", lead: "", items: [item("youtube", "動画"), item("x", "投稿")] } },
      ],
    });

  test("5 つのスタイル × 幅 390・1100: 同意カードに 1px の枠があり、線と(カード・ページの)背景の差は 3:1 以上", async ({ page }) => {
    await setLp({ confirmEmbeds: true });
    await fakeExternals(page);
    for (const style of LP_STYLE_IDS) {
      const path = `/${slug(`cframe-${style}`)}`;
      await insertPage(created, slug(`cframe-${style}`), `p10 枠 ${style}`, styled(style));
      for (const width of [390, 1100]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const consent = page.locator(".lp-sns-emb[data-state='consent']");
        await expect(consent).toHaveCount(2);
        const r = await consent.first().evaluate((el) => {
          const px = (c: string) => {
            const cv = document.createElement("canvas");
            cv.width = cv.height = 1;
            const g = cv.getContext("2d", { willReadFrequently: true })!;
            g.fillStyle = "#000";
            g.clearRect(0, 0, 1, 1);
            g.fillStyle = c;
            g.fillRect(0, 0, 1, 1);
            const d = g.getImageData(0, 0, 1, 1).data;
            return [d[0], d[1], d[2], d[3]];
          };
          const lum = ([r, g, b]: number[]) => {
            const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const ratio = (a: string, b: string) => { const [x, y] = [lum(px(a)), lum(px(b))]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
          const cs = getComputedStyle(el);
          const card = getComputedStyle(el.closest(".lp-sns-card")!);
          const line = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 ? { w: parseFloat(cs.outlineWidth), c: cs.outlineColor, kind: "outline" } : cs.borderTopStyle !== "none" && parseFloat(cs.borderTopWidth) > 0 ? { w: parseFloat(cs.borderTopWidth), c: cs.borderTopColor, kind: "border" } : null;
          const box = el.getBoundingClientRect();
          const cardBox = el.closest(".lp-sns-card")!.getBoundingClientRect();
          return { line, vsEmb: line ? ratio(line.c, cs.backgroundColor) : 0, vsCard: line ? ratio(line.c, card.backgroundColor) : 0, inside: box.left >= cardBox.left - 0.5 && box.right <= cardBox.right + 0.5, fit: document.documentElement.scrollWidth <= window.innerWidth };
        });
        const at = `${style}/${width}`;
        expect(r.line, `${at}: 枠がある`).not.toBeNull();
        expect(r.line!.w, `${at}: 枠は 1px`).toBe(1);
        expect(r.vsEmb, `${at}: 線と同意カードの背景の差(3:1 以上)`).toBeGreaterThanOrEqual(3);
        expect(r.vsCard, `${at}: 線とカードの背景の差(3:1 以上)`).toBeGreaterThanOrEqual(3);
        expect(r.inside, `${at}: カードの外へはみ出さない(浮かない)`).toBe(true);
        expect(r.fit, `${at}: 横にはみ出さない`).toBe(true);
        await shot(page.locator(".lp-sns-card").first(), `consent-frame-${style}-${width}.png`);
      }
    }
  });

  test("5 つのスタイル × 幅 390・1100: 同意カードの枠線の角は、カードの下の角の丸みに沿う(丸いスタイルは丸く・四角いスタイルは四角いまま。上の角は四角)", async ({ page }) => {
    await setLp({ confirmEmbeds: true });
    await fakeExternals(page);
    const radii: Record<string, number> = {};
    for (const style of LP_STYLE_IDS) {
      await insertPage(created, slug(`cround-${style}`), `p10 角 ${style}`, styled(style));
      for (const width of [390, 1100]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${slug(`cround-${style}`)}`);
        const consent = page.locator(".lp-sns-emb[data-state='consent']");
        await expect(consent).toHaveCount(2);
        for (const i of [0, 1]) {
          const r = await consent.nth(i).evaluate((el) => {
            const corners = (e: Element) => {
              const cs = getComputedStyle(e);
              return { tl: parseFloat(cs.borderTopLeftRadius), tr: parseFloat(cs.borderTopRightRadius), bl: parseFloat(cs.borderBottomLeftRadius), br: parseFloat(cs.borderBottomRightRadius) };
            };
            const card = el.closest(".lp-sns-card")!;
            const cc = getComputedStyle(card);
            const a = el.getBoundingClientRect();
            const b = card.getBoundingClientRect();
            const bw = { l: parseFloat(cc.borderLeftWidth), r: parseFloat(cc.borderRightWidth), b: parseFloat(cc.borderBottomWidth) };
            // 同意カードは、カードの枠線の内側いっぱい(下・左右)に広がる
            const flush = Math.abs(a.bottom - (b.bottom - bw.b)) <= 1.5 && Math.abs(a.left - (b.left + bw.l)) <= 1.5 && Math.abs(a.right - (b.right - bw.r)) <= 1.5;
            return { emb: corners(el), card: corners(card), bw, flush, box: `枠 ${[a.left, a.right, a.bottom].map(Math.round)} カード ${[b.left, b.right, b.bottom].map(Math.round)}` };
          });
          const at = `${style}/${width}/${i}`;
          expect(r.flush, `${at}: 同意カードは、カードの下の端・左右の端まで広がる(角が重なる): ${r.box}`).toBe(true);
          // カードの内側の角の丸み = 外の丸み − 枠の太さ(枠の無いスタイルは、カードと同じ)
          expect(r.emb.bl, `${at}: 左下の角の丸み = カードの内側と同じ`).toBeCloseTo(Math.max(0, r.card.bl - r.bw.b), 1);
          expect(r.emb.br, `${at}: 右下の角の丸み = カードの内側と同じ`).toBeCloseTo(Math.max(0, r.card.br - r.bw.b), 1);
          expect(r.emb.tl + r.emb.tr, `${at}: 上の角は四角(見出しとつながる)`).toBe(0);
          radii[style] = r.card.bl;
        }
      }
    }
    expect(radii.natural, "natural は丸いスタイル(丸みがあるのに角が四角、を見逃さない)").toBeGreaterThan(0);
    expect(Object.values(radii).some((v) => v === 0), "四角いスタイルもある(四角いままであることを確かめられる)").toBe(true);
  });

  test("3 列の狭い枠(公開ページ 幅 800・編集画面 幅 1280): 見出しは単語の途中で折れない(「Facebook / ページ」)", async ({ page }) => {
    await setLp({});
    await fakeExternals(page);
    const id = await insertPage(created, slug("c7"), "p10 狭い枠の見出し", snsDoc("cards", [{ kind: "facebook", url: URLS.facebook, title: "Facebook ページ" }, item("youtube", "新作のご案内動画"), { kind: "instagram", url: URLS.instagram, title: "Instagram の投稿" }]));
    const lines = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll(".lp-sns-card .lp-sns-name")).map((e) => {
          const t = e.firstChild as Text;
          const out: string[] = [];
          let cur = "";
          let top = -1;
          const r = document.createRange();
          for (let i = 0; i < t.length; i++) {
            r.setStart(t, i);
            r.setEnd(t, i + 1);
            const b = r.getClientRects()[0];
            if (!b) continue;
            if (Math.round(b.top) !== top) { if (cur) out.push(cur); cur = ""; top = Math.round(b.top); }
            cur += t.data[i];
          }
          if (cur) out.push(cur);
          return { box: Math.round(e.getBoundingClientRect().width), lines: out.map((l) => l.trim()) };
        }),
      );
    // 公開ページ(幅 800 = 3 列・見出しの枠は 106px)
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto(`/${slug("c7")}`);
    await expect(page.locator(".lp-sns-card")).toHaveCount(3);
    let got = await lines();
    expect(got[0].box, "見出しの枠は狭い(3 列)").toBeLessThan(130);
    expect(got[0].lines, "公開ページ").toEqual(["Facebook", "ページ"]);
    expect(got[2].lines, "公開ページ").toEqual(["Instagram", "の投稿"]);
    // 編集画面(幅 1280 のとき、見出しの枠は 123px)
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/admin/lp-editor/${id}`);
    await expect(page.locator("[data-lp-canvas] .lp-sns-card")).toHaveCount(3);
    got = await lines();
    expect(got[0].box, "見出しの枠は狭い(3 列)").toBeLessThan(130);
    expect(got[0].lines, "編集画面").toEqual(["Facebook", "ページ"]);
    expect(got[2].lines, "編集画面").toEqual(["Instagram", "の投稿"]);
    expect(got[1].lines.join(""), "日本語だけの見出しは、枠に入る長さなら折らない").toBe("新作のご案内動画");
  });

  // 決め 7(D その 3 の B): 3 列の狭い枠(幅 800)で、日本語の見出しの最後の 1〜2 文字だけが次の行に残らない。足した決まり(text-wrap: balance など)を、同じ実行の中で
  // 「main の決まり」に戻した状態(同じページ・同じ幅)と比べる。行の分かれ方そのもの(どこで折れるか)は固定しない(字の幅で変わる。CI は Linux)
  test("3 列の狭い枠の日本語の見出し(幅 800): どの行も 2 文字以上・行の数は増えない。ほかの幅・編集画面・カードの箱・押せる範囲は変わらない", async ({ page }) => {
    test.setTimeout(120_000);
    await fakeExternals(page);
    const jp = [item("youtube", "新作のご案内動画"), item("youtube", "店内の様子をご紹介する動画"), item("youtube", "最新のお知らせ")];
    const en = [{ kind: "facebook" as const, url: URLS.facebook, title: "Facebook ページ" }, item("youtube", "新作のご案内動画"), { kind: "instagram" as const, url: URLS.instagram, title: "Instagram の投稿" }];
    const jpId = await insertPage(created, slug("c7b-jp"), "p10 見出し 日本語", snsDoc("cards", jp));
    const enId = await insertPage(created, slug("c7b-en"), "p10 見出し 英語まじり", snsDoc("cards", en));
    await insertPage(created, slug("c7b-links"), "p10 見出し リンク", snsDoc("links", [...jp, en[0], en[2]]));
    // 足した決まりを外した状態 = main の決まり(keep-all・折り方は自動・行は均等にしない)。:where で詳しさ 0 の決まりなので、クラス 1 つの決まりで上書きできる
    const MAIN = ".lp-sns-name{word-break:keep-all;line-break:auto;text-wrap:wrap}";
    type Card = { lines: string[]; x: number; y: number; w: number; h: number; box: number };
    const read = () =>
      page.evaluate((): Card[] =>
        Array.from(document.querySelectorAll(".lp-sns-name")).map((e) => {
          const out: string[] = [];
          let cur = "";
          let top = -1;
          const r = document.createRange();
          const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
          for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
            for (let i = 0; i < t.length; i++) {
              r.setStart(t, i);
              r.setEnd(t, i + 1);
              const b = r.getClientRects()[0];
              if (!b) continue;
              if (Math.round(b.top) !== top) { if (cur) out.push(cur); cur = ""; top = Math.round(b.top); }
              cur += t.data[i];
            }
          }
          if (cur) out.push(cur);
          const c = (e.closest(".lp-sns-card, .lp-sns-link") as HTMLElement).getBoundingClientRect();
          return { lines: out.map((l) => l.trim()), x: c.x, y: c.y + window.scrollY, w: c.width, h: c.height, box: e.getBoundingClientRect().width };
        }),
      );
    /** 今の状態と、足した決まりを外した状態(main の決まり)を、同じページで続けて測る */
    const both = async () => {
      const now = await read();
      const tag = await page.addStyleTag({ content: MAIN });
      const main = await read();
      await tag.evaluate((e) => (e as Element).remove());
      return { now, main };
    };
    const open = async (width: number, url: string, ready: string, count = 3) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(url);
      await expect(page.locator(ready)).toHaveCount(count);
    };

    // (a) 公開ページ 幅 800(3 列): どの行も 2 文字以上。行の数は main より増えない
    await open(800, `/${slug("c7b-jp")}`, ".lp-sns-card");
    let r = await both();
    expect(r.now.length, "見出しは 3 つ").toBe(3);
    for (const [i, c] of r.now.entries()) {
      expect(c.box, "見出しの枠は狭い(3 列)").toBeLessThan(130);
      expect(c.lines.join(""), `見出し ${i}: 文字は全部ある`).toBe(jp[i].title);
      for (const l of c.lines) expect(l.length, `幅 800・見出し ${i}「${c.lines.join(" / ")}」: どの行も 2 文字以上`).toBeGreaterThanOrEqual(2);
      expect(c.lines.length, `幅 800・見出し ${i}: 行の数は main(${r.main[i].lines.join(" / ")})より増えない`).toBeLessThanOrEqual(r.main[i].lines.length);
    }
    // (b) 「Facebook ページ」「Instagram の投稿」は、今までどおり空白のところで折れる(main と同じ)
    await open(800, `/${slug("c7b-en")}`, ".lp-sns-card");
    r = await both();
    expect(r.now[0].lines, "公開ページ 幅 800").toEqual(["Facebook", "ページ"]);
    expect(r.now[2].lines, "公開ページ 幅 800").toEqual(["Instagram", "の投稿"]);
    expect([r.now[0].lines, r.now[2].lines], "公開ページ 幅 800: main と同じ折れ方").toEqual([r.main[0].lines, r.main[2].lines]);

    // (c) 幅 700・1000 の公開ページと、幅 1280 の編集画面: 1 行に入る見出しは main と同じ。2 行以上になる見出しは、行の数が main と同じで、1 文字だけの行が無い
    // (空白のある見出しは、どの幅でも main と同じ折れ方。2 行になる日本語の見出しは、2 行を均等にするので、折れる位置は変わりうる = 結果に書く)
    const sameAsMain = (where: string, got: { now: Card[]; main: Card[] }) => {
      for (const [i, c] of got.now.entries()) {
        const m = got.main[i];
        const at = `${where}・見出し ${i}(${c.lines.join(" / ")} ← main: ${m.lines.join(" / ")})`;
        expect(c.lines.length, `${at}: 行の数は main と同じ`).toBe(m.lines.length);
        if (m.lines.length === 1 || /\s/.test(c.lines.join(""))) expect(c.lines, `${at}: main と同じ折れ方`).toEqual(m.lines);
        else for (const l of c.lines) expect(l.length, `${at}: どの行も 2 文字以上`).toBeGreaterThanOrEqual(2);
      }
    };
    for (const width of [700, 1000]) {
      for (const name of ["c7b-jp", "c7b-en"]) {
        await open(width, `/${slug(name)}`, ".lp-sns-card");
        sameAsMain(`公開ページ 幅 ${width}・${name}`, await both());
      }
    }
    for (const [name, id] of [["c7b-jp", jpId], ["c7b-en", enId]] as const) {
      await open(1280, `/admin/lp-editor/${id}`, "[data-lp-canvas] .lp-sns-card");
      const e = await both();
      expect(e.now[0].box, "編集画面: 見出しの枠は狭い(3 列)").toBeLessThan(130);
      sameAsMain(`編集画面 幅 1280・${name}`, e);
    }

    // (d) カードの箱(横の位置・幅・見出しの行の数が同じカードの高さ・上の位置)は main と同じ。リンクの並び(embed を読まないので、高さが読み込みで変わらない)で比べる
    for (const width of [700, 800, 1000]) {
      await open(width, `/${slug("c7b-links")}`, ".lp-sns-link", 5);
      const g = await both();
      let sameSoFar = true;
      for (const [i, c] of g.now.entries()) {
        const m = g.main[i];
        const at = `リンクの並び 幅 ${width}・カード ${i}`;
        expect(Math.abs(c.x - m.x), `${at}: 横の位置`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(c.w - m.w), `${at}: 幅`).toBeLessThanOrEqual(0.5);
        if (c.lines.length === m.lines.length) expect(Math.abs(c.h - m.h), `${at}: 高さ`).toBeLessThanOrEqual(0.5);
        else sameSoFar = false;
        if (sameSoFar) expect(Math.abs(c.y - m.y), `${at}: 上の位置(ここまでのカードは行の数が同じ)`).toBeLessThanOrEqual(0.5);
      }
    }
    // 幅 320 は横にはみ出さない。幅 390 は、押せるものが 44px 以上のまま
    for (const name of ["c7b-links", "c7b-jp", "c7b-en"]) {
      await page.setViewportSize({ width: 320, height: 900 });
      await page.goto(`/${slug(name)}`);
      await page.locator(".lp-sns").scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} 幅 320: 横にはみ出さない`).toBe(true);
      await page.setViewportSize({ width: 390, height: 900 });
      await page.goto(`/${slug(name)}`);
      await page.locator(".lp-sns").scrollIntoViewIfNeeded();
      const small = await page.locator(".lp-sns").locator("a, button").evaluateAll((els) =>
        els
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .map((e) => ({ t: (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 24), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width }))
          .filter((x) => x.h < 43.5 || x.w < 43.5),
      );
      expect(small, `${name} 幅 390: 44px 未満の押すもの`).toEqual([]);
    }
  });
});
