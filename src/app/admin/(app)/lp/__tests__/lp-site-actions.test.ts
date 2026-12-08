// サイト共通の設定(lp-site)の保存と、初めて公開したページのナビへの自動追加を、本物の Server Action・保存(一時ファイルの SQLite)で固定する。
// 差し替えるのは、ログイン(cookie)・Next.js の再読み込み・redirect・アクセス元の URL だけ
import { rmSync } from "node:fs";
import { eq } from "drizzle-orm";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures } from "@/lp/host/features";
import type { LpAccess } from "@/lp/core/ports";
import { DEFAULT_LP_HEADER, siteHeaderOf, starterDoc } from "@/lp/core/doc";
import { DEFAULT_LP_SITE, LP_NAV_MAX, type LpSite, normalizeLpSite, pageRef, resolveNav } from "@/lp/core/site";

const access: { value: LpAccess } = vi.hoisted(() => ({ value: { enabled: true, edit: true, publish: true, view: true } }));
const audit = vi.hoisted(() => vi.fn(async () => {}));
/** 処理の順番を止めるための合図。ページ一覧を読んだ直後(= lp-site の最初の存在確認のあと、保存直前の読み直しより前)に、skip 回数ぶん見送ってから 1 度だけ run を動かす */
const race = vi.hoisted(() => ({ skip: 0, run: null as null | (() => Promise<void>) }));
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
vi.mock("@/lp/server/store", async (orig) => {
  const real = await orig<typeof import("@/lp/server/store")>();
  return {
    ...real,
    listLpNavPages: async () => {
      const pages = await real.listLpNavPages();
      if (race.run) {
        if (race.skip > 0) race.skip--;
        else {
          const run = race.run;
          race.run = null;
          await run();
        }
      }
      return pages;
    },
  };
});
vi.mock("@/lp/server/origin", () => ({ rememberAdminOrigin: async () => {} }));
vi.mock("@/lp/host/server", () => ({
  lpHost: { auth: { access: async () => access.value, actor: async () => "test" }, audit: { record: audit }, features: lpFeatures },
}));

