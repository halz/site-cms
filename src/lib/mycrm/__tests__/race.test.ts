// 設定を変える前に始まった取り込みが、変えたあとに何も書けないこと(印・結果・行の作り直し)。変えたあとは、必ず新しい取り込みを始められること。
// 設定の保存は、全部入るか全部入らないか。キーの保存が DB で失敗しても、キーの全文はどこにも出ない。
// 本物の保存(一時ファイルの SQLite にマイグレーションを流したもの)を通す。差し替えるのは、ログイン・Next.js の再読み込み・通信(fetch)と、
// 「取り込みの途中で止める」ための getKey の一時停止だけ。MyCRM の本物には通信しない
import { rmSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => ({ pause: null as null | (() => Promise<void>) }));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/mycrm-race-${process.pid}-${Date.now()}.db`;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lp/public", () => ({ invalidateLpInAction: () => {} }));
vi.mock("@/lib/auth", () => ({ requireGod: async () => {} }));
// 「設定を読んだあと・印を付ける前」の取り込みを作るため、キーを読む所で 1 回だけ止める
vi.mock("@/lib/mycrm/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mycrm/store")>();
  return {
    ...actual,
    getKey: async () => {
      const key = await actual.getKey();
      const p = gate.pause;
      gate.pause = null;
      if (p) await p();
      return key;
    },
  };
});

const fresh = () => `mycrm_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
const KEY = fresh();
const KEY2 = fresh();
const URL_A = "http://localhost:4101";
const URL_B = "http://localhost:4102";
const snap = (name: string) => ({
  version: 1,
  generatedAt: "2026-01-01T00:00:00.000Z",
  menus: [{ id: 1, name, category: "cut", price: 4000, durationMin: 60, description: null }],
  staff: [],
  promotions: [],
  booking: { enabled: false, url: "" },
});
const ok = (name: string) => new Response(JSON.stringify(snap(name)), { status: 200, headers: { "content-type": "application/json" } });
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const logs: string[] = [];

let m: typeof import("@/app/admin/(app)/settings/mycrm/actions");
let store: typeof import("@/lib/mycrm/store");
let sync: typeof import("@/lib/mycrm/sync");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lib/mycrm/store");
  sync = await import("@/lib/mycrm/sync");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  m = await import("@/app/admin/(app)/settings/mycrm/actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  gate.pause = null;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ok("新しい"));
  vi.stubGlobal("fetch", fetchMock);
  logs.length = 0;
  for (const k of ["log", "warn", "error", "info", "debug"] as const) vi.spyOn(console, k).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));
  await db.run(sql`DROP TRIGGER IF EXISTS fail_key_insert`);
  await db.run(sql`DROP TRIGGER IF EXISTS fail_key_update`);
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
const save = (o: Record<string, string> = {}) => m.saveMycrm(null, form({ enabled: "on", url: URL_A, key: "", ...o }));
const row = async (key: string) => (await db.select().from(schema.settings)).find((r) => r.key === key)?.value as Record<string, unknown> | undefined;

/** 古い取り込みを、「設定とキーを読んだあと・印を付ける前」で止める。戻り値の release() で再開する */
async function startStaleImport() {
  let reached!: () => void;
  let release!: () => void;
  const atPause = new Promise<void>((r) => (reached = r));
  const wait = new Promise<void>((r) => (release = r));
  gate.pause = async () => {
    reached();
    await wait;
  };
  fetchMock.mockImplementation(async () => ok("古い"));
  const done = sync.importMycrm({ force: true });
  await atPause;
  fetchMock.mockImplementation(async () => ok("新しい"));
  return { release, done };
}

async function connect() {
  expect((await save({ key: KEY }))?.ok).toContain("取り込みました");
  fetchMock.mockClear();
}

