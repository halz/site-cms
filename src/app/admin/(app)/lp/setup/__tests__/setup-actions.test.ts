// かんたん開設の Server Action(startSetup / reselectSetup / addSetupPhotos / removeSetupPhoto / finishSetup)のサーバー側のテスト。
// 本物の操作・見本・保存(一時ファイルの SQLite にマイグレーションを流したもの)を通す。差し替えるのは、ログイン・Next.js の再読み込み・redirect・店舗情報だけ。
// 外部(AI・Google・SNS)には出ない: 呼ぶものが無い
import { rmSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures } from "@/lp/host/features";
import type { LpAccess } from "@/lp/core/ports";

const access: { value: LpAccess } = vi.hoisted(() => ({ value: { enabled: true, edit: true, publish: true, view: true } }));
const shop = vi.hoisted(() => ({ value: { name: "カフェ ABC", phone: "03-0000-0000", address: "東京都◯◯", openMin: 600, closeMin: 1080, closedWeekdays: [1] } }));
const audit = vi.hoisted(() => vi.fn(async () => {}));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/setup-actions-${process.pid}-${Date.now()}.db`;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${to};307;` });
  },
}));
vi.mock("@/lp/host/server", () => ({
  lpHost: {
    auth: { access: async () => access.value, actor: async () => "test" },
    audit: { record: audit },
    features: lpFeatures,
    data: { load: async () => ({ shop: shop.value }) },
  },
}));

