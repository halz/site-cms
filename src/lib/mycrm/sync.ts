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
  // 前の宛先の行が残っているとき(まだ作り直していない)は、新しい扱い。10 分の決まりは、いまの宛先の行にだけ使う
  const imp = await getImportRow();
  if (!opts.force && imp?.origin === conn.url && isFreshImport(imp)) return { status: "skipped" };
  const key = await getKey();
  if (!key) return { status: "no_key" };
  // 印は、読んだ設定(URL・世代)のままのときだけ付く。読んだあとに設定が変わっていたら、印は付かず、何も書かない
  const ticket = await claimImport({ url: conn.url, gen: conn.gen }, opts.force);
  if (!ticket) {
    // 印が付かなかった理由が「読んだあとに設定が変わった」なら、取り込み中ではなく「捨てた」(新しい設定での取り込みは、すぐ始められる)
    const now = await getConn();
    if (!now?.enabled || now.url !== conn.url || now.gen !== conn.gen) return { status: "discarded" };
    return { status: opts.force ? "busy" : "skipped" };
  }
  const res = await fetchSiteData({ url: conn.url, key });
  if (res.ok) {
    return (await finishImportOk(ticket, res.snapshot)) ? { status: "ok", snapshot: res.snapshot } : { status: "discarded" };
  }
  const wrote = await finishImportFail(ticket, { kind: res.kind, status: res.status, at: new Date().toISOString() });
  if (!wrote) return { status: "discarded" };
  // ログには、種類だけ(キー・URL・応答の中身は出さない)
  console.warn(`[mycrm] import failed: ${res.kind}${res.status ? ` (${res.status})` : ""}`);
  return { status: "failed", kind: res.kind, httpStatus: res.status };
}
