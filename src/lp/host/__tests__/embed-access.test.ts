// MyCRM の枠から入った人(via = embed)の LP の権限。許可は Godmode が連携の設定で決める 2 つだけ。共通パスワードのスタッフ(via = session)には効かない。
// 本物の保存(一時ファイルの SQLite)を通す。毎回いまの設定を読む
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/embed-access-${process.pid}-${Date.now()}.db`;
});
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), updateTag: vi.fn(), unstable_cache: <T,>(fn: T) => fn }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const session = vi.hoisted(() => ({ value: null as { role: string; via: string } | null }));
vi.mock("@/lib/session", async (orig) => ({ ...(await orig<typeof import("@/lib/session")>()), readSession: async () => session.value }));

let lpHost: typeof import("../server").lpHost;
let store: typeof import("@/lib/mycrm/store");
let db: typeof import("@/db/client").db;

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  store = await import("@/lib/mycrm/store");
  ({ lpHost } = await import("../server"));
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});

const KEY = "mycrm_EMBEDKEY0123456789abcdef";
const connect = (o: { enabled?: boolean; embed?: boolean; embedEdit?: boolean; embedPublish?: boolean }) =>
  store.saveSettings({ enabled: o.enabled ?? true, url: "http://localhost:4020", key: KEY, embed: o.embed ?? true, embedEdit: o.embedEdit, embedPublish: o.embedPublish });
const as = (via: "embed" | "session") => void (session.value = { role: "staff", via });

beforeEach(async () => {
  await store.deleteAll();
  as("embed");
});

describe("枠から入った人の LP の権限", () => {
  it("新しい接続の既定: 編集できる・公開はできない(下書きまで)", async () => {
    await connect({ embedEdit: true });
    expect(await lpHost.auth.access()).toMatchObject({ edit: true, publish: false, view: true });
  });
  it("許可の値が無い既存の接続は、どちらもオフ(黙って広げない)", async () => {
    await connect({});
    expect(await lpHost.auth.access()).toMatchObject({ edit: false, publish: false, view: false });
  });
  it("公開を許可すると公開できる。毎回いまの設定を読む(オフにしたらすぐ効く)", async () => {
    await connect({ embedEdit: true, embedPublish: true });
    expect(await lpHost.auth.access()).toMatchObject({ edit: true, publish: true });
    await store.setEmbedGrant("publish", false);
    expect(await lpHost.auth.access()).toMatchObject({ edit: true, publish: false });
  });
  it("「中に表示する」オフ・連携オフ・解除のときは効かない", async () => {
    await connect({ embedEdit: true, embedPublish: true, embed: false });
    expect(await lpHost.auth.access()).toMatchObject({ edit: false, publish: false });
    await connect({ embedEdit: true, embedPublish: true, enabled: false });
    expect(await lpHost.auth.access()).toMatchObject({ edit: false, publish: false });
    await store.deleteAll();
    expect(await lpHost.auth.access()).toMatchObject({ edit: false, publish: false });
  });
  it("共通パスワードのスタッフ(via = session)には効かない", async () => {
    await connect({ embedEdit: true, embedPublish: true });
    as("session");
    expect(await lpHost.auth.access()).toMatchObject({ edit: false, publish: false, view: false });
  });
  it("接続を保存し直しても、許可は変わらない(接続の設定の保存では触らない)", async () => {
    await connect({ embedEdit: true, embedPublish: true });
    await store.saveSettings({ enabled: true, url: "http://localhost:4020", embed: true });
    expect(await lpHost.auth.access()).toMatchObject({ edit: true, publish: true });
  });
});
