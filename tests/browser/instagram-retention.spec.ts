// P10b: Instagram の「画像が取れない動画」の代わりのタイルと、Google の口コミの保存期間(30 日)を、本物の Chromium で確かめる(公開ページ)。
//  ・外へは通信しない: 外部のホストは fixtures.ts の blocked が全部ふさぎ(試みがあればテストが失敗)、サーバー側の取り込み(公開ページを見ると走る Instagram の取り込み)は、
//    接続の「最後に取り込んだ日時」を未来にして、走らないようにしてある(本当の Instagram・Google へは行かない)。接続の鍵は架空の文字
//  ・確かめること: 代わりのタイル(リンク・別のタブ・読み上げ名・正方形・44px の丸・札「リール」・キーボードの輪・はみ出しなし・色の対比)を、2 つの並べ方 × 幅 320・390・1100 × 5 スタイルで /
//    ふつうのタイルと混ざった並び・全部が代わりのタイル / 画像が後から取れたら、ふつうのタイルに変わる(それまでの /site-assets/ig/[id] は 404) / 保存から 30 日より前の口コミは、公開ページに出ない
// 触るもの: 接続(social_connections の instagram・google)・Instagram の投稿・口コミは、このテスト用の行だけ(id・provider を指して)消す。始める前に同じ接続が既にあれば、何も書かずに失敗する(上書きも削除もしない)。
// 作るページ(URL 名 p10b-…)は、作ったときの id だけを消す。外の「いま」を待つことはしない(口コミの保存日時を、30 日より前・後の値で、最初から置く)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { normalizeLpDoc } from "@/lp/core/doc";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { expect, openDb, test } from "./fixtures";
import { PIXEL_PNG } from "./pixel";
import { deletePages, insertPage } from "./sns-util";
import { runAll } from "./teardown";

const SHOTS = process.env.P10B_SHOTS ?? "";
const shot = async (target: Page | Locator, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await target.screenshot({ path: join(SHOTS, name) });
};

// 公開ページの内容はサーバーがキャッシュする(ビルドの中に残る)。DB を直接書くので、ページの URL 名は、実行ごと・テストごとに別にする
const RUN = Date.now().toString(36);
const slug = (name: string) => `p10b-${name}-${RUN}`;
const NUM = String(Date.now());
const mid = (n: string) => `${NUM}${n.charCodeAt(0)}`; // 投稿の id(/site-assets/ig/[id] は数字だけの id を受け付ける。n は 1 文字。実行ごとに別)
const created: number[] = [];
const mediaIds: string[] = [];
const reviewIds: string[] = [];
let madeIg = false;
let madeGoogle = false;

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString();
const FUTURE = iso(Date.now() + DAY); // 最後に取り込んだ日時。未来にして、公開ページの表示のあとの取り込みを走らせない

async function exists(sql: string, args: string[]) {
  const c = await openDb();
  try {
    return (await c.execute({ sql, args })).rows.length > 0;
  } finally {
    c.close();
  }
}

test.beforeAll(async () => {
  if (await exists("select 1 from social_connections where provider = ?", ["instagram"])) throw new Error("Instagram の接続が、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、その行を手で消す)");
  if (await exists("select 1 from social_connections where provider = ?", ["google"])) throw new Error("Google の接続が、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、その行を手で消す)");
});

test.afterAll(async () => {
  await runAll([
    ["作ったページの削除", () => deletePages(created)],
    [
      "投稿・口コミ・接続の削除",
      async () => {
        const c = await openDb();
        try {
          for (const id of mediaIds) await c.execute({ sql: "delete from instagram_media where id = ?", args: [id] });
          for (const id of reviewIds) await c.execute({ sql: "delete from google_reviews where id = ?", args: [id] });
          if (madeIg) await c.execute({ sql: "delete from social_connections where provider = ?", args: ["instagram"] });
          if (madeGoogle) await c.execute({ sql: "delete from social_connections where provider = ?", args: ["google"] });
        } finally {
          c.close();
        }
      },
    ],
  ]);
});

