import "server-only";
import { and, count, desc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db, lpAssets, lpPages, lpPageVersions } from "@/lp/host/db";
import { lpHost } from "@/lp/host/server";
import { AUTO_CHECKPOINT_KEEP, isVersionKind, type LpVersionKind } from "@/lp/core/history";
import { withToday } from "@/lp/core/today";
import { LP_ASSET_ID_RE, lpAssetUrl, type LpData, type LpDoc, type LpImageType, normalizeLpDoc, offRedirectTarget } from "@/lp/core/doc";
import { type LpNavPage, type LpSite, type LpSiteHeader } from "@/lp/core/site";
import { getHomeHeader, readLpSite } from "@/lp/server/site";
import { getLpSettings } from "@/lp/server/settings";
import { hasSetupMarker, rawSetup, withSetupMarker } from "@/lp/core/setup";
import { parseSetupAi, type SetupAiMark } from "@/lp/core/setup-ai";

/** 公開ページのキャッシュのタグ。LP の公開・設定の変更のたびに消す */
export const LP_CACHE_TAG = "lp";

const nowIso = () => new Date().toISOString();
/** 読んだときの更新時刻より必ず後の時刻(同じミリ秒・時計の戻りでも、1 ms 進める)。かんたん開設の保存だけが使う: 同じ値で 2 回書くと、先に読んだ側の保存も通ってしまうため */
const laterThan = (base: string) => {
  const b = Date.parse(base);
  const now = Date.now();
  return new Date(Number.isFinite(b) && now <= b ? b + 1 : now).toISOString();
};

type Row = typeof lpPages.$inferSelect;
/**
 * setup = 保存してある下書きに、かんたん開設の目印(core/setup.ts)がある。draft(LpDoc)は目印を持たない(正規化で捨てる)。
 * setupAi = AI で作った下書きの「出どころの印」(P11b)。無い・壊れているときは null(印なしの下書きとして扱う)
 */
export type LpPage = Omit<Row, "draft" | "published"> & { draft: LpDoc; published: LpDoc | null; setup: boolean; setupAi: SetupAiMark | null };

const toPage = (r: Row): LpPage => {
  const draft = normalizeLpDoc(r.draft);
  const setup = hasSetupMarker(r.draft);
  return { ...r, draft, published: r.published ? normalizeLpDoc(r.published) : null, setup, setupAi: setup ? parseSetupAi(rawSetup(r.draft), draft) : null };
};

export async function listLpPages(): Promise<LpPage[]> {
  const rows = await db.select().from(lpPages).orderBy(desc(lpPages.isHome), desc(lpPages.updatedAt));
  return rows.map(toPage);
}

/** ナビを決めるのに要るページの情報だけ(中身は読まない)。published = 公開中か */
export async function listLpNavPages(): Promise<LpNavPage[]> {
  const rows = await db
    .select({ id: lpPages.id, slug: lpPages.slug, title: lpPages.title, isHome: lpPages.isHome, published: sql<number>`${lpPages.published} is not null` })
    .from(lpPages)
    .orderBy(desc(lpPages.isHome), desc(lpPages.updatedAt));
  return rows.map((r) => ({ ...r, isHome: Boolean(r.isHome), published: Boolean(r.published) }));
}

/** MyCRM に知らせる「ページの一覧」に要る情報だけ(名前・URL 名・ホームか・公開中か・更新日時。中身は読まない)。ホームが先、あとは更新の新しい順 */
export type LpPageBrief = { slug: string; title: string; isHome: boolean; published: boolean; updatedAt: string };
export async function listLpPageBriefs(): Promise<LpPageBrief[]> {
  const rows = await db
    .select({ slug: lpPages.slug, title: lpPages.title, isHome: lpPages.isHome, published: sql<number>`${lpPages.published} is not null`, updatedAt: lpPages.updatedAt })
    .from(lpPages)
    .orderBy(desc(lpPages.isHome), desc(lpPages.updatedAt));
  return rows.map((r) => ({ ...r, isHome: Boolean(r.isHome), published: Boolean(r.published) }));
}

/** 公開中のページの、一覧に要る情報だけ(sitemap.xml・llms.txt 用)。publishedAt = 公開した日時(公開中の内容を最後に変えた日時) */
export type LpPublishedBrief = { id: number; slug: string; title: string; isHome: boolean; publishedAt: string | null };
export async function listPublishedBriefs(): Promise<LpPublishedBrief[]> {
  const rows = await db
    .select({ id: lpPages.id, slug: lpPages.slug, title: lpPages.title, isHome: lpPages.isHome, publishedAt: lpPages.publishedAt })
    .from(lpPages)
    .where(isNotNull(lpPages.published))
    .orderBy(desc(lpPages.isHome), lpPages.id);
  return rows.map((r) => ({ ...r, isHome: Boolean(r.isHome) }));
}

