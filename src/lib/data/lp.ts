import "server-only";
import { and, count, desc, eq, gte, inArray, ne } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/db/client";
import { auditLogs, lpAssets, lpPages, lpPageVersions } from "@/db/schema";
import { AUTO_CHECKPOINT_KEEP, isVersionKind, type LpVersionKind } from "@/lib/domain/lp-history";
import { LP_ASSET_ID_RE, lpAssetUrl, type LpData, type LpDoc, type LpImageType, normalizeLpDoc, offRedirectTarget } from "@/lib/domain/lp";
import { getActiveMenus } from "@/lib/data/menus";
import { getPromotions, toRule } from "@/lib/data/promotions";
import { isPromoAvailable } from "@/lib/domain/promotions";
import { jstDate } from "@/lib/domain/time";
import { listStaff } from "@/lib/data/staff";
import { withBookingSource } from "@/lib/domain/social";
import { loadSocialLpData } from "@/lib/social/lp-data";
import { getLpSettings } from "@/lib/lp/settings";
import { getBookingSettings, getSettings } from "@/lib/settings";

/** 公開ページのキャッシュのタグ。LP の公開・設定の変更のたびに消す */
export const LP_CACHE_TAG = "lp";

const nowIso = () => new Date().toISOString();

type Row = typeof lpPages.$inferSelect;
export type LpPage = Omit<Row, "draft" | "published"> & { draft: LpDoc; published: LpDoc | null };

const toPage = (r: Row): LpPage => ({ ...r, draft: normalizeLpDoc(r.draft), published: r.published ? normalizeLpDoc(r.published) : null });

export async function listLpPages(): Promise<LpPage[]> {
  const rows = await db.select().from(lpPages).orderBy(desc(lpPages.isHome), desc(lpPages.updatedAt));
  return rows.map(toPage);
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

/** 今月(日本時間)に LP の AI 編集を使った回数。監査ログの「lp.ai_edit」と、口コミの返信の AI 下書き「social.review_ai」を数える */
export async function countLpAiThisMonth(now = new Date()): Promise<number> {
  const jst = new Date(now.getTime() + 9 * 3600_000);
  const monthStartUtc = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), 1) - 9 * 3600_000).toISOString();
  const [{ n }] = await db.select({ n: count() }).from(auditLogs).where(and(inArray(auditLogs.action, ["lp.ai_edit", "social.review_ai"]), gte(auditLogs.createdAt, monthStartUtc)));
  return n;
}

/** 同じ人が同じ操作を最近(since 以降)記録したか。自動保存のたびに監査ログが増えないようにまとめるのに使う */
export async function hasRecentAudit(action: string, targetId: number, actor: string, sinceIso: string): Promise<boolean> {
  const row = await db.query.auditLogs.findFirst({
    where: and(eq(auditLogs.action, action), eq(auditLogs.targetType, "lp"), eq(auditLogs.targetId, targetId), eq(auditLogs.actor, actor), gte(auditLogs.createdAt, sinceIso)),
    columns: { id: true },
  });
  return row != null;
}

/** 「設定」から LP に自動で反映する内容(店舗情報・メニュー・スタッフ・Web 予約) */
export async function loadLpData(): Promise<LpData> {
  const [shop, booking, menus, staff, lp, promos] = await Promise.all([getSettings(), getBookingSettings(), getActiveMenus(), listStaff(), getLpSettings(), getPromotions()]);
  const today = jstDate();
  const social = await loadSocialLpData({ name: shop.shopName, address: shop.shopAddress });
  return {
    shop: { name: shop.shopName, phone: shop.shopPhone, address: shop.shopAddress, openMin: shop.openMin, closeMin: shop.closeMin, closedWeekdays: shop.closedWeekdays },
    menus: menus.map((m) => ({ id: m.id, name: m.name, category: m.category, price: m.price, durationMin: m.durationMin, description: m.description })),
    staff: staff.map((s) => ({ id: s.id, name: s.name, role: s.role, instagram: social.staffInstagram[String(s.id)] ?? null })),
    // 独自ドメインの LP からは管理画面のドメインの予約ページへ移る(LINE ログインの戻り先がそのドメインのため)。
    // ?from=lp で「LP から来た予約」として数える(口コミ・集客の画面)
    booking: { enabled: booking.enabled, url: withBookingSource(`${lp.adminOrigin ?? ""}/book`, "lp") },
    map: social.map,
    instagram: social.instagram,
    reviewUrl: social.reviewUrl,
    googleReviews: social.googleReviews,
    // いま使えるプロモーションだけ(停止中・期間外は出さない)
    promotions: promos
      .filter((p) => isPromoAvailable(toRule(p), today))
      .map((p) => {
        const rule = toRule(p);
        const menuOf = (id: number) => p.items.find((i) => i.menuId === id)?.menu;
        return {
          id: p.id,
          name: p.name,
          setPrice: p.setPrice,
          regularPrice: rule.slots.reduce((sum, slot) => sum + Math.max(0, ...slot.map((id) => menuOf(id)?.price ?? 0)), 0),
          menuText: rule.slots.map((slot) => slot.map((id) => menuOf(id)?.name ?? "").filter(Boolean).join(" / ")).join(" ＋ "),
          startDate: p.startDate,
          endDate: p.endDate,
        };
      }),
  };
}

export type PublicLp =
  | { kind: "off"; redirectTo: string | null } // LP 機能がオフ(転送先があればそこへ、なければ 404)
  | { kind: "missing" } // その URL 名の LP が無い・公開していない
  | { kind: "ok"; title: string; doc: LpDoc; data: LpData };

async function loadPublicLp(slug: string | null): Promise<PublicLp> {
  const s = await getLpSettings();
  if (!s.enabled) return { kind: "off", redirectTo: offRedirectTarget(s) };
  const row = await db.query.lpPages.findFirst({ where: slug == null ? eq(lpPages.isHome, true) : eq(lpPages.slug, slug) });
  if (!row?.published) return { kind: "missing" };
  return { kind: "ok", title: row.title, doc: normalizeLpDoc(row.published), data: await loadLpData() };
}

/**
 * 公開ページの内容(slug = null は「ホーム」の LP)。
 * お客様が何度開いても DB を読みにいかないよう 60 秒キャッシュする。LP の公開・設定の変更ではすぐ消す(LP_CACHE_TAG)。
 * メニューや店舗情報の変更は、最長 60 秒で反映される。
 */
export const getPublicLp = unstable_cache(loadPublicLp, ["lp-public"], { tags: [LP_CACHE_TAG], revalidate: 60 });
