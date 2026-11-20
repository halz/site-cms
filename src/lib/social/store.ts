import "server-only";
import { and, count, desc, eq, gte, isNotNull, isNull, lt, lte, ne, or, sql, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, googleReviews, instagramMedia, reservations, reservationSources, sales, settings, socialConnections } from "@/db/schema";
import { normalizeSocialApps, normalizeSocialSettings, type SocialApps, type SocialSettings } from "@/lib/domain/social";

// Instagram・Google 連携の保存先(設定・接続・取り込んだ投稿と口コミ・予約の経路)

const KEY = "social";
const nowIso = () => new Date().toISOString();

export async function getSocialSettings(): Promise<SocialSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, KEY) });
  return normalizeSocialSettings(row?.value);
}

export async function saveSocialSettings(value: SocialSettings): Promise<void> {
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- 提供側の設定(アプリの ID・シークレット・API キー。Godmode が画面で入れる) ----

const APPS_KEY = "social_apps";

export async function getSocialApps(): Promise<SocialApps> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, APPS_KEY) });
  return normalizeSocialApps(row?.value);
}

export async function saveSocialApps(value: SocialApps): Promise<void> {
  await db.insert(settings).values({ key: APPS_KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- 接続 ----

export type SocialProvider = "instagram" | "google";
export type Connection = typeof socialConnections.$inferSelect;

export async function getConnection(provider: SocialProvider): Promise<Connection | null> {
  return (await db.query.socialConnections.findFirst({ where: eq(socialConnections.provider, provider) })) ?? null;
}

export async function saveConnection(v: Omit<Connection, "connectedAt" | "updatedAt" | "lastSyncAt" | "syncStartedAt" | "lastError">): Promise<void> {
  const now = nowIso();
  const row = { ...v, lastError: null, syncStartedAt: null, updatedAt: now };
  await db
    .insert(socialConnections)
    .values({ ...row, connectedAt: now })
    .onConflictDoUpdate({ target: socialConnections.provider, set: { ...row, connectedAt: now, lastSyncAt: null } });
}

export async function updateConnection(provider: SocialProvider, patch: Partial<Omit<Connection, "provider">>): Promise<void> {
  await db
    .update(socialConnections)
    .set({ ...patch, updatedAt: nowIso() })
    .where(eq(socialConnections.provider, provider));
}

export async function deleteConnection(provider: SocialProvider): Promise<void> {
  await db.delete(socialConnections).where(eq(socialConnections.provider, provider));
  if (provider === "google") await db.delete(googleReviews);
}

/**
 * 取り込みを始めてよいか(同時に何度も取り込まないための目印を付ける)。
 * 前回の取り込みが staleMinutes 分以内なら始めない(force なら目印だけ確かめる)
 */
export async function claimSync(provider: SocialProvider, staleMinutes: number, force = false): Promise<boolean> {
  const now = new Date();
  const lockLimit = new Date(now.getTime() - 5 * 60_000).toISOString(); // 5 分たっても終わらない取り込みは無かったことにする
  const fresh = new Date(now.getTime() - staleMinutes * 60_000).toISOString();
  const res = await db
    .update(socialConnections)
    .set({ syncStartedAt: now.toISOString() })
    .where(
      and(
        eq(socialConnections.provider, provider),
        or(isNull(socialConnections.syncStartedAt), lt(socialConnections.syncStartedAt, lockLimit)),
        force ? undefined : or(isNull(socialConnections.lastSyncAt), lt(socialConnections.lastSyncAt, fresh)),
      ),
    )
    .returning({ p: socialConnections.provider });
  return res.length > 0;
}

export async function finishSync(provider: SocialProvider, error: string | null): Promise<void> {
  await updateConnection(provider, error ? { syncStartedAt: null, lastError: error.slice(0, 300) } : { syncStartedAt: null, lastError: null, lastSyncAt: nowIso() });
}

// ---- Instagram の投稿 ----

export type InstagramPost = { id: string; mediaType: string; caption: string | null; permalink: string; postedAt: string };

export async function knownMediaIds(): Promise<Set<string>> {
  const rows = await db.select({ id: instagramMedia.id }).from(instagramMedia);
  return new Set(rows.map((r) => r.id));
}

export async function insertInstagramMedia(v: InstagramPost & { contentType: string; data: Uint8Array }): Promise<void> {
  await db
    .insert(instagramMedia)
    .values({ ...v, data: Buffer.from(v.data) })
    .onConflictDoNothing();
}

/** キャプション・リンクは投稿後に変わることがあるので、取り込みのたびに上書きする */
export async function updateInstagramMediaMeta(v: InstagramPost): Promise<void> {
  await db.update(instagramMedia).set({ caption: v.caption, permalink: v.permalink }).where(eq(instagramMedia.id, v.id));
}

export async function listInstagramPosts(limit: number): Promise<InstagramPost[]> {
  return db
    .select({ id: instagramMedia.id, mediaType: instagramMedia.mediaType, caption: instagramMedia.caption, permalink: instagramMedia.permalink, postedAt: instagramMedia.postedAt })
    .from(instagramMedia)
    .orderBy(desc(instagramMedia.postedAt))
    .limit(limit);
}

export async function getInstagramImage(id: string) {
  return (await db.query.instagramMedia.findFirst({ where: eq(instagramMedia.id, id), columns: { contentType: true, data: true } })) ?? null;
}

// ---- Google の口コミ ----

export type ReviewRow = typeof googleReviews.$inferSelect;

export async function upsertReviews(rows: Omit<ReviewRow, "seenAt" | "fetchedAt">[]): Promise<void> {
  const now = nowIso();
  for (const r of rows) {
    await db
      .insert(googleReviews)
      .values({ ...r, fetchedAt: now })
      .onConflictDoUpdate({
        target: googleReviews.id,
        set: { stars: r.stars, comment: r.comment, reviewerName: r.reviewerName, updateTime: r.updateTime, replyComment: r.replyComment, replyUpdateTime: r.replyUpdateTime, fetchedAt: now },
      });
  }
}

export async function listReviews(filter: "all" | "unreplied" = "all", limit = 200): Promise<ReviewRow[]> {
  return db
    .select()
    .from(googleReviews)
    .where(filter === "unreplied" ? isNull(googleReviews.replyComment) : undefined)
    .orderBy(desc(googleReviews.createTime))
    .limit(limit);
}

/** LP に出す口コミ: 本文のあるものを新しい順に */
export async function latestReviewsWithText(limit: number): Promise<ReviewRow[]> {
  return db
    .select()
    .from(googleReviews)
    .where(and(isNotNull(googleReviews.comment), ne(googleReviews.comment, "")))
    .orderBy(desc(googleReviews.createTime))
    .limit(limit);
}

export async function getReview(id: string): Promise<ReviewRow | null> {
  return (await db.query.googleReviews.findFirst({ where: eq(googleReviews.id, id) })) ?? null;
}

export async function setReviewReply(id: string, comment: string | null): Promise<void> {
  await db
    .update(googleReviews)
    .set({ replyComment: comment, replyUpdateTime: comment ? nowIso() : null })
    .where(eq(googleReviews.id, id));
}

export async function markReviewsSeen(): Promise<void> {
  await db.update(googleReviews).set({ seenAt: nowIso() }).where(isNull(googleReviews.seenAt));
}

export async function reviewSummary(): Promise<{ total: number; average: number | null; unreplied: number; unseen: number }> {
  const [r] = await db
    .select({
      total: count(),
      avg: sql<number | null>`avg(${googleReviews.stars})`,
      unreplied: sql<number>`sum(case when ${googleReviews.replyComment} is null then 1 else 0 end)`,
      unseen: sql<number>`sum(case when ${googleReviews.seenAt} is null then 1 else 0 end)`,
    })
    .from(googleReviews);
  return { total: r.total, average: r.avg == null ? null : Math.round(r.avg * 10) / 10, unreplied: Number(r.unreplied ?? 0), unseen: Number(r.unseen ?? 0) };
}

// ---- 予約の経路 ----

/** 予約に経路を記録し、お客様の「来店のきっかけ」が空なら埋める */
export async function recordReservationSource(reservationId: number, customerId: number, source: string, customerSource: string): Promise<void> {
  await db.insert(reservationSources).values({ reservationId, source }).onConflictDoNothing();
  await db
    .update(customers)
    .set({ source: customerSource })
    .where(and(eq(customers.id, customerId), or(isNull(customers.source), eq(customers.source, ""))));
}

/** 期間内(予約日)の Web 予約を、経路ごとに数える(お断りしたものは除く)。visited = 来店済み、sales = その予約の会計の合計 */
export async function bookingsBySource(from: string, to: string): Promise<{ source: string | null; bookings: number; visited: number; sales: number }[]> {
  const rows = await db
    .select({
      source: reservationSources.source,
      bookings: count(),
      visited: sql<number>`sum(case when ${reservations.status} = 'done' then 1 else 0 end)`,
      sales: sum(sales.total),
    })
    .from(reservations)
    .leftJoin(reservationSources, eq(reservationSources.reservationId, reservations.id))
    .leftJoin(sales, eq(sales.reservationId, reservations.id))
    .where(and(eq(reservations.channel, "web"), ne(reservations.status, "declined"), gte(reservations.date, from), lte(reservations.date, to)))
    .groupBy(reservationSources.source);
  return rows.map((r) => ({ source: r.source, bookings: r.bookings, visited: Number(r.visited ?? 0), sales: Number(r.sales ?? 0) }));
}
