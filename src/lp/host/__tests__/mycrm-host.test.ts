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
const revalidate = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidateTag: revalidate, updateTag: vi.fn(), unstable_cache: <T,>(fn: T) => fn }));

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
const SITE_DATA = `${URL1}/api/integration/v1/site-data`;
const SITE_STATUS = `${URL1}/api/integration/v1/site-status`;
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
  fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response('{"ok":true}', { status: 200 }) : ok()));
  revalidate.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  await db.delete(schema.settings);
});
afterEach(() => vi.unstubAllGlobals());

async function connect(enabled = true) {
  await store.saveSettings({ enabled, url: URL1, key: KEY });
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
    await store.saveSettings({ enabled: false, url: URL1 });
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

  const MYSHOP = { name: "テスト美容室", phone: "03-0000-0001", address: "東京都テスト区 1-2-3", openMin: 540, closeMin: 1200, closedWeekdays: [1, 3] };
  const own = { shopName: "自分の店", shopPhone: "090-0000-0000", shopAddress: "自分の住所", openMin: 600, closeMin: 1140, closedWeekdays: [2] };
  const saveOwn = async () => {
    const settings = await import("@/lib/settings");
    await settings.saveSettings({ ...(await settings.getSettings()), ...own });
    return settings;
  };

  it("店舗情報: 連携中は MyCRM の値が LP に出る。切ると、MyCMS 自身の値に戻る(自分の値は消えない・書き換わらない)", async () => {
    const settings = await saveOwn();
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 200 }) : ok(body({ shop: MYSHOP }))));
    await connect();
    expect((await data.load({ live: false })).shop).toEqual(MYSHOP);
    expect(await settings.getSettings()).toMatchObject(own); // 保存してある自分の値は、そのまま
    await store.saveSettings({ enabled: false, url: URL1 });
    expect((await data.load({ live: false })).shop).toEqual({ name: own.shopName, phone: own.shopPhone, address: own.shopAddress, openMin: 600, closeMin: 1140, closedWeekdays: [2] });
  });

  it("店舗情報: MyCRM の項目が空なら、その項目だけ自分の値。営業時間と定休日は MyCRM の 1 組", async () => {
    await saveOwn();
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 200 }) : ok(body({ shop: { ...MYSHOP, phone: "", address: "" } }))));
    await connect();
    expect((await data.load({ live: false })).shop).toEqual({ name: MYSHOP.name, phone: own.shopPhone, address: own.shopAddress, openMin: 540, closeMin: 1200, closedWeekdays: [1, 3] });
  });

  it("店舗情報: MyCRM の内容を変えて取り込み直すと変わる。shop が壊れていても、メニューなどは取り込む(shop だけ捨てる)", async () => {
    await saveOwn();
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 200 }) : ok(body({ shop: MYSHOP }))));
    await connect();
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 200 }) : ok(body({ shop: { ...MYSHOP, name: "新しい店名" }, menus: [menu(1, 5100)] }))));
    const r = await sync.importMycrm({ force: true });
    expect(r).toMatchObject({ status: "ok", changed: true });
    expect((await data.load({ live: false })).shop.name).toBe("新しい店名");
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 200 }) : ok(body({ shop: { name: "x", openMin: 900, closeMin: 600 }, menus: [menu(1, 5200)] }))));
    expect(await sync.importMycrm({ force: true })).toMatchObject({ status: "ok" });
    const d = await data.load({ live: false });
    expect(d.menus[0].price).toBe(5200); // ほかの内容は取り込まれている
    expect(d.shop.name).toBe(own.shopName); // 壊れた shop は使わない(自分の値)
  });

  it("古い MyCRM(shop が無い)・古い保存(shop の無い取り込み済みの内容)でも、エラーにならず自分の値のまま", async () => {
    await saveOwn();
    await connect(); // body() に shop は無い
    expect((await data.load({ live: false })).shop.name).toBe(own.shopName);
    expect((await data.load({ live: false })).menus).toHaveLength(1);
  });
});

