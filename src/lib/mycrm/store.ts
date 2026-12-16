import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import type { FailKind, StatusFailKind } from "./format";
import { type MycrmSnapshot, storedSnapshotSchema } from "./schema";

// MyCRM 連携の保存(設定テーブルの 3 行。新しい表は作らない)
//   mycrm        = { enabled, url(origin), gen, embed, embedEdit, embedPublish }   embed = 「MyCRM の中に表示する」(既定オフ。世代は変えない)。
//     embedEdit / embedPublish = 枠の中から入った人だけに効く「ページを作る・直す(下書きまで)」「ページを公開する」。新しくつなぐときの既定は オン / オフ。値が無い(前からのつなぎ)は、どちらもオフ gen = 「設定の世代」。URL・キー・スイッチが変わるたびに新しい値にする(下の「世代」を見る)
//   mycrm_key    = { key, last4 }   キーだけ別の行にする(公開ページの経路からは、キーの行を読まない)
//   mycrm_import = { origin, fetchedAt, data, lastAttemptAt, lastError, syncId, syncStartedAt, statusSentAt, statusError }
//     statusSentAt / statusError = 取り込みのあとに MyCRM へ自分の状態を送った結果(送れた時刻 / 最後の失敗の種類だけ)
// キーは、この行以外のどこにも書かない(画面・ブラウザーへ送る内容・ログ・監査ログに出さない)
//
// 世代(gen): 取り込みは「設定を読む → 印を付ける(claim) → 通信する → 結果を書く」の順に進む。この間に設定(URL・キー・スイッチ・解除)が変わったら、
//   古い取り込みは何も書けない。印・行の作り直し・結果の書き込みは、どれも 1 つの SQL の中で「いまの mycrm の行が、オンで、同じ URL・同じ世代」を条件にする。
//   DB の条件だけで守るので、サーバーが何台でも成り立つ(メモリーの中の鍵には頼らない)。設定の保存は db.batch(全部入る・全部入らない)

export const CONN_KEY = "mycrm";
export const KEY_KEY = "mycrm_key";
export const IMPORT_KEY = "mycrm_import";
export const FRESH_MINUTES = 10; // これより新しい取り込みがあれば、公開ページの表示後には取り込み直さない
export const LOCK_MINUTES = 5; // 5 分たっても終わらない取り込みは、無かったことにする
export const STALE_WARN_HOURS = 24;

export type MycrmConn = { enabled: boolean; url: string; gen: string | null; embed: boolean; embedEdit: boolean; embedPublish: boolean };
export type EmbedGrant = "edit" | "publish";
/** 取り込みの「印」。この印を持つ取り込みだけが、結果を書ける */
export type ImportTicket = { id: string; url: string; gen: string | null };
export type ImportError = { kind: FailKind; status?: number; at: string };
/** MyCRM へ状態を送ったときの失敗(種類だけ。キー・URL・返事の中身は持たない) */
export type StatusError = { kind: StatusFailKind; status?: number; at: string };
export type ImportRow = {
  origin: string;
  fetchedAt: string | null;
  data: MycrmSnapshot | null;
  lastAttemptAt: string | null;
  lastError: ImportError | null;
  syncId: string | null;
  syncStartedAt: string | null;
  statusSentAt: string | null;
  statusError: StatusError | null;
};

async function readRow(key: string): Promise<unknown> {
  return (await db.query.settings.findFirst({ where: eq(settings.key, key) }))?.value ?? null;
}

/** いまの mycrm の行が「オンで、この URL・この世代」か(SQL の一部。印・行の作り直し・結果の書き込みの条件) */
const connMatches = (url: string, gen: string | null) =>
  sql`EXISTS (SELECT 1 FROM settings AS c WHERE c.key = ${CONN_KEY} AND json_extract(c.value, '$.enabled') = 1 AND json_extract(c.value, '$.url') = ${url} AND json_extract(c.value, '$.gen') IS ${gen})`;

const upsertRow = (key: string, value: unknown) =>
  db.run(sql`INSERT INTO settings (key, value) VALUES (${key}, ${JSON.stringify(value)}) ON CONFLICT(key) DO UPDATE SET value = excluded.value`);

export async function getConn(): Promise<MycrmConn | null> {
  const v = (await readRow(CONN_KEY)) as Partial<MycrmConn> | null;
  if (!v || typeof v.url !== "string") return null;
  return { enabled: v.enabled === true, url: v.url, gen: typeof v.gen === "string" ? v.gen : null, embed: v.embed === true, embedEdit: v.embedEdit === true, embedPublish: v.embedPublish === true };
}