let m: typeof import("../actions");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");
let store: typeof import("@/lp/server/store");
let settings: typeof import("@/lp/server/settings");
let setup: typeof import("@/lp/core/setup");
let docMod: typeof import("@/lp/core/doc");
let seoGbp: typeof import("@/lp/core/seo-gbp");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lp/server/store");
  settings = await import("@/lp/server/settings");
  setup = await import("@/lp/core/setup");
  docMod = await import("@/lp/core/doc");
  seoGbp = await import("@/lp/core/seo-gbp");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../../drizzle") });
  m = await import("../actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  access.value = { enabled: true, edit: true, publish: true, view: true };
  shop.value = { name: "カフェ ABC", phone: "03-0000-0000", address: "東京都◯◯", openMin: 600, closeMin: 1080, closedWeekdays: [1] };
  audit.mockClear();
  await db.delete(schema.lpAssets);
  await db.delete(schema.lpPageVersions);
  await db.delete(schema.lpPages);
  await db.delete(schema.settings);
});

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
/** redirect(例外)で終わる操作を呼び、移動先か、返ってきた状態を返す */
async function run(f: () => Promise<unknown>): Promise<{ error?: string; redirect?: string }> {
  try {
    return ((await f()) as { error?: string } | null) ?? {};
  } catch (e) {
    const digest = (e as { digest?: string }).digest;
    if (digest?.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
    throw e;
  }
}
const start = (template: string) => run(() => m.startSetup(null, form({ template })));
const pages = () => store.listLpPages();
const rawDraft = async (id: number) => (await db.select().from(schema.lpPages).where(eq(schema.lpPages.id, id)))[0].draft as unknown;
const idOfRedirect = (r: { redirect?: string }) => Number(/\/setup\/(\d+)\?step=2$/.exec(r.redirect ?? "")?.[1]);
const photo = (pageId: number, n = 1) => Promise.all(Array.from({ length: n }, () => store.insertLpAsset(pageId, "image/jpeg", new Uint8Array([1, 2, 3]))));

describe("startSetup", () => {
  it("目印つきの下書きを 1 ページ作り、手順 2 へ移る(名前=店名、top、ホーム、業種、監査)", async () => {
    const r = await start("salon-airy");
    const id = idOfRedirect(r);
    expect(id).toBeGreaterThan(0);
    const all = await pages();
    expect(all).toHaveLength(1);
    const [p] = all;
    expect(p).toMatchObject({ id, title: "カフェ ABC", slug: "top", isHome: true, setup: true });
    expect(p.draft.sample?.template).toBe("salon-airy");
    expect(p.published).toBeNull();
    expect(setup.hasSetupMarker(await rawDraft(id))).toBe(true);
    // LpDoc には目印が出てこない
    expect("setup" in p.draft).toBe(false);
    expect((await settings.getLpSettings()).businessKind).toBeTruthy();
    expect(audit).toHaveBeenCalledWith("lp.create", expect.objectContaining({ pageId: id, details: expect.objectContaining({ template: "salon-airy", setup: true }) }));
    expect(audit).toHaveBeenCalledWith("lp.home", expect.anything());
  });

  it("店名が空(空白だけ)なら「トップページ」。60 文字を超える店名は 60 文字まで", async () => {
    shop.value = { ...shop.value, name: "   " };
    await start("salon-airy");
    expect((await pages())[0].title).toBe("トップページ");
    await db.delete(schema.lpPages);
    shop.value = { ...shop.value, name: ` ${"あ".repeat(80)} ` };
    await start("salon-airy");
    expect([...(await pages())[0].title]).toHaveLength(60);
  });

  it("ホームがすでにあるときは、page-{数+1} でホームにしない。業種が入っていれば変えない", async () => {
    await start("salon-airy");
    const kind = (await settings.getLpSettings()).businessKind;
    const r = await start("sign-local");
    const second = (await pages()).find((p) => p.id === idOfRedirect(r))!;
    expect(second).toMatchObject({ slug: "page-2", isHome: false, setup: true });
    expect((await settings.getLpSettings()).businessKind).toBe(kind);
  });

  it("公開の権限が無い人は、ホームにも業種にもしない(ページは作る)", async () => {
    access.value = { enabled: true, edit: true, publish: false, view: true };
    const r = await start("salon-airy");
    const [p] = await pages();
    expect(idOfRedirect(r)).toBe(p.id);
    expect(p.isHome).toBe(false);
    expect((await settings.getLpSettings()).businessKind).toBe("");
  });

  it("URL 名が重なったとき(一覧が古い)は、次の名前で作り直す。作り直しても二重にならない", async () => {
    await store.createLpPage({ title: "別", slug: "top", draft: docMod.starterDoc() });
    const real = store.listLpPages;
    let first = true;
    const spy = vi.spyOn(store, "listLpPages").mockImplementation(async () => {
      if (first) {
        first = false;
        return [];
      }
      return real();
    });
    try {
      const r = await start("salon-airy");
      expect(idOfRedirect(r)).toBeGreaterThan(0);
      const all = await pages();
      expect(all).toHaveLength(2);
      expect(all.filter((p) => p.setup)).toHaveLength(1);
      expect(all.find((p) => p.setup)!.slug).toBe("top-2");
    } finally {
      spy.mockRestore();
    }
  });

  it("編集の権限が無い・機能オフ・知らない見本: 作らず理由を返す", async () => {
    access.value = { enabled: true, edit: false, publish: false, view: false };
    expect((await start("salon-airy")).error).toBe("LP を編集する権限がありません");
    access.value = { enabled: false, edit: false, publish: false, view: false };
    expect((await start("salon-airy")).error).toBe("LP 作成の機能はオフになっています");
    access.value = { enabled: true, edit: true, publish: true, view: true };
    expect((await start("nope")).error).toContain("その見本は使えなくなりました");
    expect(await pages()).toHaveLength(0);
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("目印の寿命: 編集画面・詳細画面の保存と公開で必ず外れる", () => {
  it("下書きの保存(saveLpDraftIfUnchanged)・名前の保存(updateLpPage)・公開(publishLpPage)のあと、目印は無く、公開した中身にも入らない", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    let page = (await store.getLpPage(id))!;
    const at = await store.saveLpDraftIfUnchanged(id, page.draft, page.updatedAt);
    expect(typeof at).toBe("string");
    expect(setup.hasSetupMarker(await rawDraft(id))).toBe(false);

    // 詳細画面の名前の保存と同じ形(…page.draft)
    const id2 = idOfRedirect(await start("salon-airy"));
    page = (await store.getLpPage(id2))!;
    await store.updateLpPage(id2, { draft: { ...page.draft, meta: { ...page.draft.meta, title: "x" } } });
    expect(setup.hasSetupMarker(await rawDraft(id2))).toBe(false);

    // 公開
    const id3 = idOfRedirect(await start("salon-airy"));
    page = (await store.getLpPage(id3))!;
    await store.publishLpPage(id3, page.draft, "test");
    const row = (await db.select().from(schema.lpPages).where(eq(schema.lpPages.id, id3)))[0];
    expect(JSON.stringify(row.published)).not.toContain('"setup"');
    expect(JSON.stringify(row.draft)).not.toContain('"setup"');
    const versions = await db.select().from(schema.lpPageVersions).where(eq(schema.lpPageVersions.pageId, id3));
    expect(JSON.stringify(versions.map((v) => v.doc))).not.toContain('"setup"');
  });
});

describe("reselectSetup(別の見本に作り直す)", () => {
  it("別の見本: 中身だけ作り直す(名前・URL 名・ホーム・目印は変えない)。写真は、ギャラリーのある見本へ移る", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const [u1, u2] = await photo(id, 2);
    let page = (await store.getLpPage(id))!;
    const added = await m.addSetupPhotos(id, page.updatedAt, [u1, u2]);
    expect("ok" in added).toBe(true);
    page = (await store.getLpPage(id))!;
    const r = await run(() => m.reselectSetup(null, form({ page: String(id), template: "restaurant-wa", base: page.updatedAt })));
    expect(r.redirect).toBe(`/admin/lp/setup/${id}?step=2`);
    const after = (await store.getLpPage(id))!;
    expect(after.draft.sample?.template).toBe("restaurant-wa");
    expect(after).toMatchObject({ title: "カフェ ABC", slug: "top", isHome: true, setup: true });
    expect(setup.galleryPhotos(after.draft)).toEqual([u1, u2]);
    expect(audit).toHaveBeenCalledWith("lp.update", expect.objectContaining({ details: expect.objectContaining({ setup: "template" }) }));
  });

  it("ギャラリーの無い見本へ: 写真は並ばない(エラーにしない)", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const [u1] = await photo(id, 1);
    let page = (await store.getLpPage(id))!;
    await m.addSetupPhotos(id, page.updatedAt, [u1]);
    page = (await store.getLpPage(id))!;
    await run(() => m.reselectSetup(null, form({ page: String(id), template: "sign-local", base: page.updatedAt })));
    const after = (await store.getLpPage(id))!;
    expect(after.draft.sample?.template).toBe("sign-local");
    expect(setup.galleryPhotos(after.draft)).toEqual([]);
    expect(after.setup).toBe(true);
  });

  it("同じ見本: 何も書かない(updatedAt が変わらない)", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const before = (await store.getLpPage(id))!;
    const r = await run(() => m.reselectSetup(null, form({ page: String(id), template: "salon-airy", base: before.updatedAt })));
    expect(r.redirect).toBe(`/admin/lp/setup/${id}?step=2`);
    expect((await store.getLpPage(id))!.updatedAt).toBe(before.updatedAt);
  });

  it("目印の無いページは書き換えない(編集画面で保存したあと・最初から手で作ったページ)", async () => {
    const id = await store.createLpPage({ title: "手で作った", slug: "mine", draft: docMod.starterDoc() });
    const before = (await store.getLpPage(id))!;
    const r = await run(() => m.reselectSetup(null, form({ page: String(id), template: "salon-airy", base: before.updatedAt })));
    expect(r.error).toContain("かんたん開設の途中ではありません");
    expect(await store.getLpPage(id)).toEqual(before);
  });

  it("古い画面(base が違う)・存在しない ID・知らない見本・権限なし: 書かない", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const before = (await store.getLpPage(id))!;
    expect((await run(() => m.reselectSetup(null, form({ page: String(id), template: "sign-local", base: "2000-01-01T00:00:00.000Z" })))).error).toContain("読み込み直して");
    expect((await run(() => m.reselectSetup(null, form({ page: "99999", template: "sign-local", base: before.updatedAt })))).error).toContain("削除されて");
    expect((await run(() => m.reselectSetup(null, form({ page: "abc", template: "sign-local", base: before.updatedAt })))).error).toContain("削除されて");
    expect((await run(() => m.reselectSetup(null, form({ page: String(id), template: "nope", base: before.updatedAt })))).error).toContain("見本");
    access.value = { enabled: true, edit: false, publish: false, view: true };
    expect((await run(() => m.reselectSetup(null, form({ page: String(id), template: "sign-local", base: before.updatedAt })))).error).toBe("LP を編集する権限がありません");
    expect(await store.getLpPage(id)).toEqual(before);
  });
});

