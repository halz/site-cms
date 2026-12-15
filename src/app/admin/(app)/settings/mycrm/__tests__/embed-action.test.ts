// 「MyCRM の中に表示する」のスイッチ(Server Action)のテスト。本物の保存(一時ファイルの SQLite)を通す。差し替えるのは、ログイン・再読み込み・通信(fetch)・LP の読み出しだけ
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const god = vi.hoisted(() => ({ value: true }));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/mycrm-embed-action-${process.pid}-${Date.now()}.db`;
});
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lp/public", () => ({
  invalidateLpInAction: () => {},
  listLpPageBriefs: async () => [],
  getLpSettings: async () => ({ enabled: true, adminOrigin: "http://localhost:3000" }),
  lpHosts: () => [],
  rememberAdminOrigin: async () => {},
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
const audits = () => db.select().from(schema.auditLogs);

describe("setMycrmEmbed", () => {
  it("Godmode だけ", async () => {
    await connect();
    god.value = false;
    await expect(setEmbed(true)).rejects.toThrow("Godmode");
    expect((await store.getConn())?.embed).toBe(false);
  });
  it("つないでいない・連携オフ・キー無しでは、変えられない", async () => {
    expect((await setEmbed(true)).error).toContain("先に");
    await store.saveSettings({ enabled: true, url: URL1 });
    expect((await setEmbed(true)).error).toContain("先に");
    await m.saveMycrm(null, form({ url: URL1 }));
    expect((await setEmbed(true)).error).toContain("先に");
    expect(await store.getConn()).toMatchObject({ embed: false });
  });
  it("既定はオフ。オンにすると保存され、MyCRM へ状態(embed: true)が送り直される。オフに戻すと false が送られる", async () => {
    await connect();
    expect((await store.getConn())?.embed).toBe(false);
    expect(puts.at(-1)?.body.embed).toBe(false); // 接続のときの取り込みの通知
    const n = puts.length;
    const on = await setEmbed(true);
    expect(on.ok).toContain("オンにしました");
    expect(on.ok).not.toContain("まだ届いていません");
    expect(puts).toHaveLength(n + 1);
    expect(puts.at(-1)?.body.embed).toBe(true);
    expect(puts.at(-1)?.auth).toBe(`Bearer ${KEY}`);
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe(`frame-ancestors 'self' ${URL1}`);
    expect((await setEmbed(true)).ok).toBe("変更はありません");
    expect(puts).toHaveLength(n + 1);
    const off = await setEmbed(false);
    expect(off.ok).toContain("オフにしました");
    expect(puts.at(-1)?.body.embed).toBe(false);
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe("frame-ancestors 'self'");
  });
  it("MyCRM へ送れなくても、設定は保存される(そのことが画面に出る)", async () => {
    await connect();
    statusReply = 404;
    const r = await setEmbed(true);
    expect(r.error).toBeUndefined();
    expect(r.ok).toContain("まだ届いていません");
    expect((await store.getConn())?.embed).toBe(true);
    fetchMock.mockImplementation(async () => {
      throw new TypeError("fetch failed");
    });
    expect((await setEmbed(false)).ok).toContain("まだ届いていません");
    expect((await store.getConn())?.embed).toBe(false);
  });
  it("あとの取り込みでも、いまのスイッチの値が送られる", async () => {
    await connect();
    await setEmbed(true);
    await m.importNow();
    expect(puts.at(-1)?.body.embed).toBe(true);
  });
  it("監査ログには、オン・オフの事実だけ。キーは入らない。接続を解除するとスイッチも消える", async () => {
    await connect();
    await setEmbed(true);
    await setEmbed(false);
    const a = (await audits()).filter((r) => r.action === "settings.mycrm_embed");
    expect(a.map((r) => r.details)).toEqual([{ embed: true }, { embed: false }]);
    expect(JSON.stringify(await audits())).not.toContain(KEY);
    await setEmbed(true);
    await m.disconnectMycrm();
    expect(await store.getConn()).toBeNull();
    expect(embed.frameAncestorsValue(await embed.getEmbedState())).toBe("frame-ancestors 'self'");
    expect(logs.join("\n")).not.toContain(KEY);
  });
});