async function connectIg() {
  if (madeIg) return;
  const c = await openDb();
  try {
    const now = iso(Date.now());
    await c.execute({
      sql: "insert into social_connections (provider, account_id, account_name, access_token, last_sync_at, connected_at, updated_at) values ('instagram', ?, ?, ?, ?, ?, ?)",
      args: ["17840000000000000", "sample_shop", "fake-token-not-real", FUTURE, now, now],
    });
    madeIg = true;
  } finally {
    c.close();
  }
}

const reelUrl = (n: string) => `https://www.instagram.com/reel/${mid(n)}/`;
const postUrl = (n: string) => `https://www.instagram.com/p/${mid(n)}/`;
type Kind = "reel" | "photo";
/** 投稿を 1 件(画像なしの動画 / 写真)。posted = 並びの順(大きいほど新しい)。同じ id が既にあれば失敗する(上書きしない) */
async function addMedia(n: string, kind: Kind, posted: number) {
  const c = await openDb();
  try {
    const id = mid(n);
    if ((await c.execute({ sql: "select 1 from instagram_media where id = ?", args: [id] })).rows.length) throw new Error(`投稿 ${id} が、すでにある`);
    const now = iso(Date.now());
    await c.execute({
      sql: "insert into instagram_media (id, media_type, caption, permalink, posted_at, content_type, data, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
      args: [id, kind === "reel" ? "VIDEO" : "IMAGE", `投稿 ${n}`, kind === "reel" ? reelUrl(n) : postUrl(n), iso(Date.UTC(2026, 10, 1) + posted * DAY), kind === "reel" ? "" : "image/png", kind === "reel" ? new Uint8Array(0) : PIXEL_PNG, now],
    });
    mediaIds.push(id);
  } finally {
    c.close();
  }
}
async function setPosted(order: string[]) {
  // order の先頭が一番新しい
  const c = await openDb();
  try {
    for (const [i, n] of order.entries()) await c.execute({ sql: "update instagram_media set posted_at = ? where id = ?", args: [iso(Date.UTC(2026, 10, 1) + (order.length - i) * DAY), mid(n)] });
  } finally {
    c.close();
  }
}