describe("設定を読んだあと・印を付ける前に設定が変わった、古い取り込み", () => {
  it("URL が変わった: 古い宛先の行を作り直せない・結果を書けない・通信しない。新しい宛先の取り込みは、すぐ始められる", async () => {
    await connect();
    const stale = await startStaleImport();
    const r = await save({ url: URL_B });
    expect(r?.ok).toContain("取り込みました");
    fetchMock.mockClear();
    stale.release();
    expect((await stale.done).status).toBe("discarded");
    expect(fetchMock).not.toHaveBeenCalled(); // 古い取り込みは通信もしない
    expect((await store.getConn())?.url).toBe(URL_B);
    expect((await store.getImportRow())?.origin).toBe(URL_B); // 古い宛先の行は作り直されていない
    expect((await store.getMycrmActive())?.snapshot.menus[0].name).toBe("新しい");
    // 新しい取り込みは「取り込み中」のままにならず、強制でも通常でも始められる
    expect((await sync.importMycrm({ force: true })).status).toBe("ok");
    expect((await m.importNow())?.ok).toContain("取り込みました");
  });

  it("URL が変わり、新しい宛先の取り込みがまだ始まっていなくても、古い取り込みは何も書けず、新しい取り込みは始められる", async () => {
    await connect();
    const stale = await startStaleImport();
    // 保存だけして、保存のあとの取り込みはしない(スイッチをオフにして保存 → URL を変える)
    await save({ enabled: "", url: URL_B });
    stale.release();
    expect((await stale.done).status).toBe("discarded");
    expect(await row("mycrm_import")).toBeUndefined(); // 古い宛先の行は、どの形でも作られない
    await save({ url: URL_B }); // オンに戻す → 取り込める
    expect((await store.getImportRow())?.origin).toBe(URL_B);
    expect((await store.getMycrmActive())?.snapshot.menus[0].name).toBe("新しい");
  });

  it("キーが変わった: 古いキーで取り込んだ結果は、成功として保存されない", async () => {
    await connect();
    const stale = await startStaleImport();
    await save({ key: KEY2 });
    stale.release();
    expect((await stale.done).status).toBe("discarded");
    expect((await store.getMycrmActive())?.snapshot.menus[0].name).toBe("新しい");
    expect((await store.getImportRow())?.lastError).toBeNull();
  });

  it("接続が解除された: 解除で消した行は、戻らない", async () => {
    await connect();
    const stale = await startStaleImport();
    await m.disconnectMycrm();
    stale.release();
    expect((await stale.done).status).toBe("discarded");
    expect(await db.select().from(schema.settings)).toHaveLength(0);
    expect(await store.getMycrmActive()).toBeNull();
  });

  it("スイッチがオフにされた: 何も書かない。オンに戻したら、また取り込める", async () => {
    await connect();
    const stale = await startStaleImport();
    await save({ enabled: "" });
    stale.release();
    expect((await stale.done).status).toBe("discarded");
    expect(await store.getMycrmActive()).toBeNull();
    expect((await store.getImportRow())?.syncId).toBeNull();
    expect((await save())?.ok).toContain("取り込みました");
    expect((await sync.importMycrm({ force: true })).status).toBe("ok");
  });

  it("キーの変更のあと、同じ URL・同じキーを入れ直しても、古い取り込みは戻って来られない(世代は戻らない)", async () => {
    await connect();
    const stale = await startStaleImport();
    await save({ key: KEY2 });
    await save({ key: KEY }); // キーを元に戻す
    stale.release();
    expect((await stale.done).status).toBe("discarded");
  });
});

describe("印を付けたあと(通信中)に設定が変わった取り込み", () => {
  it.each([
    ["URL", () => save({ url: URL_B })],
    ["キー", () => save({ key: KEY2 })],
    ["スイッチのオフ", () => save({ enabled: "" })],
    ["解除", () => m.disconnectMycrm()],
  ])("%s が変わったら、結果も失敗も書けない", async (_n, change) => {
    await connect();
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    fetchMock.mockImplementation(async () => {
      await hold;
      return ok("古い");
    });
    const p = sync.importMycrm({ force: true });
    await new Promise((r) => setTimeout(r, 50));
    fetchMock.mockImplementation(async () => ok("新しい"));
    await change();
    release();
    expect((await p).status).toBe("discarded");
    const imp = await store.getImportRow();
    expect(imp?.data?.menus[0]?.name ?? "新しい").toBe("新しい");
    expect(imp?.lastError ?? null).toBeNull();
  });
});

describe("DB の条件(別のサーバーから来ても同じ)", () => {
  it("読んだ設定(URL・世代)がいまと違う印の取り込みは、印も行も作れない。同じなら 1 回だけ付く", async () => {
    await connect();
    const conn = await store.getConn();
    expect(conn?.gen).toBeTruthy();
    await save({ url: URL_B }); // 設定が変わる(世代が新しくなる)
    expect(await store.claimImport({ url: URL_A, gen: conn!.gen }, true)).toBeNull(); // 古い URL・古い世代
    expect(await store.claimImport({ url: URL_B, gen: conn!.gen }, true)).toBeNull(); // 新しい URL でも古い世代
    expect((await store.getImportRow())?.origin).toBe(URL_B);
    const now = await store.getConn();
    expect(now?.gen).not.toBe(conn?.gen);
    const t = await store.claimImport({ url: URL_B, gen: now!.gen }, true);
    expect(t).not.toBeNull();
    expect(await store.claimImport({ url: URL_B, gen: now!.gen }, true)).toBeNull(); // 同時に 2 つ目は付かない
  });

  it("スイッチがオフ・解除のあとは、どの世代でも印も行も作れない", async () => {
    await connect();
    const conn = await store.getConn();
    await save({ enabled: "" });
    expect(await store.claimImport({ url: URL_A, gen: (await store.getConn())!.gen }, true)).toBeNull();
    await m.disconnectMycrm();
    expect(await store.claimImport({ url: URL_A, gen: conn!.gen }, true)).toBeNull();
    expect(await db.select().from(schema.settings)).toHaveLength(0);
  });

  it("いまの URL と違う宛先の行が残っていても、置き換えて取り込める(ずっと「取り込み中」にならない)", async () => {
    await connect();
    // 古い宛先の行が、取り込み中の印つきで残った状態を作る
    await db.run(sql`UPDATE settings SET value = json_set(value, '$.origin', ${URL_B}, '$.syncId', 'left-over', '$.syncStartedAt', ${new Date().toISOString()}) WHERE key = 'mycrm_import'`);
    expect((await sync.importMycrm({ force: false })).status).toBe("ok"); // 通常の取り込みでも、新しい扱い
    expect((await store.getImportRow())?.origin).toBe(URL_A);
    await db.run(sql`UPDATE settings SET value = json_set(value, '$.origin', ${URL_B}, '$.syncId', 'left-over', '$.syncStartedAt', ${new Date().toISOString()}) WHERE key = 'mycrm_import'`);
    expect((await m.importNow())?.ok).toContain("取り込みました");
    expect((await store.getImportRow())?.origin).toBe(URL_A);
  });
});

