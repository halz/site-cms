import "server-only";
import { and, count, desc, eq, gte, isNotNull, isNull, lt, lte, ne, not, or, sql, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, googleReviews, instagramMedia, reservations, reservationSources, sales, settings, socialConnections } from "@/db/schema";
import { normalizeSocialApps, normalizeSocialSettings, reviewCutoff, type SocialApps, type SocialSettings } from "@/lib/domain/social";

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
/** 一覧の 1 件。hasImage = false は、画像の URL が返らなかった動画(画像なしの行。LP では代わりのタイルを出す) */
export type ListedInstagramPost = InstagramPost & { hasImage: boolean };

/**
 * 「画像なし」の判定は、ここの 1 か所だけ(行の data の長さが 0)。画像なしの行は、data を長さ 0・content_type を空の文字で保存する
 * (表の形は変えない)。一覧では画像の本体を読まず、長さだけを SQL で調べる
 */
const HAS_IMAGE = sql<boolean>`length(${instagramMedia.data}) > 0`;

/** 取り込み済みの投稿の ID と、画像があるか */
export async function knownMedia(): Promise<Map<string, boolean>> {
  const rows = await db.select({ id: instagramMedia.id, hasImage: HAS_IMAGE }).from(instagramMedia);
  return new Map(rows.map((r) => [r.id, Boolean(r.hasImage)]));
}

export async function insertInstagramMedia(v: InstagramPost & { contentType: string; data: Uint8Array }): Promise<void> {
  await db
    .insert(instagramMedia)
    .values({ ...v, data: Buffer.from(v.data) })
    .onConflictDoNothing();
}

/** 画像の URL が返らない動画を、画像なしの行として保存する(data = 長さ 0・content_type = 空の文字) */
export async function insertImagelessInstagramMedia(v: InstagramPost): Promise<void> {
  await db
    .insert(instagramMedia)
    .values({ ...v, contentType: "", data: Buffer.alloc(0) })
    .onConflictDoNothing();
}

/** 画像なしの行に、あとから取れた画像を入れる(画像のある行は書き換えない) */
export async function setInstagramImage(id: string, contentType: string, data: Uint8Array): Promise<void> {
  await db
    .update(instagramMedia)
    .set({ contentType, data: Buffer.from(data) })
    .where(and(eq(instagramMedia.id, id), not(HAS_IMAGE)));
}

/** キャプション・リンクは投稿後に変わることがあるので、取り込みのたびに上書きする */
export async function updateInstagramMediaMeta(v: InstagramPost): Promise<void> {
  await db.update(instagramMedia).set({ caption: v.caption, permalink: v.permalink }).where(eq(instagramMedia.id, v.id));
}

export async function listInstagramPosts(limit: number): Promise<ListedInstagramPost[]> {
  const rows = await db
    .select({ id: instagramMedia.id, mediaType: instagramMedia.mediaType, caption: instagramMedia.caption, permalink: instagramMedia.permalink, postedAt: instagramMedia.postedAt, hasImage: HAS_IMAGE })
    .from(instagramMedia)
    .orderBy(desc(instagramMedia.postedAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, hasImage: Boolean(r.hasImage) }));
}

/** 配信する画像。画像なしの行は null(404 にする) */
export async function getInstagramImage(id: string) {
  const [row] = await db
    .select({ contentType: instagramMedia.contentType, data: instagramMedia.data })
    .from(instagramMedia)
    .where(and(eq(instagramMedia.id, id), HAS_IMAGE))
    .limit(1);
  return row ?? null;
}

// ---- Google の口コミ ----

export type ReviewRow = typeof googleReviews.$inferSelect;

/** 返ってきた口コミを保存する。fetched_at は「いま」(now はテスト用の引数)。Google が返さなかった行は変えない */
export async function upsertReviews(rows: Omit<ReviewRow, "seenAt" | "fetchedAt">[], at: Date = new Date()): Promise<void> {
  const now = at.toISOString();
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

/** 保存期間(30 日)の中の口コミだけ: fetched_at が境目より前の行は、まだ消えていなくても使わない(読む側の守り) */
const keptSince = (now: Date) => gte(googleReviews.fetchedAt, reviewCutoff(now));

/**
 * fetched_at が 30 日より前の口コミを消す(Google の規約: 保存は 30 日以内)。消す条件は fetched_at だけ(作られた日・更新日・返信の有無では消さない)。
 * ちょうど 30 日前のものは残す。now は引数(テストで時間を待たない)。消した件数を返す
 */
export async function pruneReviews(now: Date = new Date()): Promise<number> {
  const gone = await db.delete(googleReviews).where(lt(googleReviews.fetchedAt, reviewCutoff(now))).returning({ id: googleReviews.id });
  return gone.length;
}

export async function listReviews(filter: "all" | "unreplied" = "all", limit = 200, now: Date = new Date()): Promise<ReviewRow[]> {
  return db
    .select()
    .from(googleReviews)
    .where(and(keptSince(now), filter === "unreplied" ? isNull(googleReviews.replyComment) : undefined))
    .orderBy(desc(googleReviews.createTime))
    .limit(limit);
}

/** LP に出す口コミ: 本文のあるものを新しい順に */
export async function latestReviewsWithText(limit: number, now: Date = new Date()): Promise<ReviewRow[]> {
  return db
    .select()
    .from(googleReviews)
    .where(and(keptSince(now), isNotNull(googleReviews.comment), ne(googleReviews.comment, "")))
    .orderBy(desc(googleReviews.createTime))
    .limit(limit);
}

/** 1 件を読む。保存期間(30 日)を過ぎた行は、まだ消えていなくても「ない」として返す(返信・AI の下書きの入り口なので、古い口コミを使わせない) */
export async function getReview(id: string, now: Date = new Date()): Promise<ReviewRow | null> {
  const [row] = await db
    .select()
    .from(googleReviews)
    .where(and(eq(googleReviews.id, id), keptSince(now)))
    .limit(1);
  return row ?? null;
}

export async function setReviewReply(id: string, comment: string | null): Promise<void> {
  await db
    .update(googleReviews)
    .set({ replyComment: comment, replyUpdateTime: comment ? nowIso() : null })
    .where(eq(googleReviews.id, id));
}

/** 30 日以内の口コミだけを「見た」にする(古い行は一覧に出ていないので、印も付けない) */
export async function markReviewsSeen(now: Date = new Date()): Promise<void> {
  await db.update(googleReviews).set({ seenAt: nowIso() }).where(and(isNull(googleReviews.seenAt), keptSince(now)));
}

export async function reviewSummary(now: Date = new Date()): Promise<{ total: number; average: number | null; unreplied: number; unseen: number }> {
  const [r] = await db
    .select({
      total: count(),
      avg: sql<number | null>`avg(${googleReviews.stars})`,
      unreplied: sql<number>`sum(case when ${googleReviews.replyComment} is null then 1 else 0 end)`,
      unseen: sql<number>`sum(case when ${googleReviews.seenAt} is null then 1 else 0 end)`,
    })
    .from(googleReviews)
    .where(keptSince(now));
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
