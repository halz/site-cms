// サイト共通の設定(lp-site)の保存と、初めて公開したページのナビへの自動追加を、本物の Server Action・保存(一時ファイルの SQLite)で固定する。
// 差し替えるのは、ログイン(cookie)・Next.js の再読み込み・redirect・アクセス元の URL だけ
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures } from "@/lp/host/features";
import type { LpAccess } from "@/lp/core/ports";
import { DEFAULT_LP_HEADER, siteHeaderOf, starterDoc } from "@/lp/core/doc";
import { DEFAULT_LP_SITE, LP_NAV_MAX, type LpSite, normalizeLpSite, pageRef } from "@/lp/core/site";

const access: { value: LpAccess } = vi.hoisted(() => ({ value: { enabled: true, edit: true, publish: true, view: true } }));
const audit = vi.hoisted(() => vi.fn(async () => {}));
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/lp-site-actions-${process.pid}-${Date.now()}.db`;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${to};307;` });
  },
}));
vi.mock("@/lp/server/origin", () => ({ rememberAdminOrigin: async () => {} }));
vi.mock("@/lp/host/server", () => ({
  lpHost: { auth: { access: async () => access.value, actor: async () => "test" }, audit: { record: audit }, features: lpFeatures },
}));

let siteActions: typeof import("../site/actions");
let lpActions: typeof import("../actions");
let db: typeof import("@/db/client").db;
let schema: typeof import("@/db/schema");
let store: typeof import("@/lp/server/store");
let siteStore: typeof import("@/lp/server/site");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  schema = await import("@/db/schema");
  store = await import("@/lp/server/store");
  siteStore = await import("@/lp/server/site");
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../drizzle") });
  siteActions = await import("../site/actions");
  lpActions = await import("../actions");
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

const form = (base: LpSite, next: LpSite) => {
  const fd = new FormData();
  fd.set("base", JSON.stringify(base));
  fd.set("next", JSON.stringify(next));
  return fd;
};
const withNav = (items: number[], over: Partial<LpSite["nav"]> = {}): LpSite => ({ ...DEFAULT_LP_SITE, nav: { ...DEFAULT_LP_SITE.nav, ...over, items: items.map((id) => ({ to: pageRef(id), label: "" })) } });
const newPage = (slug: string, home = false) => store.createLpPage({ title: `ページ ${slug}`, slug, draft: starterDoc() }).then(async (id) => {
  if (home) await store.setLpHome(id, true);
  return id;
});

describe("saveLpSiteAction(サイト共通の設定の保存)", () => {
  it("ナビ・フッター・ヘッダーの共通設定を保存する。ヘッダーにページ内のリンク(links)は入らない", async () => {
    const header = { ...DEFAULT_LP_HEADER, style: "float" as const, tone: "accent" as const, links: [{ sectionId: "x", label: "ページ内" }] };
    const next = { ...withNav([2, 3]), footer: { ...DEFAULT_LP_SITE.footer, note: "予約優先" }, header } as unknown as LpSite;
    const r = await siteActions.saveLpSiteAction(null, form(DEFAULT_LP_SITE, next));
    expect(r?.ok).toContain("保存しました");
    const saved = await siteStore.getLpSite();
    expect(saved.nav.items.map((i) => i.to)).toEqual(["page:2", "page:3"]);
    expect(saved.footer.note).toBe("予約優先");
    expect(saved.header?.style).toBe("float");
    expect(saved.header?.tone).toBe("accent");
    expect(saved.header).not.toHaveProperty("links");
    expect(audit).toHaveBeenCalledWith("lp.settings", expect.objectContaining({ details: { site: expect.objectContaining({ navItems: 2, sharedHeader: true }) } }));
  });

  it("変更が無ければ何も書かない", async () => {
    const r = await siteActions.saveLpSiteAction(null, form(DEFAULT_LP_SITE, DEFAULT_LP_SITE));
    expect(r?.ok).toBe("変更はありません");
    expect(audit).not.toHaveBeenCalled();
    expect(await db.query.settings.findFirst()).toBeUndefined();
  });

  it("共通設定を外すと、保存値が null に戻る(複数ページでの見た目は、ホームの公開中のヘッダー → 既定の順)", async () => {
    const withHeader = normalizeLpSite({ ...DEFAULT_LP_SITE, header: DEFAULT_LP_HEADER });
    await siteActions.saveLpSiteAction(null, form(DEFAULT_LP_SITE, withHeader));
    expect((await siteStore.getLpSite()).header).not.toBeNull();
    await siteActions.saveLpSiteAction(null, form(withHeader, DEFAULT_LP_SITE));
    expect((await siteStore.getLpSite()).header).toBeNull();
  });

  it("画面を開いたあとに別の人が変えた値は、画面で触っていなければ残る(ヘッダーだけ変えて保存しても、フッターは消えない)", async () => {
    const opened = DEFAULT_LP_SITE;
    await siteStore.updateLpSite((s) => ({ ...s, footer: { ...s.footer, note: "別の人が書いた" } }));
    const next = normalizeLpSite({ ...opened, header: { ...DEFAULT_LP_HEADER, tone: "base" } });
    await siteActions.saveLpSiteAction(null, form(opened, next));
    const saved = await siteStore.getLpSite();
    expect(saved.footer.note).toBe("別の人が書いた");
    expect(saved.header?.tone).toBe("base");
  });

  it("壊れた入力: 保存せず、理由を返す", async () => {
    const fd = new FormData();
    fd.set("base", "{");
    fd.set("next", "{}");
    expect((await siteActions.saveLpSiteAction(null, fd))?.error).toContain("読み取れませんでした");
    expect(await db.query.settings.findFirst()).toBeUndefined();
  });

  it("公開する権限が無い人は保存できない(例外)", async () => {
    access.value = { enabled: true, edit: true, publish: false, view: true };
    await expect(siteActions.saveLpSiteAction(null, form(DEFAULT_LP_SITE, withNav([2])))).rejects.toThrow();
    expect(await db.query.settings.findFirst()).toBeUndefined();
  });
});

