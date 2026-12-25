// 「お客様の声」で口コミを引用するページと、公開の読み取り口 /site-data/reviews。ページの探し方は本物(使い捨ての DB の lp_pages)。
// Google へは通信しない(fetch は偽の応答だけ)。データは全部架空
import { rmSync } from "node:fs";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

const hoisted = vi.hoisted(() => ({ dir: "" }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f, revalidatePath: () => {}, revalidateTag: () => {}, updateTag: () => {} }));
vi.mock("@/db/client", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const schema = await import("@/db/schema");
  hoisted.dir = mkdtempSync(join(tmpdir(), "site-cms-voices-"));
  const db = drizzle(createClient({ url: `file:${join(hoisted.dir, "t.db")}` }), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db };
});

import { GET } from "@/app/site-data/reviews/route";
import { db } from "@/db/client";
import { lpPages } from "@/db/schema";
import type { LpDoc } from "@/lp/public-edge";
import { loadSocialLpData } from "../lp-data";
import { placesUsage, savePlacesEnabled, savePlacesLimit } from "../places-reviews";
import { saveSocialSettings } from "../store";

const SECRET = ["架空の口コミの本文です", "架空の投稿者", "https://lh3.googleusercontent.com/a/fake-photo"];
const answer = {
  rating: 4.6,
  userRatingCount: 128,
  googleMapsUri: "https://maps.google.com/?cid=1",
  reviews: [{ rating: 5, text: { text: SECRET[0] }, authorAttribution: { displayName: SECRET[1], photoUri: SECRET[2] } }],
};
const fetchMock = vi.fn();

// ページ探しが読むのは、セクションの type・hidden・props だけ
const doc = (source?: "google", hidden = false) => ({ sections: [{ id: "v", type: "voices", hidden, props: { source, items: [{ text: "手で入れた架空の声", name: "K 様", attribute: "" }] } }] }) as unknown as LpDoc;
const page = (slug: string, draft: LpDoc, published: LpDoc | null) => db.insert(lpPages).values({ slug, title: slug, draft, published, updatedAt: new Date().toISOString() });

beforeEach(async () => {
  await db.run(sql`delete from settings`);
  await db.run(sql`delete from lp_pages`);
  await savePlacesEnabled(true);
  await saveSocialSettings({ placeId: "ChIJfake_place_id_0001", instagramHandle: null, staffInstagram: {}, gbpAutoSync: false });
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "fake-places-key");
  vi.stubEnv("SOCIAL_API_MOCK_BASE", "");
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(answer)));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
afterAll(() => rmSync(hoisted.dir, { recursive: true, force: true }));

describe("口コミを引用する「お客様の声」と読み取り口", () => {
  it("公開中のページで引用を選んでいれば、1 回呼んで数える", async () => {
    await page("a", doc("google"), doc("google"));
    const { reviews } = (await (await GET()).json()) as { reviews: { items: unknown[] } };
    expect(reviews.items).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await placesUsage()).toBe(1);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["手入力だけ", () => page("a", doc(), doc())],
    ["下書きだけが引用(公開中は手入力)", () => page("a", doc("google"), doc())],
    ["公開していないページ", () => page("a", doc("google"), null)],
    ["非表示のセクション", () => page("a", doc("google", true), doc("google", true))],
  ])("%s: Google を呼ばず、数えない", async (_, arrange) => {
    await arrange();
    expect(await (await GET()).json()).toEqual({ reviews: null });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await placesUsage()).toBe(0);
  });

  it("本文のある口コミが 0 件のときだけ empty。上限・失敗とは分ける", async () => {
    await page("a", doc("google"), doc("google"));
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ...answer, reviews: [{ rating: 5 }] })));
    expect(await (await GET()).json()).toEqual({ reviews: null, empty: true });
    fetchMock.mockImplementation(async () => new Response("", { status: 500 }));
    expect(await (await GET()).json()).toEqual({ reviews: null });
    await savePlacesLimit(await placesUsage());
    expect(await (await GET()).json()).toEqual({ reviews: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("口コミは、公開ページのキャッシュに入るデータにも DB にも入らない", async () => {
    await page("a", doc("google"), doc("google"));
    await GET();
    const data = await loadSocialLpData({ name: "架空のお店", address: "架空の住所" });
    expect(data.googleReviews).toMatchObject({ via: "places", items: [] });
    const tables = await db.all<{ name: string }>(sql`select name from sqlite_master where type = 'table'`);
    const dump = JSON.stringify(await Promise.all(tables.map((t) => db.all(sql.raw(`select * from "${t.name}"`)))));
    for (const s of SECRET) for (const where of [JSON.stringify(data), dump]) expect(where).not.toContain(s);
  });
});
