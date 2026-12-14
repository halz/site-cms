import "server-only";
import { fetchSiteData } from "./client";
import type { FailKind } from "./format";
import { claimImport, finishImportFail, finishImportOk, getConn, getImportRow, getKey, isFreshImport } from "./store";
import type { MycrmSnapshot } from "./schema";

export type ImportOutcome =
  | { status: "off" } // スイッチがオフ・未設定
  | { status: "no_key" }
  | { status: "skipped" } // 新しいので、取り込まなかった(強制でないとき)
  | { status: "busy" } // 別の取り込みが進んでいる(同時に来た分は 1 回にまとめる)
  | { status: "discarded" } // 取り込んでいる間に、解除・URL やキーの変更があった(結果は捨てた)
  | { status: "ok"; snapshot: MycrmSnapshot }
  | { status: "failed"; kind: FailKind; httpStatus?: number };

/**
 * MyCRM から取り込んで、成功したら保存する。失敗したら前の内容を残して、失敗だけを記録する。
 * force = 画面の「接続テスト」「今すぐ取り込む」。force でなければ(公開ページの表示後)、最後に試してから 10 分たったときだけ
 */
export async function importMycrm(opts: { force: boolean }): Promise<ImportOutcome> {
  const conn = await getConn();
  if (!conn?.enabled || !conn.url) return { status: "off" };
  if (!opts.force && isFreshImport(await getImportRow())) return { status: "skipped" };
  const key = await getKey();
  if (!key) return { status: "no_key" };
  const syncId = await claimImport(conn.url, opts.force);
  if (!syncId) return { status: opts.force ? "busy" : "skipped" };
  const res = await fetchSiteData({ url: conn.url, key });
  if (res.ok) {
    return (await finishImportOk(syncId, res.snapshot)) ? { status: "ok", snapshot: res.snapshot } : { status: "discarded" };
  }
  const wrote = await finishImportFail(syncId, { kind: res.kind, status: res.status, at: new Date().toISOString() });
  if (!wrote) return { status: "discarded" };
  // ログには、種類だけ(キー・URL・応答の中身は出さない)
  console.warn(`[mycrm] import failed: ${res.kind}${res.status ? ` (${res.status})` : ""}`);
  return { status: "failed", kind: res.kind, httpStatus: res.status };
}
