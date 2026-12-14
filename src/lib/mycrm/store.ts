import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import type { FailKind } from "./format";
import { type MycrmSnapshot, storedSnapshotSchema } from "./schema";

// MyCRM 連携の保存(設定テーブルの 3 行。新しい表は作らない)
//   mycrm        = { enabled, url(origin) }
//   mycrm_key    = { key, last4 }   キーだけ別の行にする(公開ページの経路からは、キーの行を読まない)
//   mycrm_import = { origin, fetchedAt, data, lastAttemptAt, lastError, syncId, syncStartedAt }
// キーは、この行以外のどこにも書かない(画面・ブラウザーへ送る内容・ログ・監査ログに出さない)

export const CONN_KEY = "mycrm";
export const KEY_KEY = "mycrm_key";
export const IMPORT_KEY = "mycrm_import";
export const FRESH_MINUTES = 10; // これより新しい取り込みがあれば、公開ページの表示後には取り込み直さない
export const LOCK_MINUTES = 5; // 5 分たっても終わらない取り込みは、無かったことにする
export const STALE_WARN_HOURS = 24;

export type MycrmConn = { enabled: boolean; url: string };
export type ImportError = { kind: FailKind; status?: number; at: string };
export type ImportRow = {
  origin: string;
  fetchedAt: string | null;
  data: MycrmSnapshot | null;
  lastAttemptAt: string | null;
  lastError: ImportError | null;
  syncId: string | null;
  syncStartedAt: string | null;
};

async function readRow(key: string): Promise<unknown> {
  return (await db.query.settings.findFirst({ where: eq(settings.key, key) }))?.value ?? null;
}

