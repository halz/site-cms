// 店舗情報の引き継ぎ(設定画面の保存・「MyCRM の情報」の今すぐ取り込む)。本物の保存(一時ファイルの SQLite)を通す。MyCRM への通信は偽の fetch
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/shop-inherit-${process.pid}-${Date.now()}.db`;
});
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lp/public", () => ({ invalidateLpInAction: () => {} }));
vi.mock("@/lib/auth", () => ({ requireAuth: async () => {}, requireGod: async () => {} }));

const KEY = "mycrm_INHERITKEY0123456789abcdef";
const URL1 = "http://localhost:4030";
const SITE_DATA = `${URL1}/api/integration/v1/site-data`;
const MYSHOP = { name: "テスト美容室", phone: "03-0000-0001", address: "東京都テスト区 1-2-3", openMin: 540, closeMin: 1200, closedWeekdays: [1, 3] };
const body = (shop: unknown = MYSHOP) => ({ version: 1, menus: [], staff: [], promotions: [], booking: { enabled: false }, shop });
const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const siteDataCalls = () => fetchMock.mock.calls.filter(([u]) => u === SITE_DATA).length;

let actions: typeof import("../actions");
let info: typeof import("../mycrm-info/actions");
let settings: typeof import("@/lib/settings");
let store: typeof import("@/lib/mycrm/store");
let sync: typeof import("@/lib/mycrm/sync");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  settings = await import("@/lib/settings");
  store = await import("@/lib/mycrm/store");
  sync = await import("@/lib/mycrm/sync");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../drizzle") });
  actions = await import("../actions");
  info = await import("../mycrm-info/actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => (url === SITE_DATA ? ok(body()) : new Response("{}", { status: 200 })));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await db.delete(schema.settings);
  await db.delete(schema.auditLogs);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const OWN = { shopName: "自分の店", shopPhone: "090-0000-0000", shopAddress: "自分の住所", openMin: 600, closeMin: 1140, closedWeekdays: [2] };
async function seedOwn() {
  await settings.saveSettings({ ...settings.DEFAULT_SETTINGS, ...OWN });
}
const connect = async () => {
  await store.saveSettings({ enabled: true, url: URL1, key: KEY });
  return sync.importMycrm({ force: true });
};
/** 設定画面の送信と同じ項目(MyCRM から使っている項目は、画面が名前を付けずに送らない。ここでは、改ざんして全部送る) */
function submit(over: Record<string, string> = {}) {
  const fd = new FormData();
  const s = settings.DEFAULT_SETTINGS;
  const base: Record<string, string> = { shopName: "改ざんした店名", shopPhone: "000", shopAddress: "改ざんした住所", open: "08:00", close: "20:00", slotStepMin: "15", defaultCycleDays: "60", maxParallel: "2", invoiceNumber: "", receiptFooter: s.receiptFooter };
  for (const [k, v] of Object.entries(s.templates)) base[`tpl_${k}`] = v;
  for (const [k, v] of Object.entries({ ...base, ...over })) fd.set(k, v);
  fd.append("closedWeekdays", "5");
  return fd;
}

describe("設定画面の保存は、MyCRM の値を書き込まず、自分の値を消さない", () => {
  it("連携中: MyCRM から使っている項目は、送られた値を使わず、保存してある自分の値のまま", async () => {
    await seedOwn();
    await connect();
    expect(await actions.saveShopSettings(null, submit())).toEqual({ ok: true });
    expect(await settings.getSettings()).toMatchObject(OWN);
  });

  it("連携中でも、MyCRM が空にしている項目(電話・住所)は、画面で入れた値が保存される。MyCRM の値は保存されない", async () => {
    await seedOwn();
    fetchMock.mockImplementation(async (url) => (url === SITE_DATA ? ok(body({ ...MYSHOP, phone: "", address: "" })) : new Response("{}", { status: 200 })));
    await connect();
    await actions.saveShopSettings(null, submit({ shopPhone: "090-9999-9999", shopAddress: "新しい住所" }));
    expect(await settings.getSettings()).toMatchObject({ shopName: OWN.shopName, shopPhone: "090-9999-9999", shopAddress: "新しい住所", openMin: OWN.openMin, closedWeekdays: OWN.closedWeekdays });
  });

  it("連携していないとき(オフ・解除)は、今までどおり送った値が保存される", async () => {
    await seedOwn();
    await actions.saveShopSettings(null, submit());
    expect(await settings.getSettings()).toMatchObject({ shopName: "改ざんした店名", openMin: 480, closeMin: 1200, closedWeekdays: [5] });
  });
});

describe("今すぐ取り込む(MyCRM の情報)", () => {
  it("連打しても、MyCRM に問い合わせるのは間隔に 1 回だけ。2 回目以降は「少し前に取り込んだばかり」", async () => {
    await store.saveSettings({ enabled: true, url: URL1, key: KEY });
    const rs = await Promise.all([info.refreshMycrmInfo(), info.refreshMycrmInfo(), info.refreshMycrmInfo()]);
    expect(siteDataCalls()).toBe(1);
    expect(rs.filter((r) => r?.ok?.includes("引き継ぎました"))).toHaveLength(1);
    expect(rs.filter((r) => r?.ok?.includes("少し前"))).toHaveLength(2);
    const again = await info.refreshMycrmInfo();
    expect(siteDataCalls()).toBe(1);
    expect(again?.ok).toContain("少し前");
  });

  it("間隔があいたら、また取り込める。つながっていなければエラー", async () => {
    expect(await info.refreshMycrmInfo()).toEqual({ error: "MyCRM とつながっていません" });
    await store.saveSettings({ enabled: true, url: URL1, key: KEY });
    await info.refreshMycrmInfo();
    const { sql } = await import("drizzle-orm");
    await db.run(sql`UPDATE settings SET value = json_set(value, '$.lastAttemptAt', '2000-01-01T00:00:00.000Z') WHERE key = 'mycrm_import'`);
    expect((await info.refreshMycrmInfo())?.ok).toContain("引き継ぎました");
    expect(siteDataCalls()).toBe(2);
  });
});