/** 公開中のページのうち、その種類のセクション(表示しているもの)を持つページの URL 名(飲食店のメニューのページを探すのに使う) */
export async function publishedPagesWithSection(type: string): Promise<{ slug: string; isHome: boolean }[]> {
  const rows = await db.select({ slug: lpPages.slug, published: lpPages.published, isHome: lpPages.isHome }).from(lpPages).where(isNotNull(lpPages.published));
  return rows.filter((r) => r.published && normalizeLpDoc(r.published).sections.some((s) => s.type === type && !s.hidden)).map((r) => ({ slug: r.slug, isHome: Boolean(r.isHome) }));
}

/** そのページを、これまでに公開したことがあるか(公開の履歴がある)。「初めて公開したとき」だけナビに足すために使う */
export async function hasPublishedBefore(pageId: number): Promise<boolean> {
  const row = await db.query.lpPageVersions.findFirst({ where: and(eq(lpPageVersions.pageId, pageId), eq(lpPageVersions.kind, "publish")), columns: { id: true } });
  return Boolean(row);
}

export async function getLpPage(id: number): Promise<LpPage | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await db.query.lpPages.findFirst({ where: eq(lpPages.id, id) });
  return row ? toPage(row) : null;
}

export async function findLpPageBySlug(slug: string): Promise<LpPage | null> {
  const row = await db.query.lpPages.findFirst({ where: eq(lpPages.slug, slug) });
  return row ? toPage(row) : null;
}

export async function createLpPage(v: { title: string; slug: string; draft: LpDoc }): Promise<number> {
  const [row] = await db.insert(lpPages).values({ ...v, updatedAt: nowIso() }).returning({ id: lpPages.id });
  return row.id;
}

export async function updateLpPage(id: number, v: Partial<Pick<Row, "title" | "slug" | "draft">>): Promise<void> {
  await db.update(lpPages).set({ ...v, updatedAt: nowIso() }).where(eq(lpPages.id, id));
}

/**
 * 編集画面からの下書きの保存。読み込んだときから誰も保存していない(updatedAt が同じ)ときだけ保存する。
 * 戻り値: 新しい updatedAt / "conflict" = ほかの画面で先に保存された / "missing" = 削除された
 */
export async function saveLpDraftIfUnchanged(id: number, draft: LpDoc, baseUpdatedAt: string): Promise<string | "conflict" | "missing"> {
  const at = nowIso();
  const rows = await db
    .update(lpPages)
    .set({ draft, updatedAt: at })
    .where(and(eq(lpPages.id, id), eq(lpPages.updatedAt, baseUpdatedAt)))
    .returning({ id: lpPages.id });
  if (rows.length) return at;
  return (await getLpPage(id)) ? "conflict" : "missing";
}

// ---- かんたん開設(目印の付いた下書き。目印は DB の列ではなく、下書きの JSON の中の setup。core/setup.ts) ----
// 目印を付ける・目印のページを書き換えるのは、この 3 つだけ。ほかの保存・公開は normalizeLpDoc を通るので、目印は必ず外れる

/** 一意制約(URL 名の重複)の違反か。ドライバーによって、原因が cause の中にあるので、たどって見る */
function isSlugConflict(e: unknown): boolean {
  for (let x = e, i = 0; x && i < 5; i++, x = (x as { cause?: unknown }).cause) {
    const msg = String((x as { message?: unknown }).message ?? x);
    if (/UNIQUE/i.test(msg) && /slug/i.test(msg)) return true;
  }
  return false;
}

/** かんたん開設の下書きを作る(目印を付けて入れる)。URL 名がすでに使われていたら "slug"(呼び出し側が別の名前で作り直す) */
export async function createSetupPage(v: { title: string; slug: string; draft: LpDoc }): Promise<number | "slug"> {
  try {
    const [row] = await db
      .insert(lpPages)
      .values({ ...v, draft: withSetupMarker(v.draft) as LpDoc, updatedAt: nowIso() })
      .returning({ id: lpPages.id });
    return row.id;
  } catch (e) {
    if (isSlugConflict(e)) return "slug";
    throw e;
  }
}

export type SetupSaveResult = string | "conflict" | "missing" | "notSetup";

/**
 * 目印の付いたページの下書きを書き換える。読み込んだときから変わっていない(updatedAt が同じ)ときだけ、
 * しかも、いま保存してある下書きに目印があるときだけ書く(SQL の条件で見る。目印の無いページには、書けない)。
 * finish = true は、目印を外して書く(「編集画面で開く」)。false は目印を付け直して書く(ai = 出どころの印。渡したときだけ付く。写真の追加・外すは、いまの印をそのまま渡す)。
 * 戻り値: 新しい updatedAt / "conflict" = ほかで先に保存された / "missing" = 削除された / "notSetup" = かんたん開設のページではない
 */