const igDoc = (variant: "grid" | "scroll", style: string, count = 9) =>
  normalizeLpDoc({
    meta: { title: "", description: "" },
    theme: { palette: "linen", font: "style", style, color: { kind: "style" } },
    sections: [
      { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
      { id: "ig1", type: "instagram", variant, props: { eyebrow: "", heading: "Instagram", lead: "", count, showButton: true, buttonLabel: "Instagram をフォロー" } },
    ],
  });
const mk = async (name: string, doc: object) => {
  await insertPage(created, slug(name), `p10b ${name}`, doc);
  return `/${slug(name)}`;
};

// 色の測り方: 描画された値(computed)を読み、canvas で 1 画素に直して対比を出す
const MEASURE = `(tile) => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, a, bot) => top.slice(0, 3).map((v, i) => v * a + bot[i] * (1 - a));
  const cs = getComputedStyle(tile);
  const surface = rgb(cs.getPropertyValue("--lp-surface")), line = rgb(cs.getPropertyValue("--lp-line")), bg = rgb(cs.getPropertyValue("--lp-bg")), fg = rgb(cs.getPropertyValue("--lp-fg"));
  const play = tile.querySelector(".lp-ig-ph-play"), tag = tile.querySelector(".lp-ig-ph-tag");
  const pcs = getComputedStyle(play);
  const circle = rgb(pcs.backgroundColor), tri = rgb(pcs.color);
  const m = pcs.boxShadow.match(/rgba?\\(([^)]+)\\)/); const parts = m[1].split(",").map((s) => parseFloat(s)); const ring = [parts[0], parts[1], parts[2]]; const ringA = parts.length > 3 ? parts[3] : 1;
  const ends = [surface, line];
  return {
    circleVsBg: Math.min(...ends.map((e) => ratio(circle, e))),
    ringVsBg: Math.min(...ends.map((e) => ratio(over(ring, ringA, e), e))),
    triVsCircle: ratio(tri, circle),
    labelVsLabelBg: tag ? ratio(rgb(getComputedStyle(tag).color), rgb(getComputedStyle(tag).backgroundColor)) : null,
    labelBgIsLpBg: tag ? JSON.stringify(rgb(getComputedStyle(tag).backgroundColor)) === JSON.stringify(bg) : null,
    labelFgIsLpFg: tag ? JSON.stringify(rgb(getComputedStyle(tag).color)) === JSON.stringify(fg) : null,
  };
}`;
type Measure = { circleVsBg: number; ringVsBg: number; triVsCircle: number; labelVsLabelBg: number | null; labelBgIsLpBg: boolean | null; labelFgIsLpFg: boolean | null };
const measured: Record<string, Measure> = {};

const ph = (page: Page) => page.locator("a.lp-ig-ph");

/** 幅ごとの丸と札の位置の測定値(証拠用)。key = 並べ方/スタイル/幅 */
const geometry: Record<string, { tile: number; circle: number; circleBottomWithRing: number; tagTop: number; gap: number }> = {};

/** 代わりのタイル 1 つの形・リンク・印。丸の大きさ・位置はタイルの幅で決まる(広いタイルは 44px で中央・狭いタイルは小さく上寄せ。札と重ならない) */
async function expectPlaceholder(tile: Locator, permalink: string, label: boolean, caption: string | null, geoKey?: string) {
  await expect(tile).toHaveAttribute("href", permalink);
  await expect(tile).toHaveAttribute("target", "_blank");
  expect(await tile.getAttribute("rel")).toMatch(/noopener/);
  expect(await tile.getAttribute("rel")).toMatch(/noreferrer/);
  await expect(tile).toHaveAttribute("aria-label", caption ? `Instagram の動画を開く: ${caption}` : "Instagram の動画を開く");
  expect(await tile.locator("img").count(), "画像は無い").toBe(0);
  await expect(tile.locator(".lp-ig-ph-tag")).toHaveCount(label ? 1 : 0);
  const b = (await tile.boundingBox())!;
  expect(Math.abs(b.width - b.height), "正方形").toBeLessThanOrEqual(1);
  expect(b.width, "押せる大きさ(44px 以上)").toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
  const p = (await tile.locator(".lp-ig-ph-play").boundingBox())!;
  const want = Math.min(44, 0.36 * b.width);
  expect(Math.abs(p.width - want), "丸の大きさ(広いタイルは 44px・狭いタイルは幅の 36%)").toBeLessThanOrEqual(1);
  expect(Math.abs(p.height - p.width)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(p.x + p.width / 2 - (b.x + b.width / 2)), "丸が中央(横)").toBeLessThanOrEqual(1);
  expect(p.y - b.y, "丸はタイルの中").toBeGreaterThanOrEqual(0);
  if (b.width >= 123) {
    expect(Math.round(p.width), "広いタイルは 44px").toBe(44);
    expect(Math.abs(p.y + p.height / 2 - (b.y + b.height / 2)), "広いタイルは丸が縦も中央(これまでどおり)").toBeLessThanOrEqual(1);
  }
  if (label) {
    const t = (await tile.locator(".lp-ig-ph-tag").boundingBox())!;
    expect(t.x - b.x, "札は左下(左 8px)").toBeCloseTo(8, 0);
    expect(b.y + b.height - (t.y + t.height), "札は左下(下 8px)").toBeCloseTo(8, 0);
    await expect(tile.locator(".lp-ig-ph-tag")).toHaveText("リール");
    // 丸(縁の 2px を含む)の下端と、札の上端のあき。重ならず、6px 以上あける
    const gap = t.y - (p.y + p.height + 2);
    expect(gap, "札が丸(縁を含む)に重ならない(6px 以上あく)").toBeGreaterThanOrEqual(6);
    if (geoKey) geometry[geoKey] = { tile: +b.width.toFixed(1), circle: +p.width.toFixed(1), circleBottomWithRing: +(p.y - b.y + p.height + 2).toFixed(1), tagTop: +(t.y - b.y).toFixed(1), gap: +gap.toFixed(1) };
  }
}

for (const variant of ["grid", "scroll"] as const) {
  test(`${variant}: ふつうのタイルと混ざった並び — 5 スタイル × 幅 320・390・1100(リンク・形・対比・はみ出しなし)`, async ({ page }) => {
    await connectIg();
    // 並び(新しい順): 写真・動画・写真・動画・動画・写真・写真・動画・動画
    for (const [n, kind] of [["a", "photo"], ["b", "reel"], ["c", "photo"], ["d", "reel"], ["e", "reel"], ["f", "photo"], ["g", "photo"], ["h", "reel"], ["i", "reel"]] as [string, Kind][]) {
      if (!mediaIds.includes(mid(n))) await addMedia(n, kind, 0);
    }
    await setPosted(["a", "b", "c", "d", "e", "f", "g", "h", "i"]);
    const reels = ["b", "d", "e", "h", "i"];
    for (const style of LP_STYLE_IDS) {
      const path = await mk(`mixed-${variant}-${style}`, igDoc(variant, style));
      for (const width of [320, 390, 1100]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const tiles = ph(page);
        await expect(tiles).toHaveCount(5);
        // 並び順どおり(動画 5 つ)
        expect(await tiles.evaluateAll((els) => els.map((e) => e.getAttribute("href")))).toEqual(reels.map(reelUrl));
        for (const [i, n] of reels.entries()) await expectPlaceholder(tiles.nth(i), reelUrl(n), true, `投稿 ${n}`, i === 0 ? `${variant}/${style}/${width}` : undefined);
        // ふつうのタイルは今までどおり: 写真 4 枚、/site-assets/ig/[id]、読み上げ名
        const imgs = page.locator("section img[src^='/site-assets/ig/']");
        await expect(imgs).toHaveCount(4);
        await expect(page.locator(`a[aria-label='Instagram の投稿: 投稿 a'] img`)).toHaveAttribute("src", `/site-assets/ig/${mid("a")}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "横にはみ出さない").toBe(true);
        const m = (await tiles.first().evaluate(new Function("return " + MEASURE)() as never)) as Measure;
        measured[`${variant}/${style}`] = m;
        expect(m.ringVsBg, `${style}: 丸の縁と地の対比(3:1 以上)`).toBeGreaterThanOrEqual(3);
        expect(m.triVsCircle, `${style}: 三角と丸の対比(3:1 以上)`).toBeGreaterThanOrEqual(3);
        expect(m.labelBgIsLpBg && m.labelFgIsLpFg, `${style}: 札は --lp-bg の地・--lp-fg の文字`).toBe(true);
        expect(m.labelVsLabelBg!, `${style}: 札の文字の対比(4.5:1 以上)`).toBeGreaterThanOrEqual(4.5);
        await shot(page.locator("section").filter({ has: tiles.first() }), `mixed-${variant}-${style}-${width}.png`);
      }
    }
    if (SHOTS) {
      writeFileSync(join(SHOTS, `contrast-${variant}.json`), JSON.stringify(measured, null, 2));
      writeFileSync(join(SHOTS, `geometry-${variant}.json`), JSON.stringify(geometry, null, 2));
    }
  });

  test(`${variant}: 全部が代わりのタイルでも、そのまま並ぶ(幅 320・390・1100)`, async ({ page }) => {
    await connectIg();
    for (const [n, kind] of [["a", "photo"], ["b", "reel"], ["c", "photo"], ["d", "reel"], ["e", "reel"], ["f", "photo"], ["g", "photo"], ["h", "reel"], ["i", "reel"]] as [string, Kind][]) {
      if (!mediaIds.includes(mid(n))) await addMedia(n, kind, 0);
    }
    // 新しい 3 件を、動画 3 つにして、3 件だけ並べる
    await setPosted(["b", "d", "e", "a", "c", "f", "g", "h", "i"]);
    const path = await mk(`allph-${variant}`, igDoc(variant, "natural", 3));
    for (const width of [320, 390, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const tiles = ph(page);
      await expect(tiles).toHaveCount(3);
      await expect(page.locator("section img[src^='/site-assets/ig/']")).toHaveCount(0);
      for (const [i, n] of ["b", "d", "e"].entries()) await expectPlaceholder(tiles.nth(i), reelUrl(n), true, `投稿 ${n}`, `${variant}/all/${width}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(page.locator("section").filter({ has: tiles.first() }), `allph-${variant}-${width}.png`);
    }
  });
}

test("キーボード: 代わりのタイルにも、ふつうのタイルと同じ輪が出る・Tab で届く", async ({ page }) => {
  await connectIg();
  for (const [n, kind] of [["a", "photo"], ["b", "reel"]] as [string, Kind][]) if (!mediaIds.includes(mid(n))) await addMedia(n, kind, 0);
  await setPosted(["a", "b"]);
  const path = await mk("focus", igDoc("grid", "natural", 3));
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(path);
  const outlineOf = async (sel: string) => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, sel)) return page.evaluate(() => {
        const cs = getComputedStyle(document.activeElement!);
        return { style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor, offset: cs.outlineOffset };
      });
    }
    throw new Error(`Tab で ${sel} に届かない`);
  };
  const normal = await outlineOf("a[aria-label^='Instagram の投稿']");
  const holder = await outlineOf("a.lp-ig-ph");
  expect(normal.style).not.toBe("none");
  expect(holder).toEqual(normal);
  await shot(ph(page).first(), "focus-placeholder.png");
});

