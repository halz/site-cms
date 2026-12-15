// 公開ページが 0 件のお店でも「MyCRM の中に表示する」が開けるように、管理画面の URL を覚えるテスト。本物の保存(一時ファイルの SQLite)を通す。差し替えるのは、ログイン・再読み込み・通信(fetch)・LP の読み出し・「いまの管理画面の URL」だけ
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const god = vi.hoisted(() => ({ value: true }));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/mycrm-remember-admin-${process.pid}-${Date.now()}.db`;
});
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {} }));
// 公開ページは 0 件。LP の設定の adminOrigin は、最初は空(いままで公開したことが無い)
const lp = vi.hoisted(() => ({ adminOrigin: null as string | null, current: "http://localhost:3000" as string | null, remembered: 0, fail: false }));
vi.mock("@/lp/public", () => ({
  invalidateLpInAction: () => {},
  listLpPageBriefs: async () => [],
  getLpSettings: async () => ({ enabled: true, adminOrigin: lp.adminOrigin }),
  lpHosts: () => [],
  // 本物の rememberAdminOrigin と同じ決まり: いまの管理画面の URL(LP の独自ドメインからなら null)を覚える
  rememberAdminOrigin: async () => {
    lp.remembered++;
    if (lp.fail) throw new Error("保存できません");
    if (lp.current) lp.adminOrigin = lp.current;
  },
}));
vi.mock("@/lib/auth", () => ({
  requireGod: async () => {
    if (!god.value) throw new Error("この操作はオーナー（Godmode）だけができます");
  },
}));

const KEY = "mycrm_SECRETKEY0123456789abcdef";
const URL1 = "http://localhost:4010";
const siteData = { version: 1, menus: [], staff: [], promotions: [], booking: { enabled: false } };

const puts: { body: Record<string, unknown>; auth: string }[] = [];
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const logs: string[] = [];
let statusReply = 200;

let m: typeof import("../actions");
let store: typeof import("@/lib/mycrm/store");
let embed: typeof import("@/lib/mycrm/embed");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lib/mycrm/store");
  embed = await import("@/lib/mycrm/embed");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../../drizzle") });
  m = await import("../actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  god.value = true;
  statusReply = 200;
  lp.adminOrigin = null;
  lp.current = "http://localhost:3000";
  lp.remembered = 0;
  lp.fail = false;
  puts.length = 0;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    if (String(url).endsWith("/site-status")) {
      puts.push({ body: JSON.parse(String(init.body)), auth: String((init.headers as Record<string, string>).Authorization) });
      return new Response('{"ok":true}', { status: statusReply, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify(siteData), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  logs.length = 0;
  for (const k of ["log", "warn", "error", "info", "debug"] as const) vi.spyOn(console, k).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));
  await db.delete(schema.settings);
  await db.delete(schema.auditLogs);
  embed.invalidateEmbedState();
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
const connect = () => m.saveMycrm(null, form({ enabled: "on", url: URL1, key: KEY }));
const setEmbed = async (on: boolean): Promise<{ error?: string; ok?: string; detail?: string }> => (await m.setMycrmEmbed(on)) ?? {};
const ADMIN = "http://localhost:3000";

describe("公開ページが 0 件でも、管理画面の URL が MyCRM に届く", () => {
  it("「MyCRM の中に表示する」をオンにするだけで、同じ呼び出しの状態に adminUrl が載る", async () => {
    await connect();
    lp.adminOrigin = null; // 接続のときの記憶を消して、スイッチだけで届くことを確かめる
    const n = puts.length;
    const r = await setEmbed(true);
    expect(r.ok).toContain("オンにしました");
    expect(puts).toHaveLength(n + 1);
    expect(puts.at(-1)?.body.embed).toBe(true);
    expect(puts.at(-1)?.body.adminUrl).toBe(ADMIN);
    expect(puts.at(-1)?.body.pagesTotal).toBe(0);
  });

  it("「今すぐ取り込む」でも、adminUrl が載る(公開ページ 0 件)", async () => {
    await connect();
    await setEmbed(true);
    lp.adminOrigin = null;
    const n = puts.length;
    const r = await m.importNow();
    expect(r?.ok).toContain("取り込みました");
    expect(puts.length).toBeGreaterThan(n);
    expect(puts.at(-1)?.body.adminUrl).toBe(ADMIN);
    expect(puts.at(-1)?.body.embed).toBe(true);
  });

  it("保存して取り込むときも、adminUrl が載る", async () => {
    const r = await connect();
    expect(r?.ok).toContain("取り込みました");
    expect(puts.at(-1)?.body.adminUrl).toBe(ADMIN);
  });

  it("LP の独自ドメインから開いたときは、覚えない(これまでの決まりのまま)", async () => {
    await connect();
    lp.adminOrigin = null;
    lp.current = null;
    await setEmbed(true);
    expect(lp.remembered).toBeGreaterThan(0);
    expect(puts.at(-1)?.body.adminUrl).toBeNull();
  });

  it("オフにするときは、覚え直さない", async () => {
    await connect();
    await setEmbed(true);
    const before = lp.remembered;
    await setEmbed(false);
    expect(lp.remembered).toBe(before);
  });

  it("覚えるのに失敗しても、もとの操作は失敗しない(スイッチは保存され、取り込みも進む)", async () => {
    await connect();
    lp.adminOrigin = null;
    lp.fail = true;
    const on = await setEmbed(true);
    expect(on.error).toBeUndefined();
    expect(on.ok).toContain("オンにしました");
    expect((await store.getConn())?.embed).toBe(true);
    expect(puts.at(-1)?.body.embed).toBe(true);
    const imp = await m.importNow();
    expect(imp?.error).toBeUndefined();
    expect(imp?.ok).toContain("取り込みました");
    expect(logs.join("\n")).not.toContain(KEY);
  });
});
