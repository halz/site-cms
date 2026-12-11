// 「検索と AI への表示」の保存(saveLpSeoSettings)を、本物の Server Action・一時ファイルの SQLite で固定する。
//  ・公開できない人は保存できない(画面を開けるだけの人も。画面の無効表示をすり抜けた送信でも守る)
//  ・長さ・所有確認コードの形は、保存する側で検査し直す(タグを貼ったら、コードだけを取り出す)
//  ・シェアの画像: 選ぶ・外す。画像でないものは受け付けない
//  ・操作の記録には、変えた項目の名前だけ(所有確認コードの値は残さない)
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures } from "@/lp/host/features";
import type { LpAccess } from "@/lp/core/ports";

const access: { value: LpAccess } = vi.hoisted(() => ({ value: { enabled: true, edit: true, publish: true, view: true } }));
const records: { action: string; details: unknown }[] = vi.hoisted(() => []);
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/seo-actions-${process.pid}-${Date.now()}.db`;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lp/host/server", () => ({
  lpHost: {
    auth: { access: async () => access.value, actor: async () => "test" },
    audit: { record: async (action: string, o: { details: unknown }) => void records.push({ action, details: o.details }) },
    features: lpFeatures,
  },
}));

let seoActions: typeof import("@/lp/editor/seo-actions");
let settings: typeof import("@/lp/server/settings");
let shareImage: typeof import("@/lp/server/share-image");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  seoActions = await import("@/lp/editor/seo-actions");
  settings = await import("@/lp/server/settings");
  shareImage = await import("@/lp/server/share-image");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  access.value = { enabled: true, edit: true, publish: true, view: true };
  records.length = 0;
  await db.delete(schema.settings);
});

const form = (o: Record<string, string | File>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
/** 1×1 の PNG */
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

describe("saveLpSeoSettings", () => {
  it("公開できない人は保存できない(編集だけ・見るだけ・LP がオフ)。何も変わらず、記録も残らない", async () => {
    for (const a of [
      { enabled: true, edit: true, publish: false, view: true },
      { enabled: true, edit: false, publish: false, view: false },
      { enabled: false, edit: false, publish: false, view: false },
    ]) {
      access.value = a;
      const r = await seoActions.saveLpSeoSettings(null, form({ siteName: "書き換え", indexable: "off" }));
      expect(r?.error).toBeTruthy();
      expect(r?.ok).toBeUndefined();
    }
    const s = await settings.getLpSettings();
    expect(s.siteName).toBe("");
    expect(s.indexable).toBe(true);
    expect(records).toEqual([]);
  });

  it("保存できる。送られなかったスイッチは、いまの値のまま。種類が業種から決まる種類のままなら、決めていないとして保存する", async () => {
    await settings.saveLpSettings({ ...(await settings.getLpSettings()), businessKind: "美容室", aiTraining: true });
    const r = await seoActions.saveLpSeoSettings(null, form({ schemaType: "BeautySalon", siteName: "  週末   の美容室 ", siteDescription: "説明です", indexable: "on" }));
    expect(r?.ok).toBe("保存しました");
    const s = await settings.getLpSettings();
    expect(s.siteName).toBe("週末 の美容室");
    expect(s.siteDescription).toBe("説明です");
    expect(s.schemaType).toBe("");
    expect(s.aiTraining).toBe(true); // 送られなかったので、そのまま
    expect(s.indexNowKey).toMatch(/^[0-9a-f]{32}$/);
    const key = s.indexNowKey;
    await seoActions.saveLpSeoSettings(null, form({ schemaType: "HairSalon" }));
    const s2 = await settings.getLpSettings();
    expect(s2.schemaType).toBe("HairSalon");
    expect(s2.indexNowKey).toBe(key); // キーは変わらない
    expect(s2.businessKind).toBe("美容室"); // 別の設定は壊さない
  });

  it("長さの上限は保存する側でも守る(文字数は、𠮷 のような 2 つ分の文字も 1 文字で数える)", async () => {
    expect((await seoActions.saveLpSeoSettings(null, form({ siteName: "あ".repeat(41) })))?.error).toContain("40");
    expect((await seoActions.saveLpSeoSettings(null, form({ siteName: "𠮷".repeat(40) })))?.error).toBeUndefined();
    expect((await seoActions.saveLpSeoSettings(null, form({ siteDescription: "あ".repeat(121) })))?.error).toContain("120");
    expect((await settings.getLpSettings()).siteDescription).toBe("");
  });

  it("上限ちょうどの 𠮷 を保存し、読み直しても同じ文字数・同じ文字(文字の途中で切れない)", async () => {
    const name = "𠮷".repeat(40);
    const desc = "𠮷".repeat(120);
    expect((await seoActions.saveLpSeoSettings(null, form({ siteName: name, siteDescription: desc })))?.ok).toBe("保存しました");
    const s = await settings.getLpSettings();
    expect(Array.from(s.siteName)).toHaveLength(40);
    expect(s.siteName).toBe(name);
    expect(Array.from(s.siteDescription)).toHaveLength(120);
    expect(s.siteDescription).toBe(desc);
    expect(s.siteName.isWellFormed() && s.siteDescription.isWellFormed()).toBe(true);
    // 1 文字多いと、保存しない(上限は保存と読み直しで同じ)
    expect((await seoActions.saveLpSeoSettings(null, form({ siteName: `${name}𠮷` })))?.error).toContain("40");
    expect((await settings.getLpSettings()).siteName).toBe(name);
  });

  it("所有確認コード: タグを貼ったらコードだけ取り出す。不正な形は保存しない。値は操作の記録に残さない", async () => {
    const r = await seoActions.saveLpSeoSettings(null, form({ googleVerification: '<meta name="google-site-verification" content="abcDEF123_-xyz9876" />', bingVerification: "0123456789ABCDEF" }));
    expect(r?.ok).toBe("保存しました");
    const s = await settings.getLpSettings();
    expect(s.googleVerification).toBe("abcDEF123_-xyz9876");
    expect(s.bingVerification).toBe("0123456789ABCDEF");
    expect(JSON.stringify(records)).not.toContain("abcDEF123_-xyz9876");
    expect(JSON.stringify(records)).not.toContain("0123456789ABCDEF");
    expect(JSON.stringify(records)).not.toContain(s.indexNowKey);
    expect(records.at(-1)?.details).toMatchObject({ search: expect.arrayContaining(["googleVerification", "bingVerification"]) });

    for (const bad of ['"><script>alert(1)</script>', "short", "あいうえおかきくけこ", "a b c d e f g h i j k"]) {
      expect((await seoActions.saveLpSeoSettings(null, form({ googleVerification: bad })))?.error, bad).toContain("Google");
      expect((await seoActions.saveLpSeoSettings(null, form({ bingVerification: bad })))?.error, bad).toContain("Bing");
    }
    expect((await settings.getLpSettings()).googleVerification).toBe("abcDEF123_-xyz9876");
    // 空にすると外れる
    await seoActions.saveLpSeoSettings(null, form({ googleVerification: "", bingVerification: "" }));
    expect((await settings.getLpSettings()).googleVerification).toBe("");
  });

  it("シェアの画像: 選ぶと保存され、外すと消える。画像でないものは受け付けない", async () => {
    const bad = await seoActions.saveLpSeoSettings(null, form({ shareImage: new File([new TextEncoder().encode("not an image")], "x.png", { type: "image/png" }) }));
    expect(bad?.error).toBeTruthy();
    expect((await settings.getLpSettings()).shareImage).toBeNull();

    const ok = await seoActions.saveLpSeoSettings(null, form({ shareImage: new File([PNG], "a.png", { type: "image/png" }) }));
    expect(ok?.ok).toBe("保存しました");
    const s = await settings.getLpSettings();
    expect(s.shareImage).toMatch(/^\/site-assets\/share\/[0-9a-z]+$/);
    expect([s.shareImageWidth, s.shareImageHeight]).toEqual([1, 1]);
    const id = s.shareImage!.split("/").at(-1)!;
    expect((await shareImage.getShareImage(id))?.contentType).toBe("image/png");

    await seoActions.saveLpSeoSettings(null, form({ removeShareImage: "1" }));
    const gone = await settings.getLpSettings();
    expect(gone.shareImage).toBeNull();
    expect(await shareImage.getShareImage(id)).toBeNull();
  });
});
