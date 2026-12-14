// MyCRM 連携が LP に渡るところ(features・data.load・afterPublicView・予約ボタンの行き先)のテスト。
// 本物の保存(一時ファイルの SQLite)を通す。MyCRM への通信は、fetch を差し替えた偽の返事
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures, lpFeaturesFor } from "../features";
import { inPeriod, withToday } from "@/lp/core/today";

const afters: (() => unknown)[] = [];
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/mycrm-host-${process.pid}-${Date.now()}.db`;
});
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (f: () => unknown) => void afters.push(f) }));

const KEY = "mycrm_HOSTKEY0123456789abcdef";
const URL1 = "http://localhost:4020";
const menu = (id: number, price = 4000) => ({ id, name: `メニュー${id}`, category: "cut", price, durationMin: 60, description: null });
const body = (over: Record<string, unknown> = {}) => ({
  version: 1,
  menus: [menu(1)],
  staff: [{ id: 1, name: "スタッフA", role: "店長" }],
  promotions: [
    { id: 1, name: "いま", setPrice: 100, regularPrice: 200, menuText: "x", startDate: null, endDate: null },
    { id: 2, name: "終わった", setPrice: 100, regularPrice: 200, menuText: "x", startDate: "2000-01-01", endDate: "2000-01-31" },
    { id: 3, name: "まだ", setPrice: 100, regularPrice: 200, menuText: "x", startDate: "2999-01-01", endDate: null },
  ],
  booking: { enabled: true, url: `${URL1}/book` },
  ...over,
});
const ok = (b: unknown = body()) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

let data: typeof import("../data").data;
let store: typeof import("@/lib/mycrm/store");
let sync: typeof import("@/lib/mycrm/sync");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");
let lpSettings: typeof import("@/lp/server/settings");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lib/mycrm/store");
  sync = await import("@/lib/mycrm/sync");
  lpSettings = await import("@/lp/server/settings");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  ({ data } = await import("../data"));
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  afters.length = 0;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ok());
  vi.stubGlobal("fetch", fetchMock);
  await db.delete(schema.settings);
});
afterEach(() => vi.unstubAllGlobals());

async function connect(enabled = true) {
  await store.saveConn({ enabled, url: URL1 });
  await store.saveKey(KEY);
  return sync.importMycrm({ force: true });
}

describe("lpFeaturesFor", () => {
  it("つながっていなければ、今までの lpFeatures() と同じ", () => {
    expect(lpFeaturesFor(false)).toEqual(lpFeatures());
    expect(lpFeatures().sources).not.toContain("menus");
  });
  it("つながっていれば、メニュー・スタッフ・プロモーションが増える(ほかは同じ)", () => {
    const f = lpFeaturesFor(true);
    expect(f.sources).toEqual([...lpFeatures().sources, "menus", "staff", "promotions"]);
    expect(f.managedBy).toBe("mycrm");
    expect(f.alwaysOn).toBe(true);
  });
});

describe("data.load", () => {
  it("連携していないときは、メニュー・スタッフ・プロモーションは空で、予約は「なし」(今まで通り)。通信しない(条件 1)", async () => {
    const d = await data.load({ live: false });
    expect(d.menus).toEqual([]);
    expect(d.staff).toEqual([]);
    expect(d.promotions).toEqual([]);
    expect(d.booking).toEqual({ enabled: false, url: "" });
    expect(d.managedBy).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("連携中・取り込み済みなら、取り込んだ内容が入る(スタッフの Instagram は null、期間外のプロモーションは出さない)", async () => {
    await connect();
    const d = await data.load({ live: false });
    expect(d.menus.map((m) => m.name)).toEqual(["メニュー1"]);
    expect(d.staff).toEqual([{ id: 1, name: "スタッフA", role: "店長", instagram: null }]);
    expect(d.promotions.map((p) => p.name)).toEqual(["いま"]);
    expect(d.managedBy).toBe("mycrm");
    expect(d.booking).toEqual({ enabled: true, url: `${URL1}/book` });
  });

  it("スイッチをオフにすると、元の状態に戻る(キーと内容は残る)", async () => {
    await connect();
    await store.saveConn({ enabled: false, url: URL1 });
    const d = await data.load({ live: false });
    expect(d.menus).toEqual([]);
    expect(d.booking).toEqual({ enabled: false, url: "" });
    expect(d.managedBy).toBeUndefined();
    expect(await store.getKeyLast4()).toBe(KEY.slice(-4));
  });

  it("MyCRM の価格を変えて取り込み直すと、変わる(条件 3)", async () => {
    await connect();
    fetchMock.mockImplementation(async () => ok(body({ menus: [menu(1, 5500)] })));
    await sync.importMycrm({ force: true });
    expect((await data.load({ live: false })).menus[0].price).toBe(5500);
  });

  it("MyCRM が止まっても、最後の内容を出し続ける(条件 4)", async () => {
    await connect();
    fetchMock.mockImplementation(async () => { throw new TypeError("fetch failed"); });
    await sync.importMycrm({ force: true });
    expect((await data.load({ live: false })).menus).toHaveLength(1);
  });

  it("予約ボタンの行き先: ① LP の設定 ② MyCRM の Web 予約 ③ 今まで通り(条件 5)", async () => {
    await connect();
    expect((await data.load({ live: false })).booking).toEqual({ enabled: true, url: `${URL1}/book` });
    await lpSettings.saveLpSettings({ ...(await lpSettings.getLpSettings()), bookingUrl: "https://example.com/reserve" });
    expect((await data.load({ live: false })).booking).toEqual({ enabled: true, url: "https://example.com/reserve" });
    await lpSettings.saveLpSettings({ ...(await lpSettings.getLpSettings()), bookingUrl: null });
    fetchMock.mockImplementation(async () => ok(body({ booking: { enabled: false, url: `${URL1}/book` } })));
    await sync.importMycrm({ force: true });
    expect((await data.load({ live: false })).booking).toEqual({ enabled: false, url: "" });
  });

  it("MyCRM の予約 URL が別の宛先なら、Web 予約なしとして扱う", async () => {
    await connect();
    fetchMock.mockImplementation(async () => ok(body({ booking: { enabled: true, url: "https://evil.example.net/book" } })));
    await sync.importMycrm({ force: true });
    expect((await data.load({ live: false })).booking).toEqual({ enabled: false, url: "" });
  });

  it("店舗情報(shop)は、取り込まない(MyCMS の設定のまま)", async () => {
    fetchMock.mockImplementation(async () => ok(body({ shop: { name: "取り込まない店", phone: "000", address: "x", hours: "x" } })));
    await connect();
    expect(JSON.stringify(await data.load({ live: false }))).not.toContain("取り込まない店");
  });
});

describe("afterPublicView", () => {
  it("連携オフなら、表示のあとに通信しない", async () => {
    data.afterPublicView(["shop", "booking", "menus"]);
    await Promise.all(afters.map((f) => f()));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("10 分以上たっていれば、表示のあとに取り込み直す。ページが menus・staff・promotions・booking を使わなければ何もしない", async () => {
    await connect();
    fetchMock.mockClear();
    const { sql } = await import("drizzle-orm");
    await db.run(sql`UPDATE settings SET value = json_set(value, '$.lastAttemptAt', '2000-01-01T00:00:00.000Z') WHERE key = 'mycrm_import'`);
    data.afterPublicView(["shop", "map"]);
    expect(afters).toHaveLength(0);
    data.afterPublicView(["shop", "booking"]);
    expect(afters).toHaveLength(1);
    await Promise.all(afters.map((f) => f()));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("プロモーションの期間(表示のたびに今日で見直す)", () => {
  it("inPeriod / withToday", () => {
    expect(inPeriod({ startDate: null, endDate: null }, "2026-01-01")).toBe(true);
    expect(inPeriod({ startDate: "2026-01-01", endDate: "2026-01-31" }, "2026-01-01")).toBe(true);
    expect(inPeriod({ startDate: "2026-01-01", endDate: "2026-01-31" }, "2026-01-31")).toBe(true);
    expect(inPeriod({ startDate: "2026-01-01", endDate: "2026-01-31" }, "2026-02-01")).toBe(false);
    expect(inPeriod({ startDate: "2026-01-02", endDate: null }, "2026-01-01")).toBe(false);
    const cached = { today: "2026-01-31", promotions: [{ id: 1, startDate: null, endDate: "2026-01-31" }] };
    // 日本時間で 2/1 になった瞬間、キャッシュが古くても、期間の終わったものは出さない
    expect(withToday(cached, new Date("2026-01-31T15:00:00Z")).promotions).toEqual([]);
    expect(withToday(cached, new Date("2026-01-31T14:59:00Z")).promotions).toHaveLength(1);
  });
});
