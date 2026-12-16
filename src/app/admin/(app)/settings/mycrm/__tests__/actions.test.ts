// MyCRM 連携の Server Action と取り込みの、サーバー側のテスト。
// 本物の保存(一時ファイルの SQLite にマイグレーションを流したもの)を通す。差し替えるのは、ログイン(Godmode かどうか)・Next.js の再読み込み・通信(fetch)だけ。
// MyCRM の本物には通信しない(fetch は、このテストが用意した偽の返事)
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const god = vi.hoisted(() => ({ value: true }));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/mycrm-actions-${process.pid}-${Date.now()}.db`;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lp/public", () => ({ invalidateLpInAction: () => {} }));
vi.mock("@/lib/auth", () => ({
  requireGod: async () => {
    if (!god.value) throw new Error("この操作はオーナー（Godmode）だけができます");
  },
}));

const KEY = "mycrm_SECRETKEY0123456789abcdef";
const KEY2 = "mycrm_OTHERKEY0123456789abcdefgh";
const URL1 = "http://localhost:4010";
const body = (over: Record<string, unknown> = {}) => ({
  version: 1,
  generatedAt: "2026-01-01T00:00:00.000Z",
  menus: [{ id: 1, name: "カット", category: "cut", price: 4000, durationMin: 60, description: null }],
  staff: [{ id: 1, name: "スタッフA", role: "店長" }],
  promotions: [{ id: 1, name: "特典", setPrice: 100, regularPrice: 200, menuText: "x", startDate: null, endDate: null }],
  booking: { enabled: true, url: `${URL1}/book` },
  ...over,
});
const ok = (b: unknown = body()) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const logs: string[] = [];

let m: typeof import("../actions");
let store: typeof import("@/lib/mycrm/store");
let sync: typeof import("@/lib/mycrm/sync");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lib/mycrm/store");
  sync = await import("@/lib/mycrm/sync");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../../drizzle") });
  m = await import("../actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  god.value = true;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ok());
  vi.stubGlobal("fetch", fetchMock);
  logs.length = 0;
  for (const k of ["log", "warn", "error", "info", "debug"] as const) vi.spyOn(console, k).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));
  await db.delete(schema.settings);
  await db.delete(schema.auditLogs);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const connect = (o: Record<string, string> = {}) => m.saveMycrm(null, form({ enabled: "on", url: URL1, key: KEY, ...o }));
const audits = () => db.select().from(schema.auditLogs);
const row = async (key: string) => (await db.select().from(schema.settings)).find((r) => r.key === key)?.value;

describe("Godmode だけ(条件 8)", () => {
  it("Godmode でなければ、保存・接続テスト・今すぐ取り込む・解除のどれも使えない(保存も通信も起きない)", async () => {
    god.value = false;
    await expect(connect()).rejects.toThrow("Godmode");
    await expect(m.testMycrm(null, form({ url: URL1, key: KEY }))).rejects.toThrow("Godmode");
    await expect(m.importNow()).rejects.toThrow("Godmode");
    await expect(m.disconnectMycrm()).rejects.toThrow("Godmode");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await db.select().from(schema.settings)).toHaveLength(0);
    expect(await audits()).toHaveLength(0);
  });
});

describe("保存と取り込み", () => {
  it("スイッチがオフなら、通信しない・取り込んだ内容を使わない(条件 1)", async () => {
    const r = await m.saveMycrm(null, form({ url: URL1, key: KEY }));
    expect(r?.ok).toContain("オフ");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await store.getMycrmActive()).toBeNull();
    expect(await sync.importMycrm({ force: true })).toEqual({ status: "off" });
    expect(await sync.importMycrm({ force: false })).toEqual({ status: "off" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("オンで保存すると、1 回取り込む(宛先・Bearer・リダイレクトなし)。件数を返す", async () => {
    const r = await connect();
    expect(r).toMatchObject({ ok: expect.stringContaining("取り込みました"), detail: "メニュー 1 件・スタッフ 1 人・プロモーション 1 件を引き継ぎました", link: { href: "/admin/settings/mycrm-info", label: expect.any(String) } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${URL1}/api/integration/v1/site-data`);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(init.redirect).toBe("manual");
    const active = await store.getMycrmActive();
    expect(active?.snapshot.menus[0].name).toBe("カット");
    expect(active?.snapshot.booking).toEqual({ enabled: true, url: `${URL1}/book` });
  });

  it("オンなのにキーが無ければ保存しない。URL の形が悪いときも保存しない(入れられたキーは文面に出さない)", async () => {
    const r1 = await m.saveMycrm(null, form({ enabled: "on", url: URL1 }));
    expect(r1?.error).toContain("キー");
    const r2 = await m.saveMycrm(null, form({ enabled: "on", url: "https://crm.example.com/app", key: KEY }));
    expect(r2?.error).toBeTruthy();
    expect(JSON.stringify(r2)).not.toContain(KEY);
    const r3 = await m.saveMycrm(null, form({ enabled: "on", url: URL1, key: "SECRET-not-a-key-0123456789" }));
    expect(r3?.error).toContain("キーの形");
    expect(JSON.stringify(r3)).not.toContain("SECRET");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await db.select().from(schema.settings)).toHaveLength(0);
  });

  it("キーの欄が空なら、いまのキーを使い続ける", async () => {
    await connect();
    fetchMock.mockClear();
    const r = await m.saveMycrm(null, form({ enabled: "on", url: URL1, key: "" }));
    expect(r?.ok).toBe("変更はありません");
    const imp = await m.importNow();
    expect(imp?.ok).toContain("取り込みました");
    expect((fetchMock.mock.calls[0][1].headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(await store.getKeyLast4()).toBe(KEY.slice(-4));
  });

  it("キーを変えると、新しいキーで取り込む。URL を変えると、前の宛先の内容は使わない", async () => {
    await connect();
    fetchMock.mockClear();
    await connect({ key: KEY2 });
    expect((fetchMock.mock.calls[0][1].headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY2}`);
    fetchMock.mockImplementation(async () => new Response("{}", { status: 404 }));
    await connect({ url: "http://127.0.0.1:4011", key: "" });
    expect(await store.getMycrmActive()).toBeNull(); // 前の宛先の内容は捨てた(新しい宛先は 404)
  });

  it("スイッチをオフに戻すと、取り込んだ内容は使わない(キーと内容は残る)。オンに戻すと続きから", async () => {
    await connect();
    expect(await store.getMycrmActive()).not.toBeNull();
    await m.saveMycrm(null, form({ url: URL1 }));
    expect(await store.getMycrmActive()).toBeNull();
    expect(await store.getKeyLast4()).toBe(KEY.slice(-4));
    expect((await store.getImportRow())?.data?.menus).toHaveLength(1);
    fetchMock.mockClear();
    fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));
    await m.saveMycrm(null, form({ enabled: "on", url: URL1 }));
    expect((await store.getMycrmActive())?.snapshot.menus).toHaveLength(1); // 取り込みに失敗しても、前の内容を使う
  });
});

describe("止まっても、前の内容を使い続ける(条件 4)", () => {
  it.each([
    ["届かない", async () => { throw new TypeError("fetch failed"); }, "unreachable"],
    ["401(取り消し)", async () => new Response("{}", { status: 401 }), "unauthorized"],
    ["404(連携オフ)", async () => new Response("{}", { status: 404 }), "not_found"],
    ["形が違う", async () => ok({ version: 9 }), "invalid"],
    ["500", async () => new Response("{}", { status: 500 }), "http_error"],
  ])("%s: 前の内容は残り、失敗の種類と、最後に取り込めた時刻が残る", async (_n, impl, kind) => {
    await connect();
    const okAt = (await store.getImportRow())?.fetchedAt;
    expect(okAt).toBeTruthy();
    fetchMock.mockImplementation(impl as () => Promise<Response>);
    const r = await m.importNow();
    expect(r?.error).toBeTruthy();
    expect((await store.getMycrmActive())?.snapshot.menus[0].name).toBe("カット");
    const imp = await store.getImportRow();
    expect(imp?.lastError?.kind).toBe(kind);
    expect(imp?.fetchedAt).toBe(okAt);
  });

  it("失敗の文面は決まった文(キーを含まない)。取り込みに成功すると、失敗の記録は消える", async () => {
    await connect();
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    const r = await m.importNow();
    expect(r?.error).toBe("キーが違うか、MyCRM 側で取り消されています。MyCRM の「連携の設定」でキーを確かめてください(URL の間違いでも同じ表示になります)");
    fetchMock.mockImplementation(async () => new Response("{}", { status: 404 }));
    expect((await m.importNow())?.error).toBe("MyCRM 側の連携がオフか、キーがまだ発行されていません(URL の間違いでも同じ表示になります)");
    fetchMock.mockImplementation(async () => ok());
    await m.importNow();
    expect((await store.getImportRow())?.lastError).toBeNull();
  });
});

describe("取り込みを 1 回にまとめる(条件 7)", () => {
  it("公開ページの表示後に同時に来た取り込みは、通信 1 回にまとまる", async () => {
    await connect();
    fetchMock.mockClear();
    const { sql } = await import("drizzle-orm");
    await db.run(sql`UPDATE settings SET value = json_set(value, '$.lastAttemptAt', '2000-01-01T00:00:00.000Z') WHERE key = 'mycrm_import'`);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    fetchMock.mockImplementation(async () => {
      await gate;
      return ok();
    });
    const all = Array.from({ length: 8 }, () => sync.importMycrm({ force: false }));
    await new Promise((r) => setTimeout(r, 50));
    release();
    const results = await Promise.all(all);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r.status === "ok")).toHaveLength(1);
    expect(results.filter((r) => r.status === "skipped")).toHaveLength(7);
  });

  it("「今すぐ取り込む」が同時に押されても 1 回(残りは「取り込み中」)", async () => {
    await connect();
    fetchMock.mockClear();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    fetchMock.mockImplementation(async () => {
      await gate;
      return ok();
    });
    const all = Array.from({ length: 4 }, () => sync.importMycrm({ force: true }));
    await new Promise((r) => setTimeout(r, 50));
    release();
    const results = await Promise.all(all);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r.status === "busy")).toHaveLength(3);
  });

  it("10 分たっていなければ、公開ページの表示後に取り込み直さない。失敗していても同じ(10 分に 1 回だけ試す)", async () => {
    await connect();
    fetchMock.mockClear();
    expect((await sync.importMycrm({ force: false })).status).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
    const { sql } = await import("drizzle-orm");
    await db.run(sql`UPDATE settings SET value = json_set(value, '$.lastAttemptAt', ${new Date(Date.now() - 11 * 60_000).toISOString()}) WHERE key = 'mycrm_import'`);
    fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));
    expect((await sync.importMycrm({ force: false })).status).toBe("failed");
    expect((await sync.importMycrm({ force: false })).status).toBe("skipped");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("取り込んでいる間に解除されたら、結果は捨てる(解除したのに内容が戻らない)", async () => {
    await connect();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    fetchMock.mockImplementation(async () => {
      await gate;
      return ok();
    });
    const p = sync.importMycrm({ force: true });
    await new Promise((r) => setTimeout(r, 50));
    await m.disconnectMycrm();
    release();
    expect((await p).status).toBe("discarded");
    expect(await db.select().from(schema.settings)).toHaveLength(0);
  });
});

describe("接続テスト", () => {
  it("保存前の URL・キーで 1 回だけ問い合わせ、件数を返す。何も保存しない", async () => {
    const r = await m.testMycrm(null, form({ url: URL1, key: KEY }));
    expect(r).toMatchObject({ ok: expect.stringContaining("つながりました"), detail: "店舗情報: なし / メニュー 1 件 / スタッフ 1 人 / プロモーション 1 件 / Web 予約: あり" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await db.select().from(schema.settings)).toHaveLength(0);
  });

  it("失敗は、決まった文で返す(401・404・届かない・形が違う)", async () => {
    const cases: [() => Promise<Response>, string][] = [
      [async () => new Response("{}", { status: 401 }), "キーが違うか"],
      [async () => new Response("{}", { status: 404 }), "MyCRM 側の連携がオフか"],
      [async () => { throw new TypeError("x"); }, "MyCRM に届きませんでした"],
      [async () => ok({ version: 2 }), "読めませんでした"],
    ];
    for (const [impl, text] of cases) {
      fetchMock.mockImplementation(impl);
      const r = await m.testMycrm(null, form({ url: URL1, key: KEY }));
      expect(r?.error).toContain(text);
    }
  });

  it("保存済みの設定のまま(キー空・オン)なら、取り込みとして実行して結果を保存する", async () => {
    await connect();
    fetchMock.mockClear();
    fetchMock.mockImplementation(async () => ok(body({ menus: [] })));
    const r = await m.testMycrm(null, form({ enabled: "on", url: URL1, key: "" }));
    expect(r?.detail).toContain("メニュー 0 件");
    expect((await store.getMycrmActive())?.snapshot.menus).toHaveLength(0);
  });
});

describe("キーを出さない(条件 6)", () => {
  it("キーの全文は、キーの行だけにある。画面の状態・監査ログ・ほかの行・ログ・操作の返事には出ない", async () => {
    const results = [await connect(), await m.testMycrm(null, form({ url: URL1, key: KEY })), await m.importNow()];
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    results.push(await m.importNow());
    fetchMock.mockImplementation(async () => { throw new Error(`boom ${KEY}`); });
    results.push(await m.importNow());
    expect(JSON.stringify(results)).not.toContain(KEY);
    expect(JSON.stringify(results)).not.toContain(KEY.slice(0, -4));
    for (const a of await audits()) expect(JSON.stringify(a)).not.toContain(KEY);
    for (const r of await db.select().from(schema.settings)) {
      if (r.key === "mycrm_key") continue;
      expect(JSON.stringify(r)).not.toContain(KEY);
    }
    expect(await store.getKeyLast4()).toBe(KEY.slice(-4));
    expect(logs.join("\n")).not.toContain(KEY);
    expect(JSON.stringify(await store.getImportRow())).not.toContain(KEY);
    expect(JSON.stringify(await store.getConn())).not.toContain(KEY);
  });

  it("監査ログには事実だけ(接続・スイッチ・URL・キーの変更と、解除)。URL・キーの値は書かない", async () => {
    await connect();
    await connect({ key: KEY2 });
    await m.saveMycrm(null, form({ url: "http://127.0.0.1:4011" }));
    await m.disconnectMycrm();
    const logsDb = await audits();
    expect(logsDb.map((a) => a.action)).toEqual(["settings.mycrm", "settings.mycrm", "settings.mycrm", "settings.mycrm_disconnect"]);
    expect(logsDb[0].details).toEqual({ changed: ["connected", "switch", "key"], enabled: true });
    expect(logsDb[1].details).toEqual({ changed: ["key"], enabled: true });
    expect(logsDb[2].details).toEqual({ changed: ["switch", "url"], enabled: false });
    const all = JSON.stringify(logsDb);
    for (const s of [KEY, KEY2, "localhost", "127.0.0.1", "4010"]) expect(all).not.toContain(s);
  });
});

describe("接続を解除する", () => {
  it("キー・取り込んだ内容・設定を消す", async () => {
    await connect();
    expect(await db.select().from(schema.settings)).toHaveLength(3);
    const r = await m.disconnectMycrm();
    expect(r?.ok).toContain("解除");
    expect(await db.select().from(schema.settings)).toHaveLength(0);
    expect(await store.getMycrmActive()).toBeNull();
    expect(await row("mycrm_key")).toBeUndefined();
  });
});

describe("新しくつなぐときの「MyCRM の中に表示する」", () => {
  it("新しい接続は、画面でオン(既定)にしていればオンで作られる。オフにして保存すればオフ", async () => {
    await connect({ embed: "on" });
    expect((await store.getConn())?.embed).toBe(true);
    await db.delete(schema.settings);
    await connect();
    expect((await store.getConn())?.embed).toBe(false);
  });

  it("すでにつないであるお店は、embed を送っても変わらない(あとからの保存で書き換えない)", async () => {
    await connect();
    expect((await store.getConn())?.embed).toBe(false);
    await m.saveMycrm(null, form({ enabled: "on", url: URL1, key: KEY2, embed: "on" }));
    expect((await store.getConn())?.embed).toBe(false);
    await m.setMycrmEmbed(true);
    await m.saveMycrm(null, form({ enabled: "on", url: URL1, key: KEY, embed: "" }));
    expect((await store.getConn())?.embed).toBe(true);
  });

  it("つないだ直後の取り込みで、店舗情報も引き継いだと知らせる(MyCRM が店舗情報を送ったとき)", async () => {
    fetchMock.mockImplementation(async () => ok(body({ shop: { name: "テスト店", phone: "", address: "", openMin: 600, closeMin: 1140, closedWeekdays: [2] } })));
    const r = await connect();
    expect(r?.detail).toBe("店舗情報・メニュー 1 件・スタッフ 1 人・プロモーション 1 件を引き継ぎました");
  });
});