test("画像があとから取れたら、ふつうのタイルに変わる(それまでの /site-assets/ig/[id] は 404 で、キャッシュさせない)", async ({ page, request }) => {
  await connectIg();
  const n = "z";
  await addMedia(n, "reel", 100); // 他の投稿より新しい(先頭に並ぶ)
  const mine = (page: Page) => page.locator(`a.lp-ig-ph[href="${reelUrl(n)}"]`);
  const before = await mk("before", igDoc("grid", "natural", 3));
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(before);
  await expect(mine(page)).toHaveCount(1);
  await expect(page.locator(`section img[src="/site-assets/ig/${mid(n)}"]`)).toHaveCount(0);
  await shot(page.locator("section").filter({ has: mine(page) }), "later-before.png");
  const miss = await request.get(`/site-assets/ig/${mid(n)}`);
  expect(miss.status()).toBe(404);
  expect(miss.headers()["cache-control"]).toBe("no-store");
  // 取り込みで画像が取れた(取り込みの処理がするのと同じ、画像なしの行への書き込み)
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "update instagram_media set content_type = 'image/png', data = ? where id = ? and length(data) = 0", args: [PIXEL_PNG, mid(n)] });
    expect(r.rowsAffected).toBe(1);
  } finally {
    c.close();
  }
  const ok = await request.get(`/site-assets/ig/${mid(n)}`);
  expect(ok.status()).toBe(200);
  expect(ok.headers()["content-type"]).toBe("image/png");
  expect(ok.headers()["cache-control"]).toContain("immutable");
  const after = await mk("after", igDoc("grid", "natural", 3));
  await page.goto(after);
  await expect(mine(page)).toHaveCount(0);
  await expect(page.locator(`section img[src='/site-assets/ig/${mid(n)}']`)).toHaveCount(1);
  await shot(page.locator("section").filter({ has: page.locator("img[src^='/site-assets/ig/']").first() }), "later-after.png");
});