describe("写真の追加・削除", () => {
  it("足す・外す。足した写真は最初のギャラリーに入り、目印は残る", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const [a, b] = await photo(id, 2);
    const base = (await store.getLpPage(id))!.updatedAt;
    const r1 = await m.addSetupPhotos(id, base, [a, b]);
    if (!("ok" in r1)) throw new Error(r1.error);
    expect(r1.photos).toEqual([a, b]);
    expect(setup.hasSetupMarker(await rawDraft(id))).toBe(true);
    const r2 = await m.removeSetupPhoto(id, r1.updatedAt, a);
    if (!("ok" in r2)) throw new Error(r2.error);
    expect(r2.photos).toEqual([b]);
    expect(setup.galleryPhotos((await store.getLpPage(id))!.draft)).toEqual([b]);
  });

  it("AI の目印の run(90 秒の確かめが見る印)は、写真の追加・削除のあとも残る", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const [a, b] = await photo(id, 2);
    const run = "0123456789abcdef0123456789abcdef";
    const seeded = (await store.getLpPage(id))!;
    const saved = await store.saveSetupDraft(id, seeded.draft, seeded.updatedAt, { ai: { sources: {}, emptied: [], run } });
    expect(typeof saved === "string" && !["conflict", "missing", "notSetup"].includes(saved)).toBe(true);
    expect((await store.getLpPage(id))!.setupAi?.run).toBe(run);
    const r1 = await m.addSetupPhotos(id, (await store.getLpPage(id))!.updatedAt, [a, b]);
    if (!("ok" in r1)) throw new Error(r1.error);
    expect((await store.getLpPage(id))!.setupAi?.run).toBe(run);
    const r2 = await m.removeSetupPhoto(id, r1.updatedAt, a);
    if (!("ok" in r2)) throw new Error(r2.error);
    expect((await store.getLpPage(id))!.setupAi?.run).toBe(run);
  });

  it("上限(20 枚)を超えては足さない。写真でない URL は入れない", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const urls = await photo(id, 22);
    const base = (await store.getLpPage(id))!.updatedAt;
    const r = await m.addSetupPhotos(id, base, [...urls, "https://example.com/a.jpg", "/site-assets/zzz", "javascript:alert(1)"]);
    if (!("ok" in r)) throw new Error(r.error);
    expect(r.photos).toHaveLength(20);
    expect(r.photos.every((u) => /^\/site-assets\/[a-f0-9]{32}$/.test(u))).toBe(true);
  });

  it("古い画面(base が違う)は上書きしない(conflict)。目印の無いページ・存在しない ID・権限なしは書かない", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const [a] = await photo(id, 1);
    const before = (await store.getLpPage(id))!;
    const r = await m.addSetupPhotos(id, "2000-01-01T00:00:00.000Z", [a]);
    expect("error" in r && r.conflict).toBe(true);
    expect(await store.getLpPage(id)).toEqual(before);

    const plain = await store.createLpPage({ title: "手", slug: "mine", draft: docMod.starterDoc() });
    const plainBefore = (await store.getLpPage(plain))!;
    expect("error" in (await m.addSetupPhotos(plain, plainBefore.updatedAt, [a]))).toBe(true);
    expect(await store.getLpPage(plain)).toEqual(plainBefore);
    expect("error" in (await m.removeSetupPhoto(99999, "x", a))).toBe(true);

    access.value = { enabled: true, edit: false, publish: false, view: true };
    expect("error" in (await m.addSetupPhotos(id, before.updatedAt, [a]))).toBe(true);
    expect(await store.getLpPage(id)).toEqual(before);
  });

  it("保存のすき間に、ほかが先に保存したとき: store が SQL の条件で書かない", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const page = (await store.getLpPage(id))!;
    // 編集画面が先に保存 → 目印が外れる
    await store.saveLpDraftIfUnchanged(id, page.draft, page.updatedAt);
    // 古い updatedAt では、目印が外れたあとなので書かない
    expect(await store.saveSetupDraft(id, page.draft, page.updatedAt)).toBe("notSetup");
    const fresh = (await store.getLpPage(id))!;
    expect(await store.saveSetupDraft(id, fresh.draft, fresh.updatedAt)).toBe("notSetup");
    expect(setup.hasSetupMarker(await rawDraft(id))).toBe(false);
    expect(await store.saveSetupDraft(424242, fresh.draft, fresh.updatedAt)).toBe("missing");
  });
});