export async function saveSetupDraft(id: number, draft: LpDoc, baseUpdatedAt: string, opts: { finish?: boolean; ai?: SetupAiMark | null } = {}): Promise<SetupSaveResult> {
  const at = laterThan(baseUpdatedAt);
  const doc = opts.finish ? normalizeLpDoc(draft) : (withSetupMarker(normalizeLpDoc(draft), opts.ai) as LpDoc);
  const rows = await db
    .update(lpPages)
    .set({ draft: doc, updatedAt: at })
    .where(and(eq(lpPages.id, id), eq(lpPages.updatedAt, baseUpdatedAt), sql`json_extract(${lpPages.draft}, '$.setup.v') = 1`))
    .returning({ id: lpPages.id });
  if (rows.length) return at;
  const now = await getLpPage(id);
  if (!now) return "missing";
  return now.setup ? "conflict" : "notSetup";
}

/** 下書きを公開する(公開中の内容を置き換え、履歴に 1 件残す)。新しい updatedAt を返す */
export async function publishLpPage(id: number, doc: LpDoc, actor: string): Promise<string> {
  const at = nowIso();
  await db.transaction(async (tx) => {
    await tx.update(lpPages).set({ draft: doc, published: doc, publishedAt: at, updatedAt: at }).where(eq(lpPages.id, id));
    await tx.insert(lpPageVersions).values({ pageId: id, doc, actor, kind: "publish" });
  });
  return at;
}

export async function unpublishLpPage(id: number): Promise<void> {
  await db.update(lpPages).set({ published: null, publishedAt: null, updatedAt: nowIso() }).where(eq(lpPages.id, id));
}

/** 独自ドメインのトップに出す LP を決める(1 件だけ。on = false なら指定を外す) */
export async function setLpHome(id: number, on: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    if (on) await tx.update(lpPages).set({ isHome: false }).where(ne(lpPages.id, id));
    await tx.update(lpPages).set({ isHome: on, updatedAt: nowIso() }).where(eq(lpPages.id, id));
  });
}

export async function deleteLpPage(id: number): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(lpPageVersions).where(eq(lpPageVersions.pageId, id));
    await tx.delete(lpAssets).where(eq(lpAssets.pageId, id));
    await tx.delete(lpPages).where(eq(lpPages.id, id));
  });
}

// ---- 履歴(公開した版と保存点) ----

export async function insertLpVersion(pageId: number, doc: LpDoc, actor: string, kind: LpVersionKind, label: string | null = null): Promise<number> {
  const [row] = await db.insert(lpPageVersions).values({ pageId, doc, actor, kind, label }).returning({ id: lpPageVersions.id });
  return row.id;
}

export type LpVersionSummary = { id: number; kind: LpVersionKind; label: string | null; actor: string; createdAt: string; sections: number };

/** 履歴の一覧(新しい順。内容は含めない) */
export async function listLpVersions(pageId: number, limit = 100): Promise<LpVersionSummary[]> {
  const rows = await db.select().from(lpPageVersions).where(eq(lpPageVersions.pageId, pageId)).orderBy(desc(lpPageVersions.id)).limit(limit);
  return rows.map((r) => ({
    id: r.id,
    kind: isVersionKind(r.kind) ? r.kind : "publish",
    label: r.label,
    actor: r.actor,
    createdAt: r.createdAt,
    sections: normalizeLpDoc(r.doc).sections.length,
  }));
}

export async function getLpVersion(pageId: number, versionId: number) {
  if (!Number.isInteger(versionId) || versionId <= 0) return null;
  const row = await db.query.lpPageVersions.findFirst({ where: and(eq(lpPageVersions.id, versionId), eq(lpPageVersions.pageId, pageId)) });
  return row ? { ...row, kind: isVersionKind(row.kind) ? row.kind : ("publish" as const), doc: normalizeLpDoc(row.doc) } : null;
}

/** いちばん新しい履歴の日時(無ければ null) */
export async function latestLpVersionAt(pageId: number): Promise<string | null> {
  const row = await db.query.lpPageVersions.findFirst({ where: eq(lpPageVersions.pageId, pageId), orderBy: [desc(lpPageVersions.id)], columns: { createdAt: true } });
  return row?.createdAt ?? null;
}

