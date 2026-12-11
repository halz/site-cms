// P10: セクション「SNS・動画」を、本物の Chromium で確かめる(公開ページ・編集画面・ページの下の SNS のバッジ)。
//  ・外へは本当には通信しない: 外部のホストは全部 fixtures.ts の blocked がふさぎ(試みがあればテストが失敗)、決めた 6 つのホストにだけ、このページに限って偽のスクリプト・偽の iframe を返す(sns-util.ts)
//  ・確かめること: サーバーの HTML に外部の読み込みが無い / 画面に近づくまで通信ゼロ / 近づくと読む / X は押すまで読まない / 設定「確認する」がオンなら全部、押すまで読まない
//                 8 秒で失敗の表示(Playwright の時計を進める。テスト専用の裏口は無い)/ スクリプトの失敗 / リンクカードは通信ゼロで、URL は ID から作り直した形だけ / 使えない URL は出ない
//                 1 本を大きく / 表示できる項目が無ければセクションごと出ない(編集画面は理由つきで全部出す) / 編集画面は外へ通信せず、目印の枠 / ページの下のバッジ(順・44px・新しいタブ)
// 触る設定(lp・lp-site・lp-line-qr・shop・permissions。key の一覧は sns-util.ts)は、あったか・値まで控えて、終わりに(途中で失敗しても)元へ戻す。作るページ(URL 名 p10-…)は、作ったときの id だけを消す。
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { SNS_LOAD_TIMEOUT_MS } from "@/lp/core/sns";
import { expect, openDb, test } from "./fixtures";
import { fakeExternals, deletePages, insertPage, item, type Item, SNS_SETTING_KEYS, snsDoc, URLS } from "./sns-util";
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

const ALL_KINDS: Item[] = [item("x", "X の投稿"), item("instagram", "Instagram の投稿"), item("youtube", "YouTube の動画"), item("tiktok", "TikTok の動画"), item("facebook", "Facebook ページ"), item("threads", "Threads の投稿")];

test.beforeAll(async () => {
  const c = await openDb();
  try {
    for (const name of ["cards", "consent", "links", "feature", "empty", "fail", "threads", "foot-on", "foot-off", "foot-none"]) {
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
    await expect(emb(page, "youtube").getByRole("link", { name: /YouTubeで見る/ })).toHaveAttribute("href", URLS.youtube);
    // 近づくと読む(YouTube・TikTok は iframe・Instagram・Facebook は偽のスクリプトが描く)
    for (const k of ["youtube", "instagram", "tiktok", "facebook"]) {
      await emb(page, k).scrollIntoViewIfNeeded();
      await expect(emb(page, k)).toHaveAttribute("data-state", "ready");
      await expect(emb(page, k).locator("iframe")).toHaveCount(1);
    }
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
    await expect(emb(page, "youtube")).toHaveAttribute("data-state", "ready");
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
    await expect(yt.getByRole("status")).toHaveText("YouTubeを読み込んでいます…");
    await shot(page.locator(".lp-sns"), "cards-1100-loading.png");
    // 8 秒の手前では、まだ読み込み中
    await page.clock.fastForward(SNS_LOAD_TIMEOUT_MS - 1000);
    await expect(yt).toHaveAttribute("data-state", "loading");
    await page.clock.fastForward(1000);
    await expect(yt).toHaveAttribute("data-state", "failed");
    await expect(yt.getByRole("status")).toContainText("表示できませんでした");
    await expect(yt.getByRole("link", { name: /YouTubeで見る/ })).toHaveAttribute("href", URLS.youtube);
    await expect(yt.getByRole("link", { name: /YouTubeで見る/ })).toHaveAttribute("target", "_blank");
    await shot(page.locator(".lp-sns"), "cards-1100-failed.png");
    // X: 押す → スクリプトの読み込みが失敗 → すぐ失敗の表示
    const x = emb(page, "x");
    await x.getByRole("button", { name: "X の投稿を表示する" }).click();
    await expect(x).toHaveAttribute("data-state", "failed");
    await expect(x.getByRole("link", { name: /Xで見る/ })).toHaveAttribute("href", URLS.x);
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
    await expect(emb(page, "youtube")).toHaveAttribute("data-state", "ready");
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
