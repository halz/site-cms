// Google マップの口コミ(Places API の道): 取り出し・公開の読み取り口・月の上限・道の選び方。
// 使い捨ての DB に本物のマイグレーションを流す。Google へは通信しない(fetch は偽の応答だけ)。データは全部架空
import { rmSync } from "node:fs";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

const hoisted = vi.hoisted(() => ({ dir: "", lpEnabled: true, pages: [] as { state: "published" | "draft" }[], cached: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lp/public", () => ({ getLpSettings: async () => ({ enabled: hoisted.lpEnabled }), lpPagesUsingSection: async () => hoisted.pages }));
vi.mock("next/cache", () => ({ unstable_cache: hoisted.cached }));
vi.mock("@/db/client", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const schema = await import("@/db/schema");
  hoisted.dir = mkdtempSync(join(tmpdir(), "site-cms-places-"));
  const db = drizzle(createClient({ url: `file:${join(hoisted.dir, "t.db")}` }), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db };
});

import { GET, HEAD } from "@/app/site-data/reviews/route";
import { db } from "@/db/client";
import { loadSocialLpData } from "../lp-data";
import { fetchPlaceReviews, getPlacesLimit, placesUsage, savePlacesLimit } from "../places-reviews";
import { deleteConnection, saveConnection, saveSocialSettings } from "../store";

const PLACE = "ChIJfake_place_id_0001";
const SECRET = { text: "架空の口コミの本文です", author: "架空の投稿者", photo: "https://lh3.googleusercontent.com/a/fake-photo" };
const review = (i: number, over: Record<string, unknown> = {}) => ({
  rating: 5,
  text: { text: `${SECRET.text} ${i}`, languageCode: "ja" },
  originalText: { text: `${SECRET.text} ${i}`, languageCode: "ja" },
  authorAttribution: { displayName: `${SECRET.author} ${i}`, uri: `https://www.google.com/maps/contrib/${i}`, photoUri: `${SECRET.photo}-${i}` },
  relativePublishTimeDescription: "1 週間前",
  googleMapsUri: `https://maps.google.com/review/${i}`,
  flagContentUri: `https://www.google.com/local/review/report/${i}`,
  ...over,
});
const place = (reviews: unknown[]) => ({ rating: 4.6, userRatingCount: 128, googleMapsUri: "https://maps.google.com/?cid=1", reviews });
const fetchMock = vi.fn();
const answer = (body: unknown, status = 200) => fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
const items = async () => ((await (await GET()).json()) as { reviews: { items: unknown[] } | null }).reviews;
const shop = { name: "架空のお店", address: "架空の住所 1-2-3" };
const spyConsole = () => (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
const googleConnection = () => saveConnection({ provider: "google", accountId: "a", accountName: "fake", locationName: "locations/1", locationTitle: "fake", accessToken: "fake-token", refreshToken: null, tokenExpiresAt: null, meta: {} });
const noPlace = () => saveSocialSettings({ placeId: null, instagramHandle: null, staffInstagram: {}, gbpAutoSync: false });

/** DB の全部の表の中身(口コミが残っていないかを調べる) */
async function dumpDb(): Promise<string> {
  const tables = await db.all<{ name: string }>(sql`select name from sqlite_master where type = 'table'`);
  const rows = await Promise.all(tables.map((t) => db.all(sql.raw(`select * from "${t.name}"`))));
  return JSON.stringify(rows);
}

beforeEach(async () => {
  hoisted.lpEnabled = true;
  hoisted.pages = [{ state: "published" }];
  await db.run(sql`delete from settings`);
  await deleteConnection("google");
  await saveSocialSettings({ placeId: PLACE, instagramHandle: null, staffInstagram: {}, gbpAutoSync: false });
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "fake-places-key");
  vi.stubEnv("SOCIAL_API_MOCK_BASE", "");
  fetchMock.mockReset();
  answer(place([review(1), review(2)]));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(() => rmSync(hoisted.dir, { recursive: true, force: true }));

describe("fetchPlaceReviews", () => {
  it("決まった URL とヘッダーで 1 回呼び、項目を移す", async () => {
    const r = await fetchPlaceReviews(PLACE, "fake-places-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://places.googleapis.com/v1/places/${PLACE}?languageCode=ja&regionCode=JP`);
    expect(init).toMatchObject({ cache: "no-store", headers: { "x-goog-api-key": "fake-places-key", "x-goog-fieldmask": "rating,userRatingCount,googleMapsUri,reviews" } });
    expect(r).toMatchObject({ average: 4.6, total: 128, url: "https://maps.google.com/?cid=1" });
    expect(r?.items[0]).toEqual({ stars: 5, text: `${SECRET.text} 1`, author: `${SECRET.author} 1`, photo: `${SECRET.photo}-1`, profile: "https://www.google.com/maps/contrib/1", url: "https://maps.google.com/review/1", time: "1 週間前", flag: "https://www.google.com/local/review/report/1", translated: false });
  });

  it("本文の無いものは落とし、順はそのまま、最大 5 件。翻訳は元の言語との違いで分かる。https でない URL は使わない", async () => {
    answer(
      place([
        review(7, { text: { text: "とても良い", languageCode: "ja" }, originalText: { text: "Great", languageCode: "en" } }),
        review(3, { text: undefined, originalText: undefined }),
        review(1, { authorAttribution: { displayName: "A", uri: "javascript:alert(1)", photoUri: "http://example.com/a.png" } }),
        ...[9, 2, 8, 4, 6].map((i) => review(i)),
      ]),
    );
    const r = await fetchPlaceReviews(PLACE, "k");
    expect(r?.items.map((i) => i.url?.split("/").pop())).toEqual(["7", "1", "9", "2", "8"]);
    expect(r?.items.map((i) => i.translated)).toEqual([true, false, false, false, false]);
    expect(r?.items[1]).toMatchObject({ profile: null, photo: null });
  });

  it("失敗・壊れた返事・時間切れ(4 秒)は null。何もログに出さない", async () => {
    const logs = spyConsole();
    answer({ error: { message: SECRET.text } }, 500);
    expect(await fetchPlaceReviews(PLACE, "k")).toBeNull();
    answer({ reviews: "broken" });
    expect(await fetchPlaceReviews(PLACE, "k")).toBeNull();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort(new DOMException("timeout", "TimeoutError")));
    fetchMock.mockImplementation(async (_: string, init: RequestInit) => init.signal!.throwIfAborted());
    expect(await fetchPlaceReviews(PLACE, "k")).toBeNull();
    expect(timeout).toHaveBeenCalledWith(4000);
    for (const l of logs) expect(l).not.toHaveBeenCalled();
  });
});

describe("公開の読み取り口 /site-data/reviews", () => {
  it("返事は no-store。1 回呼ぶごとに 1 回数える", async () => {
    const res = await GET();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(((await res.json()) as { reviews: { items: unknown[] } }).reviews.items).toHaveLength(2);
    expect(await placesUsage()).toBe(1);
    await GET();
    expect(await placesUsage()).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("同じ時に重なった呼び出しは 1 回にまとめる", async () => {
    const all = await Promise.all([items(), items(), items()]);
    expect(all.map((r) => r?.items.length)).toEqual([2, 2, 2]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await placesUsage()).toBe(1);
  });

  it("HEAD は Google を呼ばず、数えない", async () => {
    expect(HEAD().headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each<[string, () => unknown]>([
    ["ビジネスプロフィール接続中", googleConnection],
    ["お店の場所なし", noPlace],
    ["キーなし", () => vi.stubEnv("GOOGLE_PLACES_API_KEY", "")],
    ["上限 0(使わない)", () => savePlacesLimit(0)],
    ["LP がオフ", () => (hoisted.lpEnabled = false)],
    ["公開中の LP にセクションが無い(下書きだけ)", () => (hoisted.pages = [{ state: "draft" }])],
  ])("%s: Google を呼ばず、数えず、「なし」", async (_, arrange) => {
    await arrange();
    const res = await GET();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ reviews: null });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await placesUsage()).toBe(0);
  });

  it("月の上限に達したら呼ばない。月が変わると 0 から(区切りは日本時間)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T23:59:00+09:00"));
    await savePlacesLimit(2);
    expect(await items()).not.toBeNull();
    expect(await items()).not.toBeNull();
    expect(await items()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await placesUsage()).toBe(2);
    vi.setSystemTime(new Date("2027-01-01T00:00:00+09:00"));
    expect(await placesUsage()).toBe(0);
    expect(await items()).not.toBeNull();
    expect(await placesUsage()).toBe(1);
  });

  it("上限の初めの値は 1,000。失敗した呼び出しも 1 回と数える", async () => {
    expect(await getPlacesLimit()).toBe(1000);
    answer({}, 500);
    expect(await items()).toBeNull();
    expect(await placesUsage()).toBe(1);
  });
});

describe("口コミを残さない・道の選び方", () => {
  it("呼んだあとの DB には年月と回数だけ。unstable_cache もログも使わない", async () => {
    const logs = spyConsole();
    expect(await items()).not.toBeNull();
    const dump = await dumpDb();
    for (const s of Object.values(SECRET)) expect(dump).not.toContain(s);
    const usage = await db.all<{ value: string }>(sql`select value from settings where key = 'places_reviews_usage'`);
    expect(Object.keys(JSON.parse(usage[0].value))).toEqual(["month", "count"]);
    expect(hoisted.cached).not.toHaveBeenCalled();
    for (const l of logs) expect(l).not.toHaveBeenCalled();
  });

  it("未接続でそろっていれば Places の道(公開ページのキャッシュに入るデータに口コミは無く、Google も呼ばない)", async () => {
    const d = await loadSocialLpData(shop);
    expect(d.googleReviews).toMatchObject({ via: "places", average: null, total: null, items: [] });
    expect(d.googleReviews?.url).toContain(PLACE);
    expect(d.googleReviewsMissing).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("接続中はこれまでの道", async () => {
    await googleConnection();
    const d = await loadSocialLpData(shop);
    expect(d.googleReviews).toMatchObject({ items: [] });
    expect(d.googleReviews?.via).toBeUndefined();
    expect(d.googleReviewsMissing).toBeUndefined();
  });

  it("どちらも使えなければ null と、足りないもの", async () => {
    await noPlace();
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    await savePlacesLimit(0);
    const d = await loadSocialLpData(shop);
    expect(d.googleReviews).toBeNull();
    expect(d.googleReviewsMissing).toEqual(["place", "key", "limit"]);
  });
});
