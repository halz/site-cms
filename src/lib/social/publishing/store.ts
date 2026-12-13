import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { publishingAccounts as accounts, publishingPosts as posts } from "@/db/schema";
import type { Provider, SocialAccount } from "./providers";

function key() {
  const hex = process.env.SOCIAL_ENCRYPTION_KEY;
  if (!hex || !/^[a-f\d]{64}$/i.test(hex)) throw new Error("SNS 投稿用の暗号化キーが未設定です");
  return Buffer.from(hex, "hex");
}

function accountWhere(provider: Provider, id: string) {
  return and(eq(accounts.provider, provider), eq(accounts.accountId, id));
}

// 送信先を認証データに含め、別アカウントとの暗号文の入れ替えも検出する。
function seal(account: SocialAccount) {
  const { provider, accountId, displayName, expiresAt } = account;
  if (!accountId || !account.accessToken) throw new Error("SNS の認可情報が不足しています");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(JSON.stringify([provider, accountId])));
  const data = Buffer.concat([cipher.update(JSON.stringify(account)), cipher.final()]);
  const ciphertext = Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
  return { provider, accountId, displayName, expiresAt: expiresAt ?? null, ciphertext };
}

export async function putAccount(account: SocialAccount) {
  const values = seal(account);
  await db.insert(accounts).values(values)
    .onConflictDoUpdate({ target: [accounts.provider, accounts.accountId], set: values });
}

export async function listAccounts() {
  const rows = await db.select({
    provider: accounts.provider, accountId: accounts.accountId,
    displayName: accounts.displayName, expiresAt: accounts.expiresAt,
  }).from(accounts).orderBy(asc(accounts.id));
  return rows.map((r) => ({ ...r, expiresAt: r.expiresAt ?? undefined }));
}

async function load(provider: Provider, accountId: string) {
  const [row] = await db.select().from(accounts).where(accountWhere(provider, accountId));
  if (!row) return null;
  const b = Buffer.from(row.ciphertext, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  decipher.setAAD(Buffer.from(JSON.stringify([provider, accountId])));
  decipher.setAuthTag(b.subarray(12, 28));
  const account: SocialAccount = JSON.parse(Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]).toString());
  return { account, ciphertext: row.ciphertext };
}

export async function readAccount(provider: Provider, accountId: string) {
  return (await load(provider, accountId))?.account ?? null;
}

export async function accountForDispatch(provider: Provider, accountId: string, refresh: (a: SocialAccount) => Promise<SocialAccount>) {
  const row = await load(provider, accountId);
  if (!row) throw new Error("接続が解除されています");
  const { account } = row;
  const early = provider === "x" ? 300_000 : provider === "instagram" && !account.unified ? 7 * 86400_000 : 0;
  if (!account.expiresAt || account.expiresAt > Date.now() + early) return account;
  const updated = await refresh(account);
  if (updated.provider !== provider || updated.accountId !== accountId) throw new Error("送信先が変更されました");
  // 更新の間に再接続されたら、新しい認可を上書きしない。
  const result = await db.update(accounts).set(seal(updated))
    .where(and(accountWhere(provider, accountId), eq(accounts.ciphertext, row.ciphertext)));
  if (!result.rowsAffected) throw new Error("認可情報が変更されました");
  return updated;
}

export async function deleteAccount(provider: Provider, accountId: string) {
  const target = and(eq(posts.provider, provider), eq(posts.accountId, accountId));
  await db.transaction(async (tx) => {
    await tx.update(posts).set({ status: "cancelled" })
      .where(and(target, inArray(posts.status, ["draft", "scheduled"])));
    const [busy] = await tx.select({ id: posts.id }).from(posts)
      .where(and(target, eq(posts.status, "publishing"))).limit(1);
    if (busy) throw new Error("投稿処理中です。完了後に接続を解除してください");
    await tx.delete(accounts).where(accountWhere(provider, accountId));
  });
}

type Draft = { provider: Provider; accountId: string; text: string; imageUrl?: string | null };

export async function createDraft(input: Draft) {
  const { provider, accountId } = input;
  const text = input.text.trim();
  const imageUrl = input.imageUrl?.trim() || null;
  const limit = { instagram: 2200, facebook: 5000, x: 280 }[provider];
  if (!text || [...text].length > limit) throw new Error(`本文は1〜${limit}文字で入力してください`);
  if (provider === "instagram" && !imageUrl) throw new Error("Instagram には画像が必要です");
  if (provider === "x" && imageUrl) throw new Error("X は本文のみ対応しています");
  if (imageUrl) {
    const url = URL.parse(imageUrl);
    if (!url || url.protocol !== "https:" || url.username || url.password || imageUrl.length > 2048)
      throw new Error("公開画像の HTTPS URL を入力してください");
  }

  // 認可の有無の確認と作成を一命令にし、接続解除との競合を防ぐ。
  const [row] = await db.all<{ id: number }>(sql`
    INSERT INTO publishing_posts (provider, account_id, text, image_url)
    SELECT provider, account_id, ${text}, ${imageUrl}
    FROM publishing_accounts WHERE provider = ${provider} AND account_id = ${accountId}
    RETURNING id
  `);
  if (!row) throw new Error("投稿先を接続してください");
  return row.id;
}

export async function listPosts() {
  return db.select().from(posts).orderBy(desc(posts.id));
}

export async function approvePost(id: number, scheduledAt: string) {
  const time = Date.parse(scheduledAt);
  if (!Number.isFinite(time) || !/(?:Z|[+-]\d\d:\d\d)$/.test(scheduledAt))
    throw new Error("日時を確認してください");
  const result = await db.update(posts).set({ status: "scheduled", scheduledAt: new Date(time).toISOString() })
    .where(and(eq(posts.id, id), eq(posts.status, "draft")));
  if (!result.rowsAffected) throw new Error("この下書きは承認できません");
}

export async function cancelPost(id: number) {
  const result = await db.update(posts).set({ status: "cancelled" })
    .where(and(eq(posts.id, id), inArray(posts.status, ["draft", "scheduled"])));
  if (!result.rowsAffected) throw new Error("この投稿は取り消せません");
}