describe("S1: かんたん開設の保存の更新時刻は、読んだときより必ず後", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("時計を止めて 2 回続けて保存しても、2 回目は古い updatedAt で書けない(同じ updatedAt を 2 回出さない)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T00:00:00.000Z"));
    const id = idOfRedirect(await start("salon-airy"));
    const read = (await store.getLpPage(id))!;
    const first = await store.saveSetupDraft(id, read.draft, read.updatedAt);
    expect(first).not.toBe("conflict");
    expect(first > read.updatedAt).toBe(true);
    // 同じ画面(古い updatedAt)から、もう 1 回保存: 先の保存が通っているので、書かない
    expect(await store.saveSetupDraft(id, read.draft, read.updatedAt)).toBe("conflict");
    // 続けて、いまの updatedAt から保存すると、さらに後になる
    const second = await store.saveSetupDraft(id, read.draft, first as string);
    expect(second > (first as string)).toBe(true);
    expect((await store.getLpPage(id))!.updatedAt).toBe(second);
  });

  it("時計が読んだときより前に戻っていても、新しい updatedAt は読んだときより後", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T00:00:10.000Z"));
    const id = idOfRedirect(await start("salon-airy"));
    const read = (await store.getLpPage(id))!;
    vi.setSystemTime(new Date("2026-12-12T00:00:00.000Z"));
    const at = await store.saveSetupDraft(id, read.draft, read.updatedAt);
    expect(typeof at === "string" && at > read.updatedAt).toBe(true);
  });
});