/** 自動の保存点は新しい AUTO_CHECKPOINT_KEEP 個だけ残す(公開した版・手で作った保存点は消さない) */
export async function pruneAutoVersions(pageId: number, keep = AUTO_CHECKPOINT_KEEP): Promise<void> {
  const rows = await db
    .select({ id: lpPageVersions.id })
    .from(lpPageVersions)
    .where(and(eq(lpPageVersions.pageId, pageId), eq(lpPageVersions.kind, "auto")))
    .orderBy(desc(lpPageVersions.id));
  const old = rows.slice(keep).map((r) => r.id);
  if (old.length) await db.delete(lpPageVersions).where(inArray(lpPageVersions.id, old));
}

// ---- 写真 ----

export async function countLpAssets(pageId: number): Promise<number> {
  const [{ n }] = await db.select({ n: count() }).from(lpAssets).where(eq(lpAssets.pageId, pageId));
  return n;
}

/** 写真を保存して、その URL を返す */
export async function insertLpAsset(pageId: number, contentType: LpImageType, data: Uint8Array): Promise<string> {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  await db.insert(lpAssets).values({ id, pageId, contentType, size: data.length, data: Buffer.from(data) });
  return lpAssetUrl(id);
}

export async function getLpAsset(id: string) {
  if (!LP_ASSET_ID_RE.test(id)) return null;
  return (await db.query.lpAssets.findFirst({ where: eq(lpAssets.id, id) })) ?? null;
}

export type PublicLp =
  | { kind: "off"; redirectTo: string | null } // LP 機能がオフ(転送先があればそこへ、なければ 404)
  | { kind: "missing" } // その URL 名の LP が無い・公開していない
  | { kind: "ok"; id: number; title: string; doc: LpDoc; data: LpData; site: LpSite; siteSaved: boolean; pages: LpNavPage[]; homeHeader: LpSiteHeader | null };

async function loadPublicLp(slug: string | null): Promise<PublicLp> {
  const s = await getLpSettings();
  if (!s.enabled) return { kind: "off", redirectTo: offRedirectTarget(s) };
  const row = await db.query.lpPages.findFirst({ where: slug == null ? eq(lpPages.isHome, true) : eq(lpPages.slug, slug) });
  if (!row?.published) return { kind: "missing" };
  // ナビとフッターに使う、サイト共通の設定と、公開しているページの一覧(中身は読まない)
  const published = await db.select({ id: lpPages.id, slug: lpPages.slug, title: lpPages.title, isHome: lpPages.isHome }).from(lpPages).where(isNotNull(lpPages.published));
  const pages: LpNavPage[] = published.map((p) => ({ ...p, isHome: Boolean(p.isHome), published: true }));
  const { site, saved: siteSaved } = await readLpSite();
  // 共通のヘッダーの設定がまだ無いとき(複数ページ)だけ使う、ホームの公開中のヘッダー
  const homeHeader = site.header ? null : await getHomeHeader();
  return { kind: "ok", id: row.id, title: row.title, doc: normalizeLpDoc(row.published), data: await lpHost.data.load({ live: true }), site, siteSaved, pages, homeHeader };
}

/**
 * 公開ページの内容(slug = null は「ホーム」の LP)。
 * お客様が何度開いても DB を読みにいかないよう 60 秒キャッシュする。LP の公開・設定の変更ではすぐ消す(LP_CACHE_TAG)。
 * メニューや店舗情報の変更は、すぐには反映されない。作ってから 60 秒たつと「作り直してよい」状態になり、そのあとの最初の 1 回は
 * 古い値を返しながら、裏で作り直す(作り直しが終われば、次の 1 回から新しい値になる)。
 */
const getPublicLpCached = unstable_cache(loadPublicLp, ["lp-public"], { tags: [LP_CACHE_TAG], revalidate: 60 });

/**
 * 公開ページに出す内容。キャッシュの中身に、いまの日本時間の「今日」を重ねて返す。
 * unstable_cache は、期限が切れたあとの最初の 1 回は古い値を返す(裏で作り直す)ので、「今日」をキャッシュの中で決めると、
 * 日付が変わったあとも前日の判定(お知らせの「古くなったら隠す」)で出てしまう。「今日」だけは、表示のたびにキャッシュの外で決める。
 * 逆に、お知らせの出し入れ以外(店舗情報・メニューなど)は、これまでどおり 60 秒たったあとの最初の 1 回は古い値を返し、
 * 裏で作り直した値が次の 1 回から出る
 */
export async function getPublicLp(slug: string | null, now: Date = new Date()): Promise<PublicLp> {
  const lp = await getPublicLpCached(slug);
  if (lp.kind !== "ok") return lp;
  const data = withToday(lp.data, now);
  // Places の道の口コミをブラウザが読みに行くのは、公開ページだけ(編集画面・プレビューは目印だけ)
  const g = data.googleReviews;
  return { ...lp, data: g?.via === "places" ? { ...data, googleReviews: { ...g, load: true } } : data };
}
