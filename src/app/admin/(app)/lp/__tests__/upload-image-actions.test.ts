// 画面の上の写真の差し替え・ギャラリーへの追加が通る保存(uploadImage)の、大きさの上限を、本物の Server Action・一時ファイルの SQLite で固定する。
// ブラウザで縮小したあとの大きさが 2MB を超えたときは、理由を返し、何も保存しない(画面は、赤い帯と「もう一度」を出し、元の写真に戻す)
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures } from "@/lp/host/features";
import type { LpAccess } from "@/lp/core/ports";
import { LP_IMAGE_MAX_BYTES, starterDoc } from "@/lp/core/doc";

const access: { value: LpAccess } = vi.hoisted(() => ({ value: { enabled: true, edit: true, publish: true, view: true } }));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/upload-image-actions-${process.pid}-${Date.now()}.db`;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lp/server/origin", () => ({ rememberAdminOrigin: async () => {} }));
vi.mock("@/lp/host/server", () => ({
  lpHost: { auth: { access: async () => access.value, actor: async () => "test" }, audit: { record: async () => {} }, features: lpFeatures },
}));

let editorActions: typeof import("@/lp/editor/actions");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");
let store: typeof import("@/lp/server/store");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lp/server/store");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../drizzle") });
  editorActions = await import("@/lp/editor/actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  access.value = { enabled: true, edit: true, publish: true, view: true };
  await db.delete(schema.lpPageVersions);
  await db.delete(schema.lpAssets);
  await db.delete(schema.lpPages);
});

/** JPEG の先頭(FF D8 FF)から始まる n バイト */
const jpegForm = (n: number) => {
  const b = new Uint8Array(n);
  b.set([0xff, 0xd8, 0xff]);
  const fd = new FormData();
  fd.append("file", new File([b], "photo.jpg", { type: "image/jpeg" }));
  return fd;
};
const newPage = () => store.createLpPage({ title: "写真", slug: "photo", draft: starterDoc() });

describe("uploadImage の大きさの上限(縮小後 2MB)", () => {
  it("2MB を 1 バイトでも超えたら、理由を返して何も保存しない(画面は、失敗として扱い、元の写真に戻す)", async () => {
    const id = await newPage();
    const r = await editorActions.uploadImage(id, jpegForm(LP_IMAGE_MAX_BYTES + 1));
    expect(r).toEqual({ error: "写真が大きすぎます（2MB まで）" });
    expect(await store.countLpAssets(id)).toBe(0);
  });

  it("ちょうど 2MB は保存できて、写真の URL を返す", async () => {
    const id = await newPage();
    const r = await editorActions.uploadImage(id, jpegForm(LP_IMAGE_MAX_BYTES));
    expect(r).toMatchObject({ ok: true, url: expect.stringMatching(/^\/site-assets\/[a-f0-9]{32}$/) });
    expect(await store.countLpAssets(id)).toBe(1);
  });

  it("編集の権限が無い人は保存できない(理由を返す)", async () => {
    const id = await newPage();
    access.value = { enabled: true, edit: false, publish: false, view: true };
    expect(await editorActions.uploadImage(id, jpegForm(100))).toEqual({ error: "LP を編集する権限がありません" });
    expect(await store.countLpAssets(id)).toBe(0);
  });
});