describe("初めて公開したページのナビへの自動追加", () => {
  /** publishLp は、足したときだけ redirect(例外)で終わる */
  async function publish(id: number): Promise<string | null> {
    try {
      await lpActions.publishLp(id);
      return null;
    } catch (e) {
      const digest = (e as { digest?: string }).digest;
      if (digest?.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
      throw e;
    }
  }

  it("初めての公開: ナビの末尾に足し、お知らせ付きで移る。2 回目の公開では足さない(外した行は戻らない)", async () => {
    await newPage("top", true);
    const id = await newPage("menu");
    expect(await publish(id)).toBe(`/admin/lp/${id}?navAdded=1`);
    expect((await siteStore.getLpSite()).nav.items.map((i) => i.to)).toEqual([pageRef(id)]);
    await siteActions.saveLpSiteAction(null, form(withNav([id]), withNav([])));
    expect(await publish(id)).toBeNull();
    expect((await siteStore.getLpSite()).nav.items).toEqual([]);
  });

  it("自動で足す設定がオフなら、足さない", async () => {
    await siteStore.updateLpSite((s) => ({ ...s, nav: { ...s.nav, autoAdd: false } }));
    const id = await newPage("menu");
    expect(await publish(id)).toBeNull();
    expect((await siteStore.getLpSite()).nav.items).toEqual([]);
  });

  it("ホームは、ナビの行には足さない(ナビの先頭は常にホーム)", async () => {
    const id = await newPage("top", true);
    expect(await publish(id)).toBeNull();
    expect((await siteStore.getLpSite()).nav.items).toEqual([]);
  });

  it("共通のヘッダー・フッターの設定は、公開で消えない", async () => {
    await siteStore.updateLpSite((s) => normalizeLpSite({ ...s, header: DEFAULT_LP_HEADER, footer: { ...s.footer, note: "残る" } }));
    const id = await newPage("menu");
    await publish(id);
    const saved = await siteStore.getLpSite();
    expect(saved.header).not.toBeNull();
    expect(saved.footer.note).toBe("残る");
  });
});

// ---- 共通ヘッダーの写し(ホームの公開中のヘッダーを lp-site に保存する) ----

/** 公開のときの redirect(足したお知らせ)は例外で終わる。行き先を返す */
async function publishPage(id: number): Promise<string | null> {
  try {
    await lpActions.publishLp(id);
    return null;
  } catch (e) {
    const digest = (e as { digest?: string }).digest;
    if (digest?.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
    throw e;
  }
}
const pageWithHeader = (slug: string, header: Partial<typeof DEFAULT_LP_HEADER>, home = false) =>
  store.createLpPage({ title: `ページ ${slug}`, slug, draft: { ...starterDoc(), header: { ...starterDoc().header, ...header } } }).then(async (id) => {
    if (home) await store.setLpHome(id, true);
    return id;
  });

describe("共通のヘッダーが無いまま複数ページになるとき、ホームの公開中のヘッダーを lp-site に写す", () => {
  it("2 ページ目の初公開で、ホームの「公開中」のヘッダーを写す(ホームの下書きの変更は写さない)", async () => {
    const home = await pageWithHeader("top", { enabled: true, style: "float", tone: "base" }, true);
    const menu = await pageWithHeader("menu", { enabled: false });
    await publishPage(home);
    expect((await siteStore.getLpSite()).header).toBeNull(); // 公開 1 ページ: まだ共通設定を使わない
    // ホームの下書きだけ変える(公開はしない)
    const p = (await store.getLpPage(home))!;
    await store.updateLpPage(home, { draft: { ...p.draft, header: { ...p.draft.header, tone: "accent", style: "bar" } } });
    await publishPage(menu);
    const saved = await siteStore.getLpSite();
    expect(saved.header).toEqual(siteHeaderOf({ ...starterDoc().header, enabled: true, style: "float", tone: "base" }));
  });

  it("すでに共通設定があれば、上書きしない", async () => {
    const mine = normalizeLpSite({ ...DEFAULT_LP_SITE, header: { ...DEFAULT_LP_HEADER, style: "bar", tone: "accent" } });
    await siteStore.updateLpSite(() => mine);
    const home = await pageWithHeader("top", { enabled: true, style: "float" }, true);
    const menu = await pageWithHeader("menu", { enabled: false });
    await publishPage(home);
    await publishPage(menu);
    expect((await siteStore.getLpSite()).header).toEqual(mine.header);
  });

  it("ホームを付け替えると、付け替え前のホームのヘッダーが共通設定として残る(ヘッダーを出さないページをホームにしても、全ページのヘッダーが消えない)", async () => {
    const a = await pageWithHeader("top", { enabled: true, style: "float" }, true);
    const b = await pageWithHeader("menu", { enabled: false });
    await publishPage(a);
    await publishPage(b);
    // 共通ヘッダーが保存されていない状態(P3 より前から 2 ページ公開しているサイト)にする
    await db.delete(schema.settings);
    await lpActions.setLpHomePage(b, true);
    const saved = await siteStore.getLpSite();
    expect(saved.header?.enabled).toBe(true);
    expect(saved.header?.style).toBe("float");
  });

  it("公開 1 ページのうちは、ホームを付け替えても写さない(共通設定は使わないので、ページ自身のヘッダーのまま)", async () => {
    const a = await pageWithHeader("top", { enabled: true, style: "float" }, true);
    const b = await pageWithHeader("menu", { enabled: false });
    await publishPage(a);
    await lpActions.setLpHomePage(b, true);
    expect((await siteStore.getLpSite()).header).toBeNull();
  });

  it("lp-site が無いサイト(P3 より前から公開)は、すでに初公開済みのページを公開し直しても、lp-site を作らない(公開 HTML を変えない)", async () => {
    const a = await pageWithHeader("top", { enabled: true }, true);
    const b = await pageWithHeader("menu", { enabled: false });
    await publishPage(a);
    await publishPage(b);
    await db.delete(schema.settings);
    expect(await publishPage(a)).toBeNull();
    expect(await db.query.settings.findFirst()).toBeUndefined();
  });
});

describe("ナビがいっぱいで足せなかったときの知らせ", () => {
  it("初めての公開で、ナビが上限(7 ページ)のとき、足さずに「いっぱい」の知らせへ移る", async () => {
    await pageWithHeader("top", { enabled: true }, true);
    const ids = Array.from({ length: LP_NAV_MAX }, (_, i) => 1000 + i);
    await siteStore.updateLpSite((s) => ({ ...s, nav: { ...s.nav, items: ids.map((n) => ({ to: pageRef(n), label: "" })) } }));
    const id = await pageWithHeader("menu", { enabled: true });
    expect(await publishPage(id)).toBe(`/admin/lp/${id}?navNoRoom=1`);
    expect((await siteStore.getLpSite()).nav.items.map((i) => i.to)).toEqual(ids.map(pageRef));
  });
  it("自動で足す設定がオフのときは、知らせない(足すつもりが無い)", async () => {
    await siteStore.updateLpSite((s) => ({ ...s, nav: { ...s.nav, autoAdd: false, items: Array.from({ length: LP_NAV_MAX }, (_, i) => ({ to: pageRef(1000 + i), label: "" })) } }));
    const id = await pageWithHeader("menu", { enabled: true });
    expect(await publishPage(id)).toBeNull();
  });
});