/** 設定の保存に失敗したときの、決まった文のエラー(もとの例外・SQL・値は持たない。キーの全文が入りうるため) */
export const SAVE_FAILED_MESSAGE = "保存できませんでした。もう一度試してください";
export class MycrmSaveError extends Error {
  constructor() {
    super(SAVE_FAILED_MESSAGE);
    this.name = "MycrmSaveError";
  }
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

/**
 * 設定を保存する(スイッチ・URL・キー)。全部入るか、全部入らないか(1 回の batch)。保存のたびに「世代」を新しくする。
 *  - URL が変わったら、前の宛先から取り込んだ内容を消す。
 *  - どの変更でも、取り込み中の印を消す(古い取り込みは結果を書けなくなり、新しい取り込みはすぐ始められる)
 *  - キーが変わったら、前のキーの失敗の記録(状態を送った結果も)も消す
 * 失敗したら、決まった文の MycrmSaveError を投げる(DB のエラーの文にはキーの全文が入りうるので、もとの例外は捨てる。ログにも出さない)
 */
export async function saveSettings(input: { enabled: boolean; url: string; key?: string; embed?: boolean; embedEdit?: boolean; embedPublish?: boolean }): Promise<void> {
  const statements = [
    // 「MyCRM の中に表示する」(embed)と、枠の中の 2 つの許可(embedEdit・embedPublish)は、すでにつないであるお店では変えない(いまの値を引き継ぐ。無ければオフのまま)。
    // 新しくつなぐときだけ、画面で選んだ値(embed の既定はオン・embedEdit の既定はオン・embedPublish の既定はオフ)で作る
    db.run(sql`INSERT INTO settings (key, value) VALUES (${CONN_KEY}, ${JSON.stringify({ enabled: input.enabled, url: input.url, gen: crypto.randomUUID(), embed: input.embed === true, embedEdit: input.embedEdit === true, embedPublish: input.embedPublish === true })})
      ON CONFLICT(key) DO UPDATE SET value = json_set(excluded.value,
        '$.embed', CASE WHEN json_extract(settings.value, '$.embed') = 1 THEN json('true') ELSE json('false') END,
        '$.embedEdit', CASE WHEN json_extract(settings.value, '$.embedEdit') = 1 THEN json('true') ELSE json('false') END,
        '$.embedPublish', CASE WHEN json_extract(settings.value, '$.embedPublish') = 1 THEN json('true') ELSE json('false') END)`),
    ...(input.key ? [upsertRow(KEY_KEY, { key: input.key, last4: input.key.slice(-4) })] : []),
    db.run(sql`DELETE FROM settings WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.origin') IS NOT ${input.url}`),
    input.key
      ? db.run(
          sql`UPDATE settings SET value = json_set(value, '$.lastError', json('null'), '$.lastAttemptAt', json('null'), '$.syncId', json('null'), '$.syncStartedAt', json('null'), '$.statusSentAt', json('null'), '$.statusError', json('null')) WHERE key = ${IMPORT_KEY}`,
        )
      : db.run(sql`UPDATE settings SET value = json_set(value, '$.syncId', json('null'), '$.syncStartedAt', json('null')) WHERE key = ${IMPORT_KEY}`),
  ];
  try {
    await db.batch(statements as unknown as Parameters<typeof db.batch>[0]);
  } catch {
    throw new MycrmSaveError();
  }
}

/**
 * 「MyCRM の中に表示する」を保存する。接続の行があるときだけ(無ければ false)。世代は変えない(取り込みの途中の結果は捨てない)。
 * 1 つの UPDATE(読んでから書くのではない)
 */
export async function setEmbedFlag(on: boolean): Promise<boolean> {
  const res = await db.run(sql`UPDATE settings SET value = json_set(value, '$.embed', json(${on ? "true" : "false"})) WHERE key = ${CONN_KEY}`);
  return res.rowsAffected === 1;
}

/** 枠の中から入った人への許可を保存する。接続の行があるときだけ(無ければ false)。1 つの UPDATE。世代は変えない */
export async function setEmbedGrant(kind: EmbedGrant, on: boolean): Promise<boolean> {
  const path = kind === "edit" ? "$.embedEdit" : "$.embedPublish";
  const res = await db.run(sql`UPDATE settings SET value = json_set(value, ${path}, json(${on ? "true" : "false"})) WHERE key = ${CONN_KEY}`);
  return res.rowsAffected === 1;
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
    statusSentAt: typeof v.statusSentAt === "string" ? v.statusSentAt : null,
    statusError: v.statusError && typeof v.statusError === "object" ? (v.statusError as StatusError) : null,
  };
}

/** 接続を解除する(キー・取り込んだ内容・設定を消す) */
export async function deleteAll(): Promise<void> {
  await db.delete(settings).where(inArray(settings.key, [CONN_KEY, KEY_KEY, IMPORT_KEY]));
}