// ---- 口コミ ----
const rvDoc = () =>
  normalizeLpDoc({
    meta: { title: "", description: "" },
    sections: [
      { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
      { id: "rv1", type: "reviews", variant: "cards", props: { eyebrow: "", heading: "お客様の口コミ", lead: "", count: 6, sort: "recent", showSummary: true, showNames: true, linkLabel: "Google ですべての口コミを見る" } },
    ],
  });
async function connectGoogle(lastSyncDaysAgo: number) {
  const c = await openDb();
  try {
    const now = iso(Date.now());
    await c.execute({
      sql: "insert into social_connections (provider, account_id, account_name, location_name, location_title, access_token, meta, last_sync_at, connected_at, updated_at) values ('google', ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      args: ["accounts/1", "sample", "locations/2", "架空のお店", "fake-token-not-real", JSON.stringify({ averageRating: 4.6, totalReviewCount: 12, mapsUri: "https://maps.example/sample" }), iso(Date.now() - lastSyncDaysAgo * DAY), now, now],
    });
    madeGoogle = true;
  } finally {
    c.close();
  }
}
async function setGoogleSync(daysAgo: number) {
  const c = await openDb();
  try {
    await c.execute({ sql: "update social_connections set last_sync_at = ? where provider = 'google'", args: [iso(Date.now() - daysAgo * DAY)] });
  } finally {
    c.close();
  }
}
async function addReview(n: string, fetchedDaysAgo: number, text: string) {
  const c = await openDb();
  try {
    const id = `p10b${RUN}rv${n}`;
    if ((await c.execute({ sql: "select 1 from google_reviews where id = ?", args: [id] })).rows.length) throw new Error(`口コミ ${id} が、すでにある`);
    // 作られた日は、保存した日とは別に、わざと新しい日にする(消す・隠すのは「保存した日」で決める)
    await c.execute({
      sql: "insert into google_reviews (id, name, stars, comment, reviewer_name, create_time, update_time, fetched_at) values (?, ?, 5, ?, ?, ?, ?, ?)",
      args: [id, `accounts/1/locations/2/reviews/${id}`, text, "架空の人", iso(Date.now() - DAY), iso(Date.now() - DAY), iso(Date.now() - fetchedDaysAgo * DAY)],
    });
    reviewIds.push(id);
  } finally {
    c.close();
  }
}

test("口コミ: 保存から 30 日より前の口コミは出ない・29 日前は出る(平均・件数は、最後の取り込みが 30 日より前なら出さない)", async ({ page }) => {
  await connectGoogle(1);
  await addReview("29", 29, "29 日前に保存した口コミです");
  await addReview("31", 31, "31 日前に保存した口コミです");
  await page.setViewportSize({ width: 1100, height: 900 });
  const a = await mk("rv-fresh", rvDoc());
  await page.goto(a);
  await expect(page.getByText("29 日前に保存した口コミです")).toHaveCount(1);
  await expect(page.getByText("31 日前に保存した口コミです")).toHaveCount(0);
  await expect(page.getByText("4.6")).toHaveCount(1);
  await expect(page.getByText("Google の口コミ 12 件")).toHaveCount(1);
  await shot(page.locator("section").filter({ hasText: "お客様の口コミ" }), "reviews-fresh.png");

  // 最後の取り込みが 31 日前: 古い口コミは使わず、平均・件数も渡さない → セクションごと出ない(口コミが無いときと同じ)
  await setGoogleSync(31);
  const c = await openDb();
  try {
    await c.execute({ sql: "delete from google_reviews where id = ?", args: [`p10b${RUN}rv29`] });
  } finally {
    c.close();
  }
  const b = await mk("rv-stale", rvDoc());
  await page.goto(b);
  await expect(page.getByText("お客様の口コミ")).toHaveCount(0);
  await expect(page.getByText("31 日前に保存した口コミです")).toHaveCount(0);
  await expect(page.getByText("Google の口コミ 12 件")).toHaveCount(0);
});