describe("設定の保存は、全部入るか全部入らないか(キーの全文を出さない)", () => {
  const failKeyWrites = async () => {
    await db.run(sql`CREATE TRIGGER fail_key_insert BEFORE INSERT ON settings WHEN NEW.key = 'mycrm_key' BEGIN SELECT RAISE(ABORT, 'simulated disk error'); END`);
    await db.run(sql`CREATE TRIGGER fail_key_update BEFORE UPDATE ON settings WHEN NEW.key = 'mycrm_key' BEGIN SELECT RAISE(ABORT, 'simulated disk error'); END`);
  };

  it("キーの行の保存だけが失敗したら、URL・スイッチも前のまま。戻り値は決まった文で、キーの全文は戻り値・例外・ログのどこにも無い", async () => {
    await connect();
    const auditsBefore = (await audits()).length;
    const before = { conn: await row("mycrm"), key: await row("mycrm_key"), imp: JSON.stringify(await row("mycrm_import")) };
    await failKeyWrites();
    const newKey = fresh();
    let result: Awaited<ReturnType<typeof m.saveMycrm>> | undefined;
    let thrown: unknown;
    try {
      result = await save({ url: URL_B, key: newKey });
    } catch (e) {
      thrown = e; // 本文は出さない(キーの全文が入りうる)。下は真偽だけを見る
    }
    expect(thrown === undefined).toBe(true);
    expect(result).toEqual({ error: "保存できませんでした。もう一度試してください" });
    const leaked = [JSON.stringify(result), logs.join("\n"), JSON.stringify(await audits())];
    expect(leaked.some((t) => t.includes(newKey))).toBe(false);
    // 全部入らない: 設定もキーも取り込みの行も、前のまま
    expect(await row("mycrm")).toEqual(before.conn);
    expect(await row("mycrm_key")).toEqual(before.key);
    expect(JSON.stringify(await row("mycrm_import"))).toBe(before.imp);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await audits()).toHaveLength(auditsBefore); // 失敗した保存は、記録にも残らない
  });

  it("保存の関数が投げる例外にも、キーの全文は無い(message・cause・stack・JSON)。決まった文のエラー", async () => {
    await connect();
    await failKeyWrites();
    const newKey = fresh();
    let err: unknown;
    try {
      await store.saveSettings({ enabled: true, url: URL_A, key: newKey });
    } catch (e) {
      err = e;
    }
    expect(err instanceof store.MycrmSaveError).toBe(true);
    const e = err as Error & { cause?: unknown };
    expect(e.message).toBe(store.SAVE_FAILED_MESSAGE);
    expect(e.cause).toBeUndefined();
    const texts = [e.message, e.stack ?? "", String(e.cause ?? ""), JSON.stringify(e, Object.getOwnPropertyNames(e)), logs.join("\n")];
    expect(texts.some((t) => t.includes(newKey))).toBe(false);
  });

  it("失敗のあとでも、次の保存・取り込みはできる(ずっと失敗・ずっと取り込み中にならない)", async () => {
    await connect();
    await failKeyWrites();
    await save({ url: URL_B, key: fresh() });
    await db.run(sql`DROP TRIGGER fail_key_insert`);
    await db.run(sql`DROP TRIGGER fail_key_update`);
    expect((await save({ url: URL_B, key: KEY2 }))?.ok).toContain("取り込みました");
    expect((await sync.importMycrm({ force: true })).status).toBe("ok");
  });
});

const audits = () => db.select().from(schema.auditLogs);
