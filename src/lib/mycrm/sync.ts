import "server-only";
import { fetchSiteData, putSiteStatus } from "./client";
import type { FailKind } from "./format";
import { claimImport, finishImportFail, finishImportOk, getConn, getImportRow, getKey, isFreshImport, recordStatusResult } from "./store";
import type { MycrmSnapshot } from "./schema";
import { buildStatusPayload, serializeStatusPayload } from "./status";

export type ImportOutcome =
  | { status: "off" } // スイッチがオフ・未設定
  | { status: "no_key" }
  | { status: "skipped" } // 新しいので、取り込まなかった(強制でないとき)
  | { status: "busy" } // 別の取り込みが進んでいる(同時に来た分は 1 回にまとめる)
  | { status: "discarded" } // 取り込んでいる間に、解除・URL やキーの変更があった(結果は捨てた)
  | { status: "ok"; snapshot: MycrmSnapshot; changed: boolean } // changed = 前に取り込んだ内容と違う(公開ページの作り直しの目安)
  | { status: "failed"; kind: FailKind; httpStatus?: number };

/**
 * 取り込みに成功したあと、自分の状態(管理画面の住所・ページの名前と公開の状態)を、同じ URL・同じキーで MyCRM へ 1 回送り、結果を保存する。
 * 何があっても投げない・取り込みの結果は変えない。結果の保存は、設定(URL・世代)が取り込みのときのままのときだけ。ログには種類だけ。
 * LP の機能(@/lp/public)は、ここでだけ後から読み込む(LP のデータの入り口 → この取り込み → LP の入り口、の読み込みの輪を作らないため)
 */
async function sendStatus(conn: { url: string; gen: string | null; embed?: boolean }, key: string): Promise<boolean> {
  try {
    const lp = await import("@/lp/public");
    const [pages, settings] = await Promise.all([lp.listLpPageBriefs(), lp.getLpSettings()]);
    const payload = buildStatusPayload({ pages, lpHosts: lp.lpHosts(), adminOrigin: settings.adminOrigin ?? null, siteEnabled: settings.enabled, embed: conn.embed === true });
    const res = await putSiteStatus({ url: conn.url, key }, serializeStatusPayload(payload));
    if (res.ok) {
      await recordStatusResult(conn, { ok: true });
      return true;
    }
    await recordStatusResult(conn, { ok: false, error: { kind: res.kind, ...(res.status ? { status: res.status } : {}), at: new Date().toISOString() } });
    console.warn(`[mycrm] status send failed: ${res.kind}${res.status ? ` (${res.status})` : ""}`);
    return false;
  } catch {
    // 組み立て・保存の失敗。中身(キーを含みうる)は出さない
    console.warn("[mycrm] status send failed: internal");
    return false;
  }
}

/**
 * 状態を、いま MyCRM へ送り直す(「MyCRM の中に表示する」を切り替えたとき)。設定が保存できたかどうかは、これの結果に左右されない。
 * 連携がオフ・キー無しのときは送らない(false)。送れたら true。投げない
 */
export async function resendStatus(): Promise<boolean> {
  try {
    const conn = await getConn();
    if (!conn?.enabled || !conn.url) return false;
    const key = await getKey();
    if (!key) return false;
    return await sendStatus(conn, key);
  } catch {
    return false;
  }
}

/**
 * MyCRM から取り込んで、成功したら保存する。失敗したら前の内容を残して、失敗だけを記録する。
 * force = 画面の「接続テスト」「今すぐ取り込む」。force でなければ(公開ページの表示後)、最後に試してから 10 分たったときだけ
 */
export async function importMycrm(opts: { force: boolean; minGapSec?: number }): Promise<ImportOutcome> {
  const conn = await getConn();
  if (!conn?.enabled || !conn.url) return { status: "off" };
  // 前の宛先の行が残っているとき(まだ作り直していない)は、新しい扱い。10 分の決まりは、いまの宛先の行にだけ使う
  const imp = await getImportRow();
  if (!opts.force && imp?.origin === conn.url && isFreshImport(imp)) return { status: "skipped" };
  const key = await getKey();
  if (!key) return { status: "no_key" };
  // 印は、読んだ設定(URL・世代)のままのときだけ付く。読んだあとに設定が変わっていたら、印は付かず、何も書かない
  const ticket = await claimImport({ url: conn.url, gen: conn.gen }, opts.force, new Date(), opts.minGapSec ?? 0);
  if (!ticket) {
    // 印が付かなかった理由が「読んだあとに設定が変わった」なら、取り込み中ではなく「捨てた」(新しい設定での取り込みは、すぐ始められる)
    const now = await getConn();
    if (!now?.enabled || now.url !== conn.url || now.gen !== conn.gen) return { status: "discarded" };
    return { status: opts.force && !opts.minGapSec ? "busy" : "skipped" };
  }
  const res = await fetchSiteData({ url: conn.url, key });
  if (res.ok) {
    const changed = !imp?.data || JSON.stringify(imp.data) !== JSON.stringify(res.snapshot);
    if (!(await finishImportOk(ticket, res.snapshot))) return { status: "discarded" };
    // 取り込みの結果は、ここで決まっている。状態の通知は、その結果を変えない(失敗しても取り込みは成功のまま)
    await sendStatus({ url: conn.url, gen: conn.gen, embed: conn.embed }, key);
    return { status: "ok", snapshot: res.snapshot, changed };
  }
  const wrote = await finishImportFail(ticket, { kind: res.kind, status: res.status, at: new Date().toISOString() });
  if (!wrote) return { status: "discarded" };
  // ログには、種類だけ(キー・URL・応答の中身は出さない)
  console.warn(`[mycrm] import failed: ${res.kind}${res.status ? ` (${res.status})` : ""}`);
  return { status: "failed", kind: res.kind, httpStatus: res.status };
}