describe("afterPublicView", () => {
  it("連携オフなら、表示のあとに通信しない", async () => {
    data.afterPublicView(["shop", "booking", "menus"]);
    await Promise.all(afters.map((f) => f()));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("10 分以上たっていれば、表示のあとに取り込み直す。ページが shop・menus・staff・promotions・booking のどれも使わなければ何もしない", async () => {
    await connect();
    fetchMock.mockClear();
    const { sql } = await import("drizzle-orm");
    await db.run(sql`UPDATE settings SET value = json_set(value, '$.lastAttemptAt', '2000-01-01T00:00:00.000Z') WHERE key = 'mycrm_import'`);
    data.afterPublicView(["map", "contacts"]);
    expect(afters).toHaveLength(0);
    data.afterPublicView(["shop"]); // 店舗情報だけを使うページでも、MyCRM の店舗情報を取り込み直す
    expect(afters).toHaveLength(1);
    await Promise.all(afters.map((f) => f()));
    expect(fetchMock.mock.calls.filter(([u]) => u === SITE_DATA)).toHaveLength(1); // 取り込みは 1 回(状態の通知は別に 1 回)
    expect(fetchMock.mock.calls.filter(([u]) => u === SITE_STATUS)).toHaveLength(1);
  });

  it("取り込んだ内容が変わったときだけ、公開ページのキャッシュを消す(B3-1)。変わらなければ消さない・消せなくても表示のあとの処理は失敗しない", async () => {
    const stale = async () => {
      const { sql } = await import("drizzle-orm");
      await db.run(sql`UPDATE settings SET value = json_set(value, '$.lastAttemptAt', '2000-01-01T00:00:00.000Z') WHERE key = 'mycrm_import'`);
    };
    await connect();
    // 変わらない
    await stale();
    afters.length = 0;
    data.afterPublicView(["menus"]);
    await Promise.all(afters.map((f) => f()));
    expect(revalidate).not.toHaveBeenCalled();
    // 変わった(価格)
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 200 }) : ok(body({ menus: [menu(1, 7700)] }))));
    await stale();
    afters.length = 0;
    data.afterPublicView(["menus"]);
    await Promise.all(afters.map((f) => f()));
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledWith("lp", { expire: 0 });
    // 消すのに失敗しても、投げない
    revalidate.mockImplementation(() => { throw new Error("Invariant: static generation store missing"); });
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 200 }) : ok(body({ menus: [menu(1, 8800)] }))));
    await stale();
    afters.length = 0;
    data.afterPublicView(["menus"]);
    await expect(Promise.all(afters.map((f) => f()))).resolves.toBeDefined();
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