describe("M2: 詳細画面の saveLpInfo", () => {
  let info: typeof import("../../actions");
  beforeAll(async () => {
    info = await import("../../actions");
  });
  const same = (p: { title: string; slug: string; draft: { meta: { title: string; description: string } } }) => form({ title: p.title, slug: p.slug, metaTitle: p.draft.meta.title, metaDescription: p.draft.meta.description });

  it("目印つきのページは、値が同じでも保存して目印が外れる(「保存しました」。監査も残る)", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const before = (await store.getLpPage(id))!;
    expect(before.setup).toBe(true);
    audit.mockClear();
    const r = await info.saveLpInfo(id, null, same(before));
    expect(r).toEqual({ ok: "保存しました" });
    expect(setup.hasSetupMarker(await rawDraft(id))).toBe(false);
    const after = (await store.getLpPage(id))!;
    expect(after.setup).toBe(false);
    expect(after.draft).toEqual(before.draft);
    expect(audit).toHaveBeenCalledWith("lp.update", expect.objectContaining({ pageId: id }));
  });

  it("ふつうのページの「変更なし」は、今のまま(書かない・updatedAt も監査も変えない)", async () => {
    const id = await store.createLpPage({ title: "手で作った", slug: "mine", draft: docMod.starterDoc() });
    const before = (await store.getLpPage(id))!;
    expect(before.setup).toBe(false);
    audit.mockClear();
    const r = await info.saveLpInfo(id, null, same(before));
    expect(r).toEqual({ ok: "変更はありません" });
    expect((await store.getLpPage(id))!.updatedAt).toBe(before.updatedAt);
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("finishSetup(編集画面で開く)", () => {
  const finish = (id: number, base: string, extra: Record<string, string> = {}) => run(() => m.finishSetup(null, form({ page: String(id), base, ...extra })));

  it("目印を外して、編集画面(?welcome=template)へ移る。ページの中身(見本の指紋・名前・URL 名)は変えない", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    const before = (await store.getLpPage(id))!;
    const r = await finish(id, before.updatedAt);
    expect(r.redirect).toBe(`/admin/lp-editor/${id}?welcome=template`);
    const after = (await store.getLpPage(id))!;
    expect(after.setup).toBe(false);
    expect(setup.hasSetupMarker(await rawDraft(id))).toBe(false);
    expect(after.draft).toEqual(before.draft);
    expect(after).toMatchObject({ title: before.title, slug: before.slug, isHome: before.isHome });
    expect(after.published).toBeNull();
    // 終わったあとは、かんたん開設の操作では書けない
    expect((await m.addSetupPhotos(id, after.updatedAt, [])).hasOwnProperty("error")).toBe(true);
  });

  it("GBP の確認(gbp=1): 公開できる人で、店名・住所・電話のどれかがあれば、saveGbpCheck(same) と同じ値を記録する", async () => {
    const id = idOfRedirect(await start("salon-airy"));
    await finish(id, (await store.getLpPage(id))!.updatedAt, { gbp: "1" });
    const s = await settings.getLpSettings();
    expect(s.gbpCheck).toMatchObject({ none: false, key: seoGbp.gbpKey(shop.value) });
    expect(audit).toHaveBeenCalledWith("lp.settings", expect.objectContaining({ details: { gbpCheck: "same" } }));
  });

  it("GBP の確認: チェックなし・公開の権限なし・店舗情報が全部空のときは、記録しない", async () => {
    let id = idOfRedirect(await start("salon-airy"));
    await finish(id, (await store.getLpPage(id))!.updatedAt);
    expect((await settings.getLpSettings()).gbpCheck).toBeNull();
    await db.delete(schema.lpPages);

    access.value = { enabled: true, edit: true, publish: false, view: true };
    id = idOfRedirect(await start("salon-airy"));
    await finish(id, (await store.getLpPage(id))!.updatedAt, { gbp: "1" });
    expect((await settings.getLpSettings()).gbpCheck).toBeNull();
    await db.delete(schema.lpPages);

    access.value = { enabled: true, edit: true, publish: true, view: true };
    shop.value = { ...shop.value, name: "", phone: "", address: "" };
    id = idOfRedirect(await start("salon-airy"));
    await finish(id, (await store.getLpPage(id))!.updatedAt, { gbp: "1" });
    expect((await settings.getLpSettings()).gbpCheck).toBeNull();
  });

  it("目印の無いページ・古い画面・存在しない ID・権限なし: 何も書かない", async () => {
    const plain = await store.createLpPage({ title: "手", slug: "mine", draft: docMod.starterDoc() });
    const plainBefore = (await store.getLpPage(plain))!;
    expect((await finish(plain, plainBefore.updatedAt)).error).toContain("かんたん開設の途中ではありません");
    expect(await store.getLpPage(plain)).toEqual(plainBefore);

    const id = idOfRedirect(await start("salon-airy"));
    const before = (await store.getLpPage(id))!;
    expect((await finish(id, "2000-01-01T00:00:00.000Z")).error).toContain("読み込み直して");
    expect((await finish(999999, before.updatedAt)).error).toContain("削除されて");
    access.value = { enabled: true, edit: false, publish: false, view: true };
    expect((await finish(id, before.updatedAt)).error).toBe("LP を編集する権限がありません");
    expect(await store.getLpPage(id)).toEqual(before);
  });
});