let siteActions: typeof import("../site/actions");
let lpActions: typeof import("../actions");
let editorActions: typeof import("@/lp/editor/actions");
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
  editorActions = await import("@/lp/editor/actions");
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(async () => {
  access.value = { enabled: true, edit: true, publish: true, view: true };
  audit.mockClear();
  race.skip = 0;
  race.run = null;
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
    // lp-site が無いので、新しく作って共通設定に切り替わる(知らせへ移る)
    await expect(lpActions.setLpHomePage(b, true)).rejects.toMatchObject({ digest: expect.stringContaining("navShared=2") });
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

// ---- lp-site が無い既存のサイト(main で作った)で、初めての公開・ホームの付け替えが lp-site を作るとき ----
// 公開ページが 2 つ以上あるのに lp-site が無いサイトで、自動の書き込みが「ホーム + 1 ページ」だけのナビを作ると、ほかの公開ページへ行けなくなる(QA の不合格)。
// 作るときは、公開中のページをすべてナビに入れる(ホームが先頭、あとはページ一覧の順、上限まで)
describe("lp-site を自動の書き込みで初めて作るとき、公開中のページをすべてナビに入れる", () => {
  const publishTo = async (id: number): Promise<string | null> => {
    try {
      await lpActions.publishLp(id);
      return null;
    } catch (e) {
      const digest = (e as { digest?: string }).digest;
      if (digest?.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
      throw e;
    }
  };
  /** main で作ったサイト: ホーム(公開中・ヘッダーを出す)と、公開中のページ n 個。lp-site は無い。ページ一覧の並びは、あとに作ったものほど上(新しい) */
  async function mainSite(others: number) {
    const ids: number[] = [];
    for (let i = 0; i <= others; i++) {
      const doc = { ...starterDoc(), header: { ...starterDoc().header, enabled: i === 0 ? true : false, style: i === 0 ? ("float" as const) : ("bar" as const) } };
      const id = await store.createLpPage({ title: `ページ ${i}`, slug: `p${i}`, draft: doc });
      if (i === 0) await store.setLpHome(id, true);
      await store.publishLpPage(id, doc, "test");
      await db.update(schema.lpPages).set({ updatedAt: `2026-01-01T00:00:${String(10 + i).padStart(2, "0")}.000Z` }).where(eq(schema.lpPages.id, id));
      ids.push(id);
    }
    await db.delete(schema.settings); // main には lp-site が無い
    return ids;
  }
  const navIds = async () => resolveNav(await siteStore.getLpSite(), await store.listLpNavPages(), null).items.map((i) => i.id);

  it("(a) 公開 4 ページ + 下書き 1 + lp-site なし → 下書きを公開: ナビに 5 ページ、ホームが先頭。ヘッダーは写す。知らせへ移る", async () => {
    const [home, ...rest] = await mainSite(3);
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    expect(await publishTo(draft)).toBe(`/admin/lp/${draft}?navShared=5&navLeft=0`);
    const ids = await navIds();
    expect(ids).toHaveLength(5);
    expect(ids[0]).toBe(home);
    expect(new Set(ids)).toEqual(new Set([home, ...rest, draft]));
    const saved = await siteStore.getLpSite();
    expect(saved.header?.style).toBe("float"); // ホームの公開中のヘッダー
    expect(saved.header?.enabled).toBe(true);
  });

  it("(b) 公開 4 ページ + lp-site なし → ホームを付け替え: ナビに 4 ページ、新しいホームが先頭。前のホームも残る", async () => {
    const [home, a, b, c] = await mainSite(3);
    await expect(lpActions.setLpHomePage(b, true)).rejects.toMatchObject({ digest: expect.stringContaining(`/admin/lp/${b}?navShared=4&navLeft=0&navBy=home`) });
    const ids = await navIds();
    expect(ids).toHaveLength(4);
    expect(ids[0]).toBe(b);
    expect(new Set(ids)).toEqual(new Set([home, a, b, c]));
    // 付け替え前のホームのヘッダーが共通設定として残る(ヘッダーを出さないページがホームになっても、全ページのヘッダーが消えない)
    expect((await siteStore.getLpSite()).header?.enabled).toBe(true);
    expect((await store.getLpPage(b))?.isHome).toBe(true);
  });

  it(`(c) 公開ページが上限より多い → ナビに上限(${LP_NAV_MAX} ページ + ホーム)まで入り、入りきらない数を知らせる`, async () => {
    const [home, ...rest] = await mainSite(LP_NAV_MAX + 1); // 公開 9 ページ(ホーム + 8)
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    expect(await publishTo(draft)).toBe(`/admin/lp/${draft}?navShared=${LP_NAV_MAX + 1}&navLeft=2`); // 公開 10 ページ: ホーム + 9 のうち 7 + 入りきらない 2
    const ids = await navIds();
    expect(ids).toHaveLength(LP_NAV_MAX + 1);
    expect(ids[0]).toBe(home);
    // 並びはページ一覧の順(新しいものが上)。いちばん古い 2 ページが入っていない
    expect(ids[1]).toBe(draft);
    expect(ids).not.toContain(rest[0]);
    expect(ids).not.toContain(rest[1]);
  });

  it("(c') ホームの付け替えでも、上限を超えるぶんは入れず、知らせる", async () => {
    const [, ...rest] = await mainSite(LP_NAV_MAX + 1);
    await expect(lpActions.setLpHomePage(rest[3], true)).rejects.toMatchObject({ digest: expect.stringContaining(`navShared=${LP_NAV_MAX + 1}&navLeft=1&navBy=home`) });
    expect(await navIds()).toHaveLength(LP_NAV_MAX + 1);
  });

  it("(d) lp-site がすでにあるときは、上書きしない(初めての公開のページを最後に足すだけ。持ち主が保存した設定も残る)", async () => {
    await mainSite(3);
    await siteStore.updateLpSite((s) => normalizeLpSite({ ...s, footer: { ...s.footer, note: "持ち主が保存した" }, nav: { ...s.nav, items: [] } }));
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    expect(await publishTo(draft)).toBe(`/admin/lp/${draft}?navAdded=1`);
    const saved = await siteStore.getLpSite();
    expect(saved.nav.items.map((i) => i.to)).toEqual([pageRef(draft)]);
    expect(saved.footer.note).toBe("持ち主が保存した");
    expect(await navIds()).toHaveLength(2); // ホーム + 足したページだけ(持ち主の設定のまま)
  });

  it("(d') lp-site があるときのホームの付け替えも、これまでどおり(前のホームを新しいホームの位置へ)", async () => {
    const [home, a, b] = await mainSite(2);
    await siteStore.updateLpSite((s) => ({ ...s, nav: { ...s.nav, items: [a, b].map((id) => ({ to: pageRef(id), label: "" })) } }));
    await lpActions.setLpHomePage(a, true);
    expect((await siteStore.getLpSite()).nav.items.map((i) => i.to)).toEqual([pageRef(home), pageRef(b)]);
  });

  it("(e) 公開 1 → 2 ページ目の初めての公開(新しいサイト): ナビはホーム + 2 ページ目。lp-site が先に作られていても、無くても同じ形", async () => {
    // lp-site が先にある: 1 ページ目をこの画面から公開(ホームは足さない)→ 2 ページ目を足す
    const top = await store.createLpPage({ title: "トップ", slug: "top", draft: starterDoc() });
    await store.setLpHome(top, true);
    expect(await publishTo(top)).toBeNull();
    const menu = await store.createLpPage({ title: "メニュー", slug: "menu", draft: starterDoc() });
    expect(await publishTo(menu)).toBe(`/admin/lp/${menu}?navAdded=1`);
    expect(await navIds()).toEqual([top, menu]);
    // lp-site が無い(1 ページ目を main で公開した)サイト: 2 ページ目の初公開で、同じ形(ホーム + 2 ページ目)になり、切り替わりを知らせる
    await db.delete(schema.settings);
    const gallery = await store.createLpPage({ title: "ギャラリー", slug: "gallery", draft: starterDoc() });
    await db.delete(schema.lpPages).where(eq(schema.lpPages.id, menu));
    await db.delete(schema.settings);
    expect(await publishTo(gallery)).toBe(`/admin/lp/${gallery}?navShared=2&navLeft=0`);
    expect(await navIds()).toEqual([top, gallery]);
  });

  it("公開 1 ページのサイト(最初の公開)では、共通設定に切り替わらない(知らせも出ない)", async () => {
    const top = await store.createLpPage({ title: "トップ", slug: "top", draft: starterDoc() });
    await store.setLpHome(top, true);
    expect(await publishTo(top)).toBeNull();
    expect((await siteStore.getLpSite()).header).toBeNull();
  });

  it("編集画面からの公開(publishDraft)でも、navShared を返す", async () => {
    const [home, ...rest] = await mainSite(3);
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    const page = (await store.getLpPage(draft))!;
    const r = await editorActions.publishDraft(draft, page.draft, page.updatedAt);
    expect(r).toMatchObject({ ok: true, navShared: { pages: 5, left: 0 } });
    expect(r).not.toHaveProperty("navAdded");
    expect(await navIds()).toHaveLength(5);
    void home;
    void rest;
  });

  it("すでに公開したことのあるページを公開し直しても、lp-site を作らない(公開 HTML を変えない)", async () => {
    const [, a] = await mainSite(3);
    expect(await publishTo(a)).toBeNull();
    expect(await db.query.settings.findFirst()).toBeUndefined();
  });
});

describe("lp-site を初めて作る途中で、持ち主が「ナビ・フッター」で保存を終えたとき(保存直前の読み直し)", () => {
  const publishTo = async (id: number): Promise<string | null> => {
    try {
      await lpActions.publishLp(id);
      return null;
    } catch (e) {
      const digest = (e as { digest?: string }).digest;
      if (digest?.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
      throw e;
    }
  };
  /** main で作ったサイト: ホーム(公開中)+ 公開中のページ n 個(古い順に updatedAt を固定)。lp-site は無い */
  async function mainSite(others: number) {
    const ids: number[] = [];
    for (let i = 0; i <= others; i++) {
      const doc = starterDoc();
      const id = await store.createLpPage({ title: `ページ ${i}`, slug: `p${i}`, draft: doc });
      if (i === 0) await store.setLpHome(id, true);
      await store.publishLpPage(id, doc, "test");
      await db.update(schema.lpPages).set({ updatedAt: `2026-01-01T00:00:${String(10 + i).padStart(2, "0")}.000Z` }).where(eq(schema.lpPages.id, id));
      ids.push(id);
    }
    await db.delete(schema.settings);
    return ids;
  }
  /** 持ち主が別の画面で「自動追加オフ・ナビは選んだ 1 ページ・名前 持ち主」にして保存を終える(本物の saveLpSiteAction) */
  const ownerSaves = (pageId: number, autoAdd = false) => async () => {
    const r = await siteActions.saveLpSiteAction(null, form(DEFAULT_LP_SITE, withNav([pageId], { homeLabel: "持ち主", autoAdd })));
    expect(r?.ok).toContain("保存しました");
  };
  const savedNav = async () => (await siteStore.getLpSite()).nav;
  const itemRefs = async () => (await savedNav()).items.map((i) => i.to);

  it("初めての公開: 持ち主が保存した 1 行・名前・自動追加オフが残り、navShared は返らない(自動追加がオフなので、足しもしない)", async () => {
    const [, a] = await mainSite(2);
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    race.run = ownerSaves(a);
    expect(await publishTo(draft)).toBeNull(); // navShared へは移らない
    expect(race.run).toBeNull(); // 止めた場所で、持ち主の保存が動いた
    const nav = await savedNav();
    expect(nav.items.map((i) => i.to)).toEqual([pageRef(a)]);
    expect(nav.homeLabel).toBe("持ち主");
    expect(nav.autoAdd).toBe(false);
  });

  it("初めての公開: 持ち主が自動追加オンで保存していれば、通常の処理で最後に足し、「ナビに追加しました」(navAdded)へ移る。持ち主の名前・行は残る", async () => {
    const [, a] = await mainSite(2);
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    race.run = ownerSaves(a, true);
    expect(await publishTo(draft)).toBe(`/admin/lp/${draft}?navAdded=1`);
    const nav = await savedNav();
    expect(nav.items.map((i) => i.to)).toEqual([pageRef(a), pageRef(draft)]);
    expect(nav.homeLabel).toBe("持ち主");
    expect(nav.autoAdd).toBe(true);
  });

  it("編集画面からの公開(publishDraft)でも、navShared を返さない(持ち主の保存が残る)", async () => {
    const [, a] = await mainSite(2);
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    const page = (await store.getLpPage(draft))!;
    race.run = ownerSaves(a);
    const r = await editorActions.publishDraft(draft, page.draft, page.updatedAt);
    expect(r).toMatchObject({ ok: true });
    expect(r).not.toHaveProperty("navShared");
    expect(r).not.toHaveProperty("navAdded");
    expect(await itemRefs()).toEqual([pageRef(a)]);
    expect((await savedNav()).homeLabel).toBe("持ち主");
  });

  it("ホームの付け替え: 持ち主の名前・自動追加オフ・選んだ行が残り、navShared へは移らない。前のホームは、通常の付け替えどおりナビに残る", async () => {
    const [home, a, b] = await mainSite(2);
    race.skip = 1; // 1 回目は keepOldHomeInNav の一覧、2 回目が createSharedSite の一覧
    race.run = ownerSaves(a);
    await lpActions.setLpHomePage(b, true); // navShared の redirect は起きない(足りない数も無い)
    expect(race.run).toBeNull();
    const nav = await savedNav();
    expect(nav.homeLabel).toBe("持ち主");
    expect(nav.autoAdd).toBe(false);
    expect(nav.items.map((i) => i.to)).toEqual([pageRef(home), pageRef(a)]);
    expect((await store.getLpPage(b))?.isHome).toBe(true);
  });

  it("ホームの付け替え: 持ち主が選んだ行に新しいホームが入っていれば、通常どおり、前のホームがその位置に入る", async () => {
    const [home, a, b] = await mainSite(2);
    race.skip = 1;
    race.run = ownerSaves(b);
    await lpActions.setLpHomePage(b, true);
    const nav = await savedNav();
    expect(nav.items.map((i) => i.to)).toEqual([pageRef(home)]);
    expect(nav.homeLabel).toBe("持ち主");
    void a;
  });

  it("対照: 保存が間に入らなければ、これまでどおり lp-site を作って navShared へ移る", async () => {
    await mainSite(2);
    const draft = await store.createLpPage({ title: "新しいページ", slug: "new", draft: starterDoc() });
    expect(await publishTo(draft)).toBe(`/admin/lp/${draft}?navShared=4&navLeft=0`);
  });
});