describe("S3a: 取り込みのあと、MyCRM へ状態を送る", () => {
  const puts = () => fetchMock.mock.calls.filter(([u]) => u === SITE_STATUS) as unknown as [string, RequestInit][];
  const row = async () => (await store.getImportRow())!;

  const addPage = async (slug: string, title: string, published: boolean) => {
    const { sql } = await import("drizzle-orm");
    const doc = JSON.stringify({ meta: { title: "", description: "" }, sections: [] });
    await db.run(sql`INSERT INTO lp_pages (title, slug, is_home, draft, published, updated_at) VALUES (${title}, ${slug}, 0, ${doc}, ${published ? doc : null}, ${new Date().toISOString()})`);
  };

  it("取り込みが成功すると 1 回送る: 同じ URL・同じキー・PUT・JSON。ページの名前と公開の状態だけ。送れた時刻が残る", async () => {
    await db.run((await import("drizzle-orm")).sql`DELETE FROM lp_pages`);
    await addPage("open", "公開中のページ", true);
    await addPage("closed", "下書きのページ", false);
    const r = await connect();
    expect(r).toMatchObject({ status: "ok" });
    expect(puts()).toHaveLength(1);
    const [url, init] = puts()[0];
    expect(url).toBe(SITE_STATUS);
    expect(init.method).toBe("PUT");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({ version: 1, siteEnabled: true, pagesTotal: 2 });
    expect(sent.pages.map((p: { title: string; published: boolean }) => [p.title, p.published]).sort()).toEqual([["下書きのページ", false], ["公開中のページ", true]]);
    expect(String(init.body)).not.toContain(KEY);
    const imp = await row();
    expect(imp.statusSentAt).toMatch(/^\d{4}-/);
    expect(imp.statusError).toBeNull();
    expect(JSON.stringify(imp)).not.toContain(KEY);
  });

  it("ページが 100 件・日本語 100 字の名前でも、実際に送る本文は 32,000 バイト以下(pagesTotal は全体の数のまま)", async () => {
    await db.run((await import("drizzle-orm")).sql`DELETE FROM lp_pages`);
    for (let i = 0; i < 100; i++) await addPage(`p${i}`, "あ".repeat(100), true);
    expect(await connect()).toMatchObject({ status: "ok" });
    expect(puts()).toHaveLength(1);
    const text = String((puts()[0][1] as RequestInit).body);
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(32_000);
    const sent = JSON.parse(text);
    expect(sent.pagesTotal).toBe(100);
    expect(sent.pages.length).toBeGreaterThanOrEqual(1);
    expect(sent.pages.length).toBeLessThan(100);
  });

  it("送り先は、取り込みに使った URL だけ(取り込みと同じ宛先・同じ順で 2 回)", async () => {
    await connect();
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual([SITE_DATA, SITE_STATUS]);
  });

  it("取り込みが失敗したときは送らない。スイッチがオフなら、取り込みも送るのもしない(通信ゼロ)", async () => {
    await store.saveSettings({ enabled: true, url: URL1, key: KEY });
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    expect(await sync.importMycrm({ force: true })).toMatchObject({ status: "failed" });
    expect(puts()).toHaveLength(0);
    fetchMock.mockClear();
    await store.saveSettings({ enabled: false, url: URL1 });
    expect(await sync.importMycrm({ force: true })).toEqual({ status: "off" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const failures: { name: string; reply: () => Promise<Response>; kind: string; status?: number }[] = [
    { name: "404(まだ対応していない)", reply: async () => new Response("{}", { status: 404 }), kind: "unsupported", status: 404 },
    { name: "405(まだ対応していない)", reply: async () => new Response("{}", { status: 405 }), kind: "unsupported", status: 405 },
    { name: "401(キーが違う)", reply: async () => new Response("{}", { status: 401 }), kind: "unauthorized", status: 401 },
    { name: "500", reply: async () => new Response("{}", { status: 500 }), kind: "http_error", status: 500 },
    { name: "止まっている(接続できない)", reply: async () => { throw new TypeError("fetch failed"); }, kind: "unreachable" },
    { name: "返事が来ない(打ち切り)", reply: async () => { throw new DOMException("timeout", "TimeoutError"); }, kind: "unreachable" },
  ];
  for (const f of failures) {
    it(`送るのに失敗(${f.name}): 取り込みは成功のまま・内容は保存される・失敗は種類だけ記録される`, async () => {
      fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? f.reply() : ok()));
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        const r = await connect();
        expect(r).toMatchObject({ status: "ok" });
        const imp = await row();
        expect(imp.lastError).toBeNull(); // 取り込みの失敗にはならない
        expect(imp.data?.menus).toHaveLength(1);
        expect(imp.fetchedAt).not.toBeNull();
        expect(imp.statusSentAt).toBeNull();
        expect(imp.statusError).toMatchObject({ kind: f.kind, ...(f.status ? { status: f.status } : {}) });
        expect(JSON.stringify(imp.statusError)).not.toContain(KEY);
        expect(JSON.stringify(warn.mock.calls)).not.toContain(KEY);
        expect(JSON.stringify(warn.mock.calls)).not.toContain(URL1);
      } finally {
        warn.mockRestore();
      }
    });
  }

  it("失敗のあと、送れたら失敗の記録は消えて時刻が入る。取り込みが 10 分以内でも「今すぐ取り込む」で送り直せる", async () => {
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 404 }) : ok()));
    await connect();
    expect((await row()).statusError).toMatchObject({ kind: "unsupported" });
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response('{"ok":true}', { status: 200 }) : ok()));
    await sync.importMycrm({ force: true });
    const imp = await row();
    expect(imp.statusError).toBeNull();
    expect(imp.statusSentAt).not.toBeNull();
  });

  it("送っている間に設定が変わったら(キー・URL・スイッチ・解除)、結果は書かない(古い結果が新しい設定に残らない)", async () => {
    // キーの入れ替え
    fetchMock.mockImplementation(async (url) => {
      if (url !== SITE_STATUS) return ok();
      await store.saveSettings({ enabled: true, url: URL1, key: "mycrm_NEWKEY0123456789abcdef" });
      return new Response('{"ok":true}', { status: 200 });
    });
    expect(await connect()).toMatchObject({ status: "ok" }); // 取り込みの結果は変わらない
    let imp = await row();
    expect(imp.statusSentAt).toBeNull();
    expect(imp.statusError).toBeNull();
    // 失敗の結果も、同じ
    fetchMock.mockImplementation(async (url) => {
      if (url !== SITE_STATUS) return ok();
      await store.saveSettings({ enabled: false, url: URL1 });
      return new Response("{}", { status: 404 });
    });
    await store.saveSettings({ enabled: true, url: URL1, key: KEY });
    await sync.importMycrm({ force: true });
    imp = await row();
    expect(imp.statusSentAt).toBeNull();
    expect(imp.statusError).toBeNull();
    // 解除
    fetchMock.mockImplementation(async (url) => {
      if (url !== SITE_STATUS) return ok();
      await store.deleteAll();
      return new Response('{"ok":true}', { status: 200 });
    });
    await store.saveSettings({ enabled: true, url: URL1, key: KEY });
    await sync.importMycrm({ force: true });
    expect(await store.getImportRow()).toBeNull();
  });

  it("キーを入れ替えると、前のキーの送った結果は消える。解除すると全部消える", async () => {
    fetchMock.mockImplementation(async (url) => (url === SITE_STATUS ? new Response("{}", { status: 401 }) : ok()));
    await connect();
    expect((await row()).statusError).toMatchObject({ kind: "unauthorized" });
    await store.saveSettings({ enabled: true, url: URL1, key: "mycrm_OTHERKEY0123456789abcdef" });
    expect(await row()).toMatchObject({ statusError: null, statusSentAt: null });
    await store.deleteAll();
    expect(await store.getImportRow()).toBeNull();
  });
});
