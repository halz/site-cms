// P10b: Instagram の「画像なしの動画」の保存・更新・配信と、Google の口コミの保存期間(30 日)。
// 使い捨ての DB(OS の一時フォルダー。終わったら消す)に、本物のマイグレーションを流して確かめる。外へは通信しない(fetch は偽の応答だけ。知らない URL は失敗にする)。
// 「いま」は引数で渡す(時間を待たない)。データは全部架空
import { rmSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

const hoisted = vi.hoisted(() => ({
  dir: "",
  lpEnabled: true,
  // 管理画面の操作(返信・AI の下書き)から外へ出るもの。本物は呼ばず、呼ばれた数だけ数える
  reply: vi.fn(async () => {}),
  ai: vi.fn(async () => ({ reply: "ありがとうございました" })),
  audit: vi.fn(async () => {}),
  aiCount: vi.fn(async () => 0),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lp/public", () => ({ getLpSettings: async () => ({ enabled: hoisted.lpEnabled }), lpAiPersona: async () => "" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`); } }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("@/lib/social/access", () => ({ requireSocialManage: async () => {}, socialAccess: async () => ({ view: true, manage: true }) }));
vi.mock("@/lib/data/audit", () => ({ audit: hoisted.audit }));
vi.mock("@/lib/data/ai-usage", () => ({ countLpAiThisMonth: hoisted.aiCount }));
vi.mock("@/lib/ai/client", () => ({ AiError: class AiError extends Error {}, generateJson: hoisted.ai }));
vi.mock("@/lib/ai/settings", () => ({
  getAiSettings: async () => ({ lpAi: { enabled: true, monthlyLimit: null }, features: { lp: { provider: "fake", model: "fake" } } }),
  isAiFeatureReady: async () => true,
}));
vi.mock("@/lib/settings", () => ({ getSettings: async () => ({ shopName: "架空のお店" }) }));
vi.mock("@/lib/social/google", async (orig) => ({
  ...(await orig<typeof import("@/lib/social/google")>()),
  replyToReview: hoisted.reply, // Google へは送らない(呼ばれた数だけ数える)
  fetchGoogleMetrics: async () => [], // 実績の API も呼ばない
}));
vi.mock("@/db/client", async () => {
  const { mkdtempSync: mk } = await import("node:fs");
  const { tmpdir: tmp } = await import("node:os");
  const { join: j } = await import("node:path");
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const schema = await import("@/db/schema");
  hoisted.dir = mk(j(tmp(), "site-cms-retention-"));
  const db = drizzle(createClient({ url: `file:${j(hoisted.dir, "t.db")}` }), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db };
});
vi.mock("@/lp/host/server", async () => ({ lpHost: { data: (await import("@/lp/host/data")).data } }));

import { db } from "@/db/client";
import { reviewCutoff, REVIEW_KEEP_DAYS } from "@/lib/domain/social";
import { GET as igImageRoute } from "@/app/site-assets/ig/[id]/route";
import { runDailySocial } from "../daily";
import MarketingPage from "@/app/admin/(app)/marketing/page";
import { deleteReply, draftReply, replyReview } from "@/app/admin/(app)/marketing/reviews/actions";
import { renderToStaticMarkup } from "react-dom/server";
import { syncGoogleReviews } from "../google";
import { syncInstagram } from "../instagram";
import { loadSocialLpData } from "../lp-data";
import {
  getInstagramImage,
  getReview,
  insertImagelessInstagramMedia,
  insertInstagramMedia,
  knownMedia,
  latestReviewsWithText,
  listInstagramPosts,
  listReviews,
  markReviewsSeen,
  pruneReviews,
  reviewSummary,
  saveConnection,
  setInstagramImage,
  updateConnection,
  upsertReviews,
} from "../store";

// ---- 偽の外の世界(Instagram・Google・画像の置き場)。知らない URL は stray に記録して失敗にする ----

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const NOT_AN_IMAGE = new Uint8Array([1, 2, 3, 4, 5]);
type Handler = (url: URL) => Response | null;
let handlers: Handler[] = [];
let stray: string[] = [];
let seen: string[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeAll(() => {
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    seen.push(`${u.host}${u.pathname}`);
    for (const h of handlers) {
      const r = h(u);
      if (r) return r;
    }
    stray.push(`${u.host}${u.pathname}`);
    throw new Error(`stray request: ${u.host}${u.pathname}`);
  });
});
afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(hoisted.dir, { recursive: true, force: true });
});

const NOW = new Date("2026-12-12T03:00:00.000Z");
const DAY = 86_400_000;
const ago = (days: number, base = NOW) => new Date(base.getTime() - days * DAY);

async function wipe() {
  // 使い捨ての DB の中身だけを空にする(本番の処理ではない)
  await db.run(sql`drop trigger if exists block_review_delete`);
  for (const t of ["instagram_media", "google_reviews", "social_connections", "settings", "audit_logs"]) await db.run(sql.raw(`delete from ${t}`));
}
beforeEach(async () => {
  handlers = [];
  stray = [];
  seen = [];
  hoisted.lpEnabled = true;
  hoisted.reply.mockClear();
  hoisted.ai.mockClear();
  hoisted.audit.mockClear();
  hoisted.aiCount.mockClear();
  await wipe();
});
afterEach(() => {
  expect(stray, "つかまえていない外への要求が出ました").toEqual([]);
});

async function connectIg(accountId = "1784") {
  await saveConnection({ provider: "instagram", accountId, accountName: "fake_shop", locationName: null, locationTitle: null, accessToken: "fake-token", refreshToken: null, tokenExpiresAt: null, meta: {} });
}
async function connectGoogle(over: { lastSyncAt?: string | null; meta?: Record<string, unknown> } = {}) {
  await saveConnection({
    provider: "google",
    accountId: "accounts/1",
    accountName: "fake",
    locationName: "locations/2",
    locationTitle: "架空のお店",
    accessToken: "fake-token",
    refreshToken: null,
    tokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
    meta: over.meta ?? { averageRating: 4.6, totalReviewCount: 12, mapsUri: "https://maps.example/x" },
  });
  if (over.lastSyncAt !== undefined) await updateConnection("google", { lastSyncAt: over.lastSyncAt });
}

type Media = { id: string; media_type?: string; media_url?: string; thumbnail_url?: string; caption?: string; permalink?: string; timestamp?: string; children?: unknown };
const igMedia = (data: Media[], opts: { cdn?: Record<string, "ok" | "404" | "text"> } = {}) =>
  handlers.push((u) => {
    if (u.host === "graph.facebook.com" && /\/1784$/.test(u.pathname)) return json({ id: "1784", username: "fake_shop", followers_count: 10, media_count: data.length });
    if (u.host === "graph.facebook.com" && u.pathname.endsWith("/1784/media")) return json({ data });
    if (u.host === "cdn.fake.invalid") {
      const mode = opts.cdn?.[u.pathname.slice(1)] ?? "ok";
      return mode === "ok" ? new Response(PNG) : mode === "text" ? new Response(NOT_AN_IMAGE) : new Response("gone", { status: 404 });
    }
    return null;
  });
const m = (id: string, over: Partial<Media> = {}): Media => ({ id, media_type: "IMAGE", permalink: `https://www.instagram.com/p/${id}/`, timestamp: "2026-12-10T00:00:00Z", caption: `投稿 ${id}`, ...over });

const rawRow = async (id: string) => (await db.all<{ t: string; l: number; c: string }>(sql`select typeof(data) as t, length(data) as l, content_type as c from instagram_media where id = ${id}`))[0];
const ids = async () => (await db.all<{ id: string }>(sql`select id from instagram_media order by id`)).map((r) => r.id);

describe("A. 画像なしの行の保存(表の形は変えない)", () => {
  it("data を長さ 0・content_type を空の文字で保存できる(NOT NULL のまま)", async () => {
    await insertImagelessInstagramMedia({ id: "v1", mediaType: "VIDEO", caption: null, permalink: "https://www.instagram.com/reel/v1/", postedAt: "2026-12-10T00:00:00.000Z" });
    expect(await rawRow("v1")).toEqual({ t: "blob", l: 0, c: "" });
  });
  it("「画像なし」の判定は 1 か所(長さ 0)。一覧は本体を読まずに hasImage を返し、knownMedia も同じ判定", async () => {
    await insertInstagramMedia({ id: "i1", mediaType: "IMAGE", caption: "a", permalink: "https://www.instagram.com/p/i1/", postedAt: "2026-12-09T00:00:00.000Z", contentType: "image/png", data: PNG });
    await insertImagelessInstagramMedia({ id: "v1", mediaType: "VIDEO", caption: null, permalink: "https://www.instagram.com/reel/v1/", postedAt: "2026-12-10T00:00:00.000Z" });
    const list = await listInstagramPosts(10);
    expect(list.map((p) => [p.id, p.hasImage])).toEqual([["v1", false], ["i1", true]]);
    expect(Object.keys(list[0]).sort()).toEqual(["caption", "hasImage", "id", "mediaType", "permalink", "postedAt"]); // 本体(data)は入っていない
    expect([...(await knownMedia())]).toEqual(expect.arrayContaining([["i1", true], ["v1", false]]));
  });
  it("getInstagramImage: 画像なしの行は null、画像のある行は本体を返す", async () => {
    await insertInstagramMedia({ id: "i1", mediaType: "IMAGE", caption: null, permalink: "https://www.instagram.com/p/i1/", postedAt: "2026-12-09T00:00:00.000Z", contentType: "image/png", data: PNG });
    await insertImagelessInstagramMedia({ id: "v1", mediaType: "VIDEO", caption: null, permalink: "https://www.instagram.com/reel/v1/", postedAt: "2026-12-10T00:00:00.000Z" });
    expect(await getInstagramImage("v1")).toBeNull();
    expect(await getInstagramImage("nope")).toBeNull();
    const img = await getInstagramImage("i1");
    expect(img?.contentType).toBe("image/png");
    expect([...(img?.data ?? [])]).toEqual([...PNG]);
  });
  it("setInstagramImage は画像なしの行にだけ入れる(画像のある行は書き換えない)", async () => {
    await insertInstagramMedia({ id: "i1", mediaType: "IMAGE", caption: null, permalink: "https://www.instagram.com/p/i1/", postedAt: "2026-12-09T00:00:00.000Z", contentType: "image/png", data: PNG });
    await setInstagramImage("i1", "image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 1]));
    expect(await rawRow("i1")).toEqual({ t: "blob", l: PNG.length, c: "image/png" });
  });
});

describe("A. /site-assets/ig/[id]", () => {
  const get = (id: string) => igImageRoute(new Request(`http://localhost/site-assets/ig/${id}`), { params: Promise.resolve({ id }) } as never);
  it("画像なしの行は 404(no-store)。長いキャッシュつきの空の応答を返さない", async () => {
    await insertImagelessInstagramMedia({ id: "77", mediaType: "VIDEO", caption: null, permalink: "https://www.instagram.com/reel/77/", postedAt: "2026-12-10T00:00:00.000Z" });
    const res = await get("77");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect((await res.arrayBuffer()).byteLength).toBeLessThan(20);
  });
  it("画像のある行は、これまでどおり 1 年のキャッシュつきで返す。後から画像が入った行も返す", async () => {
    await insertInstagramMedia({ id: "78", mediaType: "IMAGE", caption: null, permalink: "https://www.instagram.com/p/78/", postedAt: "2026-12-09T00:00:00.000Z", contentType: "image/png", data: PNG });
    const ok = await get("78");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect([...new Uint8Array(await ok.arrayBuffer())]).toEqual([...PNG]);
    await insertImagelessInstagramMedia({ id: "79", mediaType: "VIDEO", caption: null, permalink: "https://www.instagram.com/reel/79/", postedAt: "2026-12-10T00:00:00.000Z" });
    expect((await get("79")).status).toBe(404);
    await setInstagramImage("79", "image/png", PNG);
    expect((await get("79")).status).toBe(200);
  });
});

describe("A. 取り込み(syncInstagram)", () => {
  it("画像の URL が 1 つも返らない動画は、画像なしの行で保存する。画像の URL が返ったのに取れなかった投稿・動画以外は飛ばす", async () => {
    await connectIg();
    igMedia(
      [
        m("1", { media_url: "https://cdn.fake.invalid/a.png" }), // ふつうの写真
        m("2", { media_type: "VIDEO", thumbnail_url: "https://cdn.fake.invalid/t.png" }), // サムネイルがある動画
        m("3", { media_type: "VIDEO" }), // 音源つきの動画: URL なし → 画像なしで保存
        m("4", { media_type: "VIDEO", thumbnail_url: "https://cdn.fake.invalid/gone.png" }), // URL は返ったが取れない → 飛ばす
        m("5", { media_type: "IMAGE" }), // 動画でなく、URL なし → 飛ばす
        m("6", { media_type: "VIDEO", thumbnail_url: "https://cdn.fake.invalid/text.png" }), // 取れたが画像でない → 飛ばす
        m("7", { media_type: "CAROUSEL_ALBUM", children: { data: [{ media_type: "VIDEO" }] } }), // 1 枚目が URL の無い動画のアルバム → 飛ばす(この PR の対象外)
      ],
      { cdn: { "gone.png": "404", "text.png": "text" } },
    );
    const r = await syncInstagram({ force: true });
    expect(r).toEqual({ ok: true, added: 3 });
    expect(await ids()).toEqual(["1", "2", "3"]);
    expect(await rawRow("3")).toEqual({ t: "blob", l: 0, c: "" });
    expect((await rawRow("1")).c).toBe("image/png");
    const list = await listInstagramPosts(10);
    expect(Object.fromEntries(list.map((p) => [p.id, p.hasImage]))).toEqual({ "1": true, "2": true, "3": false });
  });

  it("画像なしで保存した投稿は、取り込みのたびに見直す: URL が返れば画像を取って更新し(ふつうのタイルに変わる)、返らない・取れないあいだは画像なしのまま。キャプションは更新する", async () => {
    await connectIg();
    igMedia([m("3", { media_type: "VIDEO", caption: "最初" })]);
    expect(await syncInstagram({ force: true })).toEqual({ ok: true, added: 1 });
    expect((await rawRow("3")).l).toBe(0);

    // まだ URL なし(キャプションだけ変わる)
    handlers = [];
    igMedia([m("3", { media_type: "VIDEO", caption: "直した" })]);
    expect(await syncInstagram({ force: true })).toEqual({ ok: true, added: 0 });
    expect((await rawRow("3")).l).toBe(0);
    expect((await listInstagramPosts(5))[0].caption).toBe("直した");

    // URL は返ったが取れない → 画像なしのまま
    handlers = [];
    igMedia([m("3", { media_type: "VIDEO", thumbnail_url: "https://cdn.fake.invalid/gone.png" })], { cdn: { "gone.png": "404" } });
    expect(await syncInstagram({ force: true })).toEqual({ ok: true, added: 0 });
    expect((await rawRow("3")).l).toBe(0);

    // URL が返り、取れた → 行を更新
    handlers = [];
    igMedia([m("3", { media_type: "VIDEO", thumbnail_url: "https://cdn.fake.invalid/ok.png" })]);
    expect(await syncInstagram({ force: true })).toEqual({ ok: true, added: 0 });
    expect(await rawRow("3")).toEqual({ t: "blob", l: PNG.length, c: "image/png" });
    expect((await listInstagramPosts(5))[0].hasImage).toBe(true);
    expect(await ids()).toEqual(["3"]); // 行は 1 つのまま
  });

  it("画像のある投稿は、あとで URL が変わっても取り直さない(これまでどおり)", async () => {
    await connectIg();
    igMedia([m("1", { media_url: "https://cdn.fake.invalid/a.png" })]);
    await syncInstagram({ force: true });
    seen = [];
    await syncInstagram({ force: true });
    expect(seen.filter((s) => s.startsWith("cdn.fake.invalid"))).toEqual([]);
  });
});

describe("A. LP へ渡す形(lp-data)", () => {
  it("画像なしは src: null と video: true。画像のある投稿の形は変わらない(キーが増えない)", async () => {
    await connectIg();
    await insertInstagramMedia({ id: "1", mediaType: "IMAGE", caption: "写真\n2 行目", permalink: "https://www.instagram.com/p/1/", postedAt: "2026-12-09T00:00:00.000Z", contentType: "image/png", data: PNG });
    await insertImagelessInstagramMedia({ id: "3", mediaType: "VIDEO", caption: null, permalink: "https://www.instagram.com/reel/3/", postedAt: "2026-12-10T00:00:00.000Z" });
    const d = await loadSocialLpData({ name: "架空", address: "" }, NOW);
    expect(d.instagram?.posts).toEqual([
      { id: "3", src: null, permalink: "https://www.instagram.com/reel/3/", alt: "", video: true },
      { id: "1", src: "/site-assets/ig/1", permalink: "https://www.instagram.com/p/1/", alt: "写真" },
    ]);
  });
});

// ---- B. 口コミの保存期間 ----

const review = (id: string, over: Partial<Parameters<typeof upsertReviews>[0][number]> = {}) => ({
  id,
  name: `accounts/1/locations/2/reviews/${id}`,
  stars: 5,
  comment: `口コミ ${id}`,
  reviewerName: "架空の人",
  createTime: "2026-12-01T00:00:00.000Z",
  updateTime: "2026-12-01T00:00:00.000Z",
  replyComment: null,
  replyUpdateTime: null,
  ...over,
});
const reviewIds = async () => (await db.all<{ id: string }>(sql`select id from google_reviews order by id`)).map((r) => r.id);

/** 31 日前・30 日ちょうど・29 日前に取り込んだ口コミ(取り込んだ日 = fetched_at) */
async function threeAges() {
  await upsertReviews([review("old31", { stars: 1, replyComment: "返信あり", createTime: "2026-12-11T00:00:00.000Z" })], ago(31)); // 作られた日は新しいが、取り込んだのは 31 日前
  await upsertReviews([review("edge30", { stars: 3, createTime: "2020-01-01T00:00:00.000Z" })], ago(30)); // 作られた日は古いが、取り込んだのはちょうど 30 日前
  await upsertReviews([review("new29", { stars: 5 })], ago(29));
}

describe("B. 保存期間の定数と境目", () => {
  it("30 日。境目は now の 30 日前ちょうど", () => {
    expect(REVIEW_KEEP_DAYS).toBe(30);
    expect(reviewCutoff(NOW)).toBe("2026-11-12T03:00:00.000Z");
  });
});

describe("B. 消す(pruneReviews)", () => {
  it("fetched_at が 30 日より前の行だけを消す。30 日ちょうどと 29 日前は残す。作られた日・返信の有無では決めない", async () => {
    await threeAges();
    expect(await pruneReviews(NOW)).toBe(1);
    expect(await reviewIds()).toEqual(["edge30", "new29"]);
    expect(await pruneReviews(NOW)).toBe(0); // 2 回目は何も起きない
    expect(await reviewIds()).toEqual(["edge30", "new29"]);
  });
  it("1 ミリ秒でも 30 日より前なら消える", async () => {
    await upsertReviews([review("a")], new Date(NOW.getTime() - 30 * DAY - 1));
    await upsertReviews([review("b")], new Date(NOW.getTime() - 30 * DAY + 1));
    expect(await pruneReviews(NOW)).toBe(1);
    expect(await reviewIds()).toEqual(["b"]);
  });
  it("行が無くても失敗しない。古い行が無ければ何も消さない", async () => {
    expect(await pruneReviews(NOW)).toBe(0);
    await upsertReviews([review("x"), review("y")], NOW);
    expect(await pruneReviews(NOW)).toBe(0);
    expect(await reviewIds()).toEqual(["x", "y"]);
  });
  it("時間は引数で進める: 同じ行が、31 日あとには消える", async () => {
    await upsertReviews([review("x")], NOW);
    expect(await pruneReviews(ago(-29, NOW))).toBe(0);
    expect(await pruneReviews(ago(-30, NOW))).toBe(0);
    expect(await pruneReviews(new Date(NOW.getTime() + 30 * DAY + 1))).toBe(1);
  });
  it("Google がもう一度返した行は fetched_at が新しくなり、消えない", async () => {
    await upsertReviews([review("x")], ago(40));
    await upsertReviews([review("x")], NOW);
    expect(await pruneReviews(NOW)).toBe(0);
    expect(await reviewIds()).toEqual(["x"]);
  });
});

describe("B. 読む側の守り(まだ消えていない古い行も使わない)", () => {
  it("公開ページ用・管理画面の一覧・集計は、30 日以内の行だけ", async () => {
    await threeAges();
    expect((await latestReviewsWithText(20, NOW)).map((r) => r.id).sort()).toEqual(["edge30", "new29"]);
    expect((await listReviews("all", 200, NOW)).map((r) => r.id).sort()).toEqual(["edge30", "new29"]);
    expect((await listReviews("unreplied", 200, NOW)).map((r) => r.id).sort()).toEqual(["edge30", "new29"]); // old31 は返信ありでも出ない
    const s = await reviewSummary(NOW);
    expect(s.total).toBe(2);
    expect(s.average).toBe(4); // (3 + 5) / 2。31 日前の星 1 は入らない
    expect(s.unreplied).toBe(2);
    expect(s.unseen).toBe(2);
    expect(await reviewIds()).toContain("old31"); // 読む側の守りだけで、行はまだ残っている
  });
  it("全部が古いなら、一覧は空・集計は 0 件・平均なし", async () => {
    await upsertReviews([review("a")], ago(45));
    expect(await listReviews("all", 200, NOW)).toEqual([]);
    expect(await latestReviewsWithText(20, NOW)).toEqual([]);
    expect(await reviewSummary(NOW)).toEqual({ total: 0, average: null, unreplied: 0, unseen: 0 });
  });
});

describe("B. 取り込みの直後・毎朝の定期処理で消える", () => {
  const googleReviews = (reviews: unknown[]) =>
    handlers.push((u) => (u.host === "mybusiness.googleapis.com" && u.pathname.endsWith("/reviews") ? json({ reviews, averageRating: 4.5, totalReviewCount: 9 }) : null));
  const apiReview = (id: string) => ({ name: `accounts/1/locations/2/reviews/${id}`, reviewId: id, reviewer: { displayName: "架空" }, starRating: "FIVE", comment: `口コミ ${id}`, createTime: "2026-12-01T00:00:00Z", updateTime: "2026-12-01T00:00:00Z" });

  it("取り込みが成功した直後に、返ってきた行は残り、30 日より前の行は消える", async () => {
    await connectGoogle();
    await threeAges();
    googleReviews([apiReview("fresh")]);
    expect(await syncGoogleReviews({ force: true, now: NOW })).toEqual({ ok: true, count: 1 });
    expect(await reviewIds()).toEqual(["edge30", "fresh", "new29"]);
  });
  it("取り込みが失敗したときは消さない(取り込みの直後の処理は走らない)が、毎朝の定期処理が消す", async () => {
    await connectGoogle();
    await threeAges();
    handlers.push((u) => (u.host === "mybusiness.googleapis.com" ? json({ error: { message: "x" } }, 500) : null));
    const r = await syncGoogleReviews({ force: true, now: NOW });
    expect(r.ok).toBe(false);
    expect(await reviewIds()).toEqual(["edge30", "new29", "old31"]);
    expect((await runDailySocial(NOW)).reviewsPruned).toBe(1);
    expect(await reviewIds()).toEqual(["edge30", "new29"]);
  });
  it("定期処理: LP 作成がオフでも・Google 連携が無くても消す(それ以外は何もしない)", async () => {
    hoisted.lpEnabled = false;
    await threeAges();
    expect(await runDailySocial(NOW)).toEqual({ reviewsPruned: 1, skipped: "lp_off" });
    expect(await reviewIds()).toEqual(["edge30", "new29"]);
    expect(seen).toEqual([]); // 外へは通信していない
  });
  it("定期処理: お店を選んでいない Google 連携でも消す", async () => {
    await connectGoogle();
    await db.run(sql`update social_connections set location_name = null where provider = 'google'`);
    await threeAges();
    expect((await runDailySocial(NOW)).reviewsPruned).toBe(1);
    expect(seen).toEqual([]);
  });
  it("定期処理: 行が無ければ何も起きない", async () => {
    expect(await runDailySocial(NOW)).toMatchObject({ reviewsPruned: 0 });
  });
  it("消す処理が失敗しても、定期処理は止まらない(Instagram の取り込みは続く)", async () => {
    await connectIg();
    await threeAges();
    await db.run(sql`create trigger block_review_delete before delete on google_reviews begin select raise(abort, 'blocked'); end`);
    igMedia([m("1", { media_url: "https://cdn.fake.invalid/a.png" })]);
    const out = await runDailySocial(NOW);
    expect(out.reviewsPruned).toBe("failed");
    expect(out.instagram).toEqual({ ok: true, added: 1 });
    expect(await reviewIds()).toEqual(["edge30", "new29", "old31"]);
  });
  it("消す処理が失敗しても、口コミの取り込みは成功のまま", async () => {
    await connectGoogle();
    await upsertReviews([review("old31")], ago(31));
    await db.run(sql`create trigger block_review_delete before delete on google_reviews begin select raise(abort, 'blocked'); end`);
    googleReviews([apiReview("fresh")]);
    expect(await syncGoogleReviews({ force: true, now: NOW })).toEqual({ ok: true, count: 1 });
    expect(await reviewIds()).toEqual(["fresh", "old31"]);
    expect((await latestReviewsWithText(20, NOW)).map((r) => r.id)).toEqual(["fresh"]); // 読む側が古い行を使わない
    expect(await getReview("old31", NOW)).toBeNull(); // 行は残っていても、1 件を読むときも使わない
  });
});

describe("B. 平均・件数(連携の meta)は、最後に取り込めた日時が 30 日より前なら渡さない", () => {
  const shop = { name: "架空", address: "" };
  it("29 日前・30 日ちょうど: 渡す", async () => {
    for (const d of [29, 30]) {
      await wipe();
      await connectGoogle({ lastSyncAt: ago(d).toISOString() });
      await upsertReviews([review("a")], ago(d));
      const g = (await loadSocialLpData(shop, NOW)).googleReviews;
      expect(g?.average).toBe(4.6);
      expect(g?.total).toBe(12);
      expect(g?.items.map((i) => i.id)).toEqual(["a"]);
    }
  });
  it("31 日前: 平均も件数も渡さない(口コミの行も出ない。連携しているという形は変えない)", async () => {
    await connectGoogle({ lastSyncAt: ago(31).toISOString() });
    await upsertReviews([review("a")], ago(31));
    const g = (await loadSocialLpData(shop, NOW)).googleReviews;
    expect(g).toEqual({ average: null, total: null, url: "https://maps.example/x", items: [] });
  });
  it("取り込みが 1 度も無い(null)ときは、これまでどおり", async () => {
    await connectGoogle({ meta: {} });
    const g = (await loadSocialLpData(shop, NOW)).googleReviews;
    expect(g).toMatchObject({ average: null, total: 0, items: [] });
  });
  it("取り込みの日時が空でも meta に値が入っていた(1 ページ目だけ読んで失敗した)ときは、meta は使わず、30 日以内の行の集計にする", async () => {
    await connectGoogle(); // meta に平均 4.6・件数 12 があり、last_sync_at は空
    const g = (await loadSocialLpData(shop, NOW)).googleReviews;
    expect(g).toMatchObject({ average: null, total: 0, items: [] });
    await upsertReviews([review("a", { stars: 2 }), review("b", { stars: 4 })], NOW);
    expect((await loadSocialLpData(shop, NOW)).googleReviews).toMatchObject({ average: 3, total: 2 });
  });
});

// ---- 修正 1 / M1: 1 件を読む・返信・返信の削除・AI の下書き・新着の印 ----

const NOT_FOUND = "口コミが見つかりません。画面を開き直してください";
const form = (id: string, comment = "ありがとうございます") => {
  const fd = new FormData();
  fd.set("id", id);
  fd.set("comment", comment);
  return fd;
};
/** 画面の操作は「いまの時刻」で動くので、保存した日はいまからの日数で置く(31 日・30 日ちょうど・29 日) */
const real = (days: number) => new Date(Date.now() - days * DAY);

describe("M1. 1 件を読む・返信・返信の削除・AI の下書き・新着の印も、保存から 30 日以内の行だけ", () => {
  it("getReview: 30 日以内は読める・ちょうど 30 日は読める・31 日前は読めない(一覧・集計と同じ境目)", async () => {
    await threeAges();
    expect((await getReview("new29", NOW))?.id).toBe("new29");
    expect((await getReview("edge30", NOW))?.id).toBe("edge30");
    expect(await getReview("old31", NOW)).toBeNull();
    expect(await getReview("ない", NOW)).toBeNull();
    expect(await getReview("edge30", new Date(NOW.getTime() + 1))).toBeNull(); // 1 ミリ秒すぎると読めない
    expect(await reviewIds()).toContain("old31"); // 行そのものは消えていなくても
  });
  it("replyReview: 古い行は、Google へ送らず・書き込まず・記録せず、「見つかりません」", async () => {
    await upsertReviews([review("old", { replyComment: null })], real(31));
    expect(await replyReview(null, form("old"))).toEqual({ error: NOT_FOUND });
    expect(hoisted.reply).not.toHaveBeenCalled();
    expect(hoisted.audit).not.toHaveBeenCalled();
    expect((await db.all<{ r: string | null }>(sql`select reply_comment as r from google_reviews where id = 'old'`))[0].r).toBeNull();
  });
  it("replyReview: 29 日前・30 日ちょうどに近い行は返信できる", async () => {
    await upsertReviews([review("n29")], real(29));
    await upsertReviews([review("n30")], new Date(Date.now() - 30 * DAY + 60_000)); // 30 日ちょうどから 1 分あと(テストの実行中に境目を越えない)
    expect(await replyReview(null, form("n29"))).toEqual({ ok: "返信しました" });
    expect(await replyReview(null, form("n30"))).toEqual({ ok: "返信しました" });
    expect(hoisted.reply).toHaveBeenCalledTimes(2);
  });
  it("deleteReply: 古い行は「見つかりません」(「返信はありません」ではない)。外へは送らない。新しい行は消せる", async () => {
    await upsertReviews([review("old", { replyComment: "返信あり" })], real(31));
    await upsertReviews([review("new", { replyComment: "返信あり" })], real(1));
    await upsertReviews([review("noreply")], real(1));
    expect(await deleteReply("old")).toEqual({ error: NOT_FOUND });
    expect(hoisted.reply).not.toHaveBeenCalled();
    expect(hoisted.audit).not.toHaveBeenCalled();
    expect(await deleteReply("noreply")).toEqual({ error: "返信はありません" });
    expect(await deleteReply("new")).toEqual({ ok: "返信を削除しました" });
    expect(hoisted.reply).toHaveBeenCalledTimes(1);
  });
  it("draftReply: 古い行は、AI を呼ばず・回数も記録せず、「見つかりません」。新しい行は下書きを作る", async () => {
    await upsertReviews([review("old")], real(31));
    await upsertReviews([review("new")], real(1));
    expect(await draftReply("old", "")).toEqual({ error: "口コミが見つかりません" });
    expect(hoisted.ai).not.toHaveBeenCalled();
    expect(hoisted.audit).not.toHaveBeenCalled();
    expect(await draftReply("new", "")).toEqual({ text: "ありがとうございました" });
    expect(hoisted.ai).toHaveBeenCalledTimes(1);
  });
  it("markReviewsSeen: 30 日以内の行だけを「見た」にする。古い行・すでに見た行の日時は変えない", async () => {
    await threeAges();
    await db.run(sql`update google_reviews set seen_at = '2026-01-01T00:00:00.000Z' where id = 'new29'`);
    await markReviewsSeen(NOW);
    const seenAt = async (id: string) => (await db.all<{ s: string | null }>(sql`select seen_at as s from google_reviews where id = ${id}`))[0].s;
    expect(await seenAt("old31")).toBeNull();
    expect(await seenAt("edge30")).not.toBeNull();
    expect(await seenAt("new29")).toBe("2026-01-01T00:00:00.000Z");
  });
});

// ---- 修正 1 / M2: 管理画面「口コミ・集客」の「口コミ N 件」 ----

async function marketingText(): Promise<string> {
  const el = await MarketingPage();
  return renderToStaticMarkup(el as never).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}
const countShown = (html: string) => html.match(/口コミ\s+(\d+)\s*件/)?.[1] ?? null;

describe("M2. 管理画面の「口コミ N 件」は、最後に取り込めた日時が 30 日以内のときだけ Google 全体の件数", () => {
  it("取り込みが新しい: Google 全体の件数(12)を出す", async () => {
    await connectGoogle({ lastSyncAt: real(1).toISOString() });
    await upsertReviews([review("a")], real(1));
    expect(countShown(await marketingText())).toBe("12");
  });
  it("31 日前で、行もすべて古い: 0 件(Google 全体の 12 は出さない)", async () => {
    await connectGoogle({ lastSyncAt: real(31).toISOString() });
    await upsertReviews([review("a"), review("b")], real(31));
    expect(countShown(await marketingText())).toBe("0");
  });
  it("31 日前で、30 日以内の行がある: その行の数(2)を出す(12 は出さない)", async () => {
    await connectGoogle({ lastSyncAt: real(31).toISOString() });
    await upsertReviews([review("a"), review("b")], real(5));
    await upsertReviews([review("c")], real(40));
    expect(countShown(await marketingText())).toBe("2");
  });
  it("取り込みが失敗している最中(最後に取り込めたのは 31 日前・エラーあり)も同じ: 行の数", async () => {
    await connectGoogle({ lastSyncAt: real(31).toISOString() });
    await updateConnection("google", { lastError: "取り込みに失敗しました" });
    await upsertReviews([review("a")], real(3));
    expect(countShown(await marketingText())).toBe("1");
  });
  it("取り込みの日時が空(1 度も取り込めていない)で meta に件数が入っていても、使わない(行の数)", async () => {
    await connectGoogle(); // meta の件数 12・last_sync_at は空
    expect(countShown(await marketingText())).toBe("0");
  });
  it("ちょうど 30 日前: まだ新しい扱い(12)", async () => {
    // 画面は「いま」で動く。30 日ちょうどの 1 分あとの日時を置く(テストの実行中に境目を越えない)
    await connectGoogle({ lastSyncAt: new Date(Date.now() - 30 * DAY + 60_000).toISOString() });
    expect(countShown(await marketingText())).toBe("12");
  });
});