async function writeRow(key: string, value: unknown): Promise<void> {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function getConn(): Promise<MycrmConn | null> {
  const v = (await readRow(CONN_KEY)) as Partial<MycrmConn> | null;
  if (!v || typeof v.url !== "string") return null;
  return { enabled: v.enabled === true, url: v.url };
}

export async function saveConn(c: MycrmConn): Promise<void> {
  await writeRow(CONN_KEY, c);
}

/** キーの全文を読む(取り込みを実行するサーバーの処理だけが使う。画面・公開ページには渡さない) */
export async function getKey(): Promise<string | null> {
  const v = (await readRow(KEY_KEY)) as { key?: unknown } | null;
  return typeof v?.key === "string" && v.key ? v.key : null;
}

/** キーの末尾 4 文字(画面に出してよいのはここまで) */
export async function getKeyLast4(): Promise<string | null> {
  const v = (await readRow(KEY_KEY)) as { last4?: unknown } | null;
  return typeof v?.last4 === "string" && v.last4 ? v.last4 : null;
}

export async function saveKey(key: string): Promise<void> {
  await writeRow(KEY_KEY, { key, last4: key.slice(-4) });
}

export async function getImportRow(): Promise<ImportRow | null> {
  const v = (await readRow(IMPORT_KEY)) as Partial<ImportRow> | null;
  if (!v || typeof v.origin !== "string") return null;
  const data = v.data ? storedSnapshotSchema.safeParse(v.data) : null;
  return {
    origin: v.origin,
    fetchedAt: typeof v.fetchedAt === "string" ? v.fetchedAt : null,
    data: data?.success ? data.data : null,
    lastAttemptAt: typeof v.lastAttemptAt === "string" ? v.lastAttemptAt : null,
    lastError: v.lastError && typeof v.lastError === "object" ? (v.lastError as ImportError) : null,
    syncId: typeof v.syncId === "string" ? v.syncId : null,
    syncStartedAt: typeof v.syncStartedAt === "string" ? v.syncStartedAt : null,
  };
}

export async function deleteImportRow(): Promise<void> {
  await db.delete(settings).where(eq(settings.key, IMPORT_KEY));
}

/** 接続を解除する(キー・取り込んだ内容・設定を消す) */
export async function deleteAll(): Promise<void> {
  await db.delete(settings).where(inArray(settings.key, [CONN_KEY, KEY_KEY, IMPORT_KEY]));
}

/** キーを変えたとき: 前のキーの失敗・取り込み中の目印を消す(取り込み中の古いキーの結果は、書き込まれず捨てられる) */
export async function resetImportState(): Promise<void> {
  await db.run(
    sql`UPDATE settings SET value = json_set(value, '$.lastError', json('null'), '$.lastAttemptAt', json('null'), '$.syncId', json('null'), '$.syncStartedAt', json('null')) WHERE key = ${IMPORT_KEY}`,
  );
}

/**
 * 取り込みを始めてよいか(同時に何度も取り込まないための目印を、1 回の条件つき UPDATE で付ける)。
 *  force でなければ、最後に試してから FRESH_MINUTES 分たっていないと始めない(MyCRM が止まっていても、10 分に 1 回だけ試す)
 * 始められたら syncId を返す(結果の書き込みは、この syncId が残っているときだけ)
 */
export async function claimImport(origin: string, force: boolean, now = new Date()): Promise<string | null> {
  const id = crypto.randomUUID();
  const nowIso = now.toISOString();
  const lockLimit = new Date(now.getTime() - LOCK_MINUTES * 60_000).toISOString();
  const fresh = new Date(now.getTime() - FRESH_MINUTES * 60_000).toISOString();
  const init: ImportRow = { origin, fetchedAt: null, data: null, lastAttemptAt: null, lastError: null, syncId: null, syncStartedAt: null };
  await db.run(sql`INSERT INTO settings (key, value) VALUES (${IMPORT_KEY}, ${JSON.stringify(init)}) ON CONFLICT(key) DO NOTHING`);
  const res = await db.run(sql`
    UPDATE settings SET value = json_set(value, '$.syncId', ${id}, '$.syncStartedAt', ${nowIso}, '$.lastAttemptAt', ${nowIso})
    WHERE key = ${IMPORT_KEY}
      AND json_extract(value, '$.origin') = ${origin}
      AND (json_extract(value, '$.syncStartedAt') IS NULL OR json_extract(value, '$.syncStartedAt') < ${lockLimit})
      AND (${force ? 1 : 0} = 1 OR json_extract(value, '$.lastAttemptAt') IS NULL OR json_extract(value, '$.lastAttemptAt') < ${fresh})`);
  return res.rowsAffected === 1 ? id : null;
}

/** 成功を書く。syncId が残っているとき(途中で解除・URL 変更・キー変更がなかったとき)だけ。書いたら true */
export async function finishImportOk(syncId: string, snapshot: MycrmSnapshot, now = new Date()): Promise<boolean> {
  const res = await db.run(sql`
    UPDATE settings SET value = json_set(value, '$.fetchedAt', ${now.toISOString()}, '$.data', json(${JSON.stringify(snapshot)}), '$.lastError', json('null'), '$.syncId', json('null'), '$.syncStartedAt', json('null'))
    WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.syncId') = ${syncId}`);
  return res.rowsAffected === 1;
}

/** 失敗を書く(前に取り込んだ内容は、そのまま残す) */
export async function finishImportFail(syncId: string, error: ImportError): Promise<boolean> {
  const res = await db.run(sql`
    UPDATE settings SET value = json_set(value, '$.lastError', json(${JSON.stringify(error)}), '$.syncId', json('null'), '$.syncStartedAt', json('null'))
    WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.syncId') = ${syncId}`);
  return res.rowsAffected === 1;
}

/** 公開ページが読む取り込み済みの内容。スイッチがオン・取り込み済み・保存した URL と同じ宛先のものだけ。それ以外は null */
export async function getMycrmActive(): Promise<{ snapshot: MycrmSnapshot; fetchedAt: string } | null> {
  const conn = await getConn();
  if (!conn?.enabled) return null;
  const imp = await getImportRow();
  if (!imp?.data || !imp.fetchedAt || imp.origin !== conn.url) return null;
  return { snapshot: imp.data, fetchedAt: imp.fetchedAt };
}

/** 取り込みを始めてよいか、読むだけで確かめる(公開ページの表示後。書き込みを避ける) */
export function isFreshImport(imp: ImportRow | null, now = new Date()): boolean {
  if (!imp?.lastAttemptAt) return false;
  return now.getTime() - Date.parse(imp.lastAttemptAt) < FRESH_MINUTES * 60_000;
}
