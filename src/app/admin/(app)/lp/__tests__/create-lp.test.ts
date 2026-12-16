// createLp(ページを作る Server Action)のサーバー側の回帰テスト。
// 本物の createLp・見本・保存(一時ファイルの SQLite にマイグレーションを流したもの)を通す。
// 差し替えるのは、ログイン(cookie)・Next.js の再読み込み・redirect だけ
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures } from "@/lp/host/features";
import type { LpAccess } from "@/lp/core/ports";

const access: { value: LpAccess } = vi.hoisted(() => ({ value: { enabled: true, edit: true, publish: true, view: true } }));
const audit = vi.hoisted(() => vi.fn(async () => {}));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/create-lp-${process.pid}-${Date.now()}.db`;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${to};307;` });
  },
}));
vi.mock("@/lp/host/server", () => ({
  lpHost: { auth: { access: async () => access.value, actor: async () => "test" }, audit: { record: audit }, features: lpFeatures, data: { load: async () => ({ menus: [], promotions: [] }) } },
}));

type Mod = { createLp: typeof import("../actions").createLp };
let m: Mod;
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");
let store: typeof import("@/lp/server/store");
let settings: typeof import("@/lp/server/settings");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lp/server/store");
  settings = await import("@/lp/server/settings");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../drizzle") });
  m = await import("../actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  access.value = { enabled: true, edit: true, publish: true, view: true };
  audit.mockClear();
  await db.delete(schema.lpPageVersions);
  await db.delete(schema.lpPages);
  await db.delete(schema.settings);
});

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
/** createLp を呼ぶ。成功すると redirect(例外)で終わるので、移動先を返す */
async function create(o: Record<string, string>): Promise<{ error?: string; redirect?: string }> {
  try {
    const r = await m.createLp(null, form(o));
    return r ?? {};
  } catch (e) {
    const digest = (e as { digest?: string }).digest;
    if (digest?.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
    throw e;
  }
}
const pages = () => store.listLpPages();

describe("createLp(サーバー側)", () => {
  it("見本から作る: ページと sample(指紋)ができ、編集画面へ移る", async () => {
    const r = await create({ title: "トップ", slug: "top", template: "salon-airy" });
    expect(r.redirect).toMatch(/^\/admin\/lp-editor\/\d+\?welcome=template$/);
    const [p] = await pages();
    expect(p.title).toBe("トップ");
    expect(p.draft.sample?.template).toBe("salon-airy");
    expect(Object.keys(p.draft.sample?.hashes ?? {}).length).toBeGreaterThan(5);
    expect(audit).toHaveBeenCalledWith("lp.create", expect.objectContaining({ details: expect.objectContaining({ template: "salon-airy" }) }));
  });

  it("不正な URL 名(日本語・大文字・記号・長すぎる・予約語・空): 作らず、理由を返す", async () => {
    for (const slug of ["メニュー", "A_B", "a b", "-a", "a".repeat(41), "admin", ""]) {
      const r = await create({ title: "x", slug, template: "salon-airy" });
      expect(r.error, `slug=${JSON.stringify(slug)}`).toBeTruthy();
      expect(r.redirect).toBeUndefined();
    }
    expect(await pages()).toHaveLength(0);
  });

  it("存在しない見本の ID: 作らず、理由を返す", async () => {
    const r = await create({ title: "x", slug: "x", template: "no-such-template" });
    expect(r.error).toContain("その見本は使えなくなりました");
    expect(await pages()).toHaveLength(0);
  });

  it("権限なし(編集できない): 作らず、権限がないという理由を返す(例外にしない)", async () => {
    access.value = { enabled: true, edit: false, publish: false, view: false };
    const r = await create({ title: "x", slug: "x", template: "salon-airy" });
    expect(r.error).toBe("LP を編集する権限がありません");
    expect(await pages()).toHaveLength(0);
    expect(audit).not.toHaveBeenCalled();
  });

  it("機能がオフのとき: 作らず、オフという理由を返す", async () => {
    access.value = { enabled: false, edit: false, publish: false, view: false };
    const r = await create({ title: "x", slug: "x" });
    expect(r.error).toBe("LP 作成の機能はオフになっています");
    expect(await pages()).toHaveLength(0);
  });

  it("空の名前(空白だけも)と、長すぎる名前: 作らない", async () => {
    expect((await create({ title: "", slug: "a", template: "salon-airy" })).error).toContain("名前を入力してください");
    expect((await create({ title: "   ", slug: "a" })).error).toContain("名前を入力してください");
    expect((await create({ title: "あ".repeat(61), slug: "a" })).error).toContain("60 文字以内");
    expect(await pages()).toHaveLength(0);
  });

  it("URL 名が重複: 作らず、使われているという理由を返す", async () => {
    expect((await create({ title: "1", slug: "menu" })).redirect).toBeTruthy();
    const r = await create({ title: "2", slug: "menu", template: "salon-airy" });
    expect(r.error).toContain("すでに使われています");
    expect(await pages()).toHaveLength(1);
  });

  it("home=1: ホームが無ければホームにする。すでにホームがあれば、上書きしない", async () => {
    await create({ title: "ホーム", slug: "top", template: "salon-airy", home: "1" });
    expect((await pages()).filter((p) => p.isHome).map((p) => p.slug)).toEqual(["top"]);
    await create({ title: "ふたつめ", slug: "second", template: "salon-pop", home: "1" });
    const all = await pages();
    expect(all).toHaveLength(2);
    expect(all.filter((p) => p.isHome).map((p) => p.slug)).toEqual(["top"]);
  });

  it("公開の権限が無い人は、home=1 でもホームにしない", async () => {
    access.value = { enabled: true, edit: true, publish: false, view: true };
    await create({ title: "ホーム", slug: "top", home: "1", businessKind: "飲食店" });
    expect((await pages()).filter((p) => p.isHome)).toHaveLength(0);
    expect((await settings.getLpSettings()).businessKind).toBe("");
  });

  it("businessKind: 空のときだけ入れる。設定済みの業種は上書きしない", async () => {
    await create({ title: "a", slug: "a", template: "restaurant-mono", businessKind: "飲食店" });
    expect((await settings.getLpSettings()).businessKind).toBe("飲食店");
    await create({ title: "b", slug: "b", template: "salon-airy", businessKind: "美容室・サロン" });
    expect((await settings.getLpSettings()).businessKind).toBe("飲食店");
  });

  it("知らない業種の名前は、設定に入れない", async () => {
    await create({ title: "a", slug: "a", businessKind: "なんでも屋" });
    expect((await settings.getLpSettings()).businessKind).toBe("");
  });

  it("見本なし(基本の形): sample は付かず、welcome の印も付かない", async () => {
    const r = await create({ title: "基本", slug: "basic" });
    expect(r.redirect).toMatch(/^\/admin\/lp-editor\/\d+$/);
    const [p] = await pages();
    expect(p.draft.sample).toBeUndefined();
  });
});