/**
 * 取り込みを始めてよいか(同時に何度も取り込まないための印を、条件つきで付ける。3 つの SQL を 1 回の batch で流す)。
 *  読んだ設定(URL・世代)が、いまの設定と同じで、オンのときだけ。設定が変わったあとに来た古い取り込みは、印も行の作り直しもできない
 *  force でなければ、最後に試してから FRESH_MINUTES 分たっていないと始めない(MyCRM が止まっていても、10 分に 1 回だけ試す)
 *  いまの URL と違う宛先の行が残っていたら、置き換えて進む(ずっと「取り込み中」にならない)
 * 始められたら印(ticket)を返す。結果の書き込みは、この印が残っているときだけ
 */
export async function claimImport(conn: { url: string; gen: string | null }, force: boolean, now = new Date(), minGapSec = 0): Promise<ImportTicket | null> {
  const id = crypto.randomUUID();
  const nowIso = now.toISOString();
  const lockLimit = new Date(now.getTime() - LOCK_MINUTES * 60_000).toISOString();
  const fresh = new Date(now.getTime() - FRESH_MINUTES * 60_000).toISOString();
  const gapLimit = new Date(now.getTime() - minGapSec * 1000).toISOString();
  const init: ImportRow = { origin: conn.url, fetchedAt: null, data: null, lastAttemptAt: null, lastError: null, syncId: null, syncStartedAt: null, statusSentAt: null, statusError: null };
  const current = connMatches(conn.url, conn.gen);
  const results = await db.batch([
    db.run(sql`DELETE FROM settings WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.origin') IS NOT ${conn.url} AND ${current}`),
    db.run(sql`INSERT INTO settings (key, value) SELECT ${IMPORT_KEY}, ${JSON.stringify(init)} WHERE ${current} ON CONFLICT(key) DO NOTHING`),
    db.run(sql`
      UPDATE settings SET value = json_set(value, '$.syncId', ${id}, '$.syncStartedAt', ${nowIso}, '$.lastAttemptAt', ${nowIso})
      WHERE key = ${IMPORT_KEY}
        AND json_extract(value, '$.origin') = ${conn.url}
        AND (json_extract(value, '$.syncStartedAt') IS NULL OR json_extract(value, '$.syncStartedAt') < ${lockLimit})
        AND (${force ? 1 : 0} = 1 OR json_extract(value, '$.lastAttemptAt') IS NULL OR json_extract(value, '$.lastAttemptAt') < ${fresh})
        AND (${minGapSec > 0 ? 0 : 1} = 1 OR json_extract(value, '$.lastAttemptAt') IS NULL OR json_extract(value, '$.lastAttemptAt') < ${gapLimit})
        AND ${current}`),
  ]);
  return results[2].rowsAffected === 1 ? { id, url: conn.url, gen: conn.gen } : null;
}

/** 成功を書く。印が残っているとき(途中で解除・URL 変更・キー変更・スイッチのオフがなかったとき)だけ。書いたら true */
export async function finishImportOk(ticket: ImportTicket, snapshot: MycrmSnapshot, now = new Date()): Promise<boolean> {
  const res = await db.run(sql`
    UPDATE settings SET value = json_set(value, '$.fetchedAt', ${now.toISOString()}, '$.data', json(${JSON.stringify(snapshot)}), '$.lastError', json('null'), '$.syncId', json('null'), '$.syncStartedAt', json('null'))
    WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.syncId') = ${ticket.id} AND ${connMatches(ticket.url, ticket.gen)}`);
  return res.rowsAffected === 1;
}

/** 失敗を書く(前に取り込んだ内容は、そのまま残す) */
export async function finishImportFail(ticket: ImportTicket, error: ImportError): Promise<boolean> {
  const res = await db.run(sql`
    UPDATE settings SET value = json_set(value, '$.lastError', json(${JSON.stringify(error)}), '$.syncId', json('null'), '$.syncStartedAt', json('null'))
    WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.syncId') = ${ticket.id} AND ${connMatches(ticket.url, ticket.gen)}`);
  return res.rowsAffected === 1;
}

/**
 * 状態を MyCRM へ送った結果を書く(成功なら時刻、失敗なら種類だけ)。
 * 取り込みの印はもう無いので、「いまの設定が、送るときに読んだ設定(URL・世代)のまま」のときだけ書く。
 * 設定の保存・切り替え・解除のたびに世代が変わるので、キーを変えたあとに古い結果が残ることはない。書いたら true
 */
export async function recordStatusResult(
  conn: { url: string; gen: string | null },
  result: { ok: true } | { ok: false; error: StatusError },
  now = new Date(),
): Promise<boolean> {
  const res = result.ok
    ? await db.run(sql`
        UPDATE settings SET value = json_set(value, '$.statusSentAt', ${now.toISOString()}, '$.statusError', json('null'))
        WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.origin') = ${conn.url} AND ${connMatches(conn.url, conn.gen)}`)
    : await db.run(sql`
        UPDATE settings SET value = json_set(value, '$.statusError', json(${JSON.stringify(result.error)}))
        WHERE key = ${IMPORT_KEY} AND json_extract(value, '$.origin') = ${conn.url} AND ${connMatches(conn.url, conn.gen)}`);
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
