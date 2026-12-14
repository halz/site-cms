import "server-only";
import { lookup } from "node:dns/promises";
import type { FailKind } from "./format";
import { parseSiteData, type MycrmSnapshot } from "./schema";
import { checkMycrmUrl, isPrivateAddress, SITE_DATA_PATH } from "./url";

// MyCRM の「サイト連携」を読みに行く(読むだけ。GET 1 本)。
// 宛先は、保存した URL の origin + SITE_DATA_PATH だけ。リダイレクトは追わない / 5 秒で打ち切る / 1MB まで / JSON 以外は失敗。
// キーは Authorization ヘッダーにだけ載せる。ログ・エラーの文面には出さない(失敗は種類だけを返す)

export { FAIL_MESSAGES, type FailKind } from "./format";
export const FETCH_TIMEOUT_MS = 5000;
export const MAX_BODY_BYTES = 1024 * 1024;

export type FetchResult = { ok: true; snapshot: MycrmSnapshot } | { ok: false; kind: FailKind; status?: number };

/** 手元の確認用の宛先(http://localhost)を許すか。本番ではない場合だけ(新しい環境変数は足さない) */
export function allowLocalTargets(env: Record<string, string | undefined> = process.env): boolean {
  // テスト用のサーバー(ブラウザテスト)。LP_AI_FAKE=1 は scripts/browser-test/run.mts がテスト用のサーバーにだけ渡す目印で、Vercel の上では無効(host/ai-fake.ts の isFakeAiEnabled と同じ条件)
  if (env.LP_AI_FAKE === "1" && !env.VERCEL && !env.VERCEL_ENV) return true;
  return env.NODE_ENV !== "production";
}

type Deps = {
  fetch?: typeof fetch;
  resolve?: (host: string) => Promise<string[]>;
  allowLocal?: boolean;
  timeoutMs?: number;
  maxBytes?: number;
};

async function defaultResolve(host: string): Promise<string[]> {
  const r = await lookup(host, { all: true });
  return r.map((x) => x.address);
}

/** 本文を、上限を超えたら読むのをやめて文字にする */
async function readCapped(res: Response, max: number): Promise<string | null> {
  const len = Number(res.headers.get("content-length"));
  if (Number.isFinite(len) && len > max) return null;
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** MyCRM のサイト連携を読む。失敗は種類(kind)だけを返す */
export async function fetchSiteData(conn: { url: string; key: string }, deps: Deps = {}): Promise<FetchResult> {
  const allowLocal = deps.allowLocal ?? allowLocalTargets();
  const checked = checkMycrmUrl(conn.url, { allowLocal });
  if (!checked.ok) return { ok: false, kind: "url" };
  const origin = checked.origin;
  const doFetch = deps.fetch ?? fetch;
  try {
    if (!allowLocal) {
      // 公開の名前が内側のアドレスを指していないか(DNS の引き直しによる内側への通信を防ぐ)
      const addrs = await (deps.resolve ?? defaultResolve)(new URL(origin).hostname);
      if (addrs.length === 0 || addrs.some(isPrivateAddress)) return { ok: false, kind: "url" };
    }
    const res = await doFetch(origin + SITE_DATA_PATH, {
      method: "GET",
      headers: { Authorization: `Bearer ${conn.key}`, Accept: "application/json" },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(deps.timeoutMs ?? FETCH_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, kind: "redirect", status: res.status };
    }
    if (res.status === 401) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, kind: "unauthorized", status: 401 };
    }
    if (res.status === 404) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, kind: "not_found", status: 404 };
    }
    if (res.status !== 200) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, kind: "http_error", status: res.status };
    }
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!type.includes("json")) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, kind: "invalid", status: 200 };
    }
    const body = await readCapped(res, deps.maxBytes ?? MAX_BODY_BYTES);
    if (body === null) return { ok: false, kind: "invalid", status: 200 };
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return { ok: false, kind: "invalid", status: 200 };
    }
    const parsed = parseSiteData(json, origin);
    if (!parsed.ok) return { ok: false, kind: "invalid", status: 200 };
    return { ok: true, snapshot: parsed.snapshot };
  } catch {
    // 打ち切り・接続できない・名前が引けない。中身(キーを含みうる)は返さない
    return { ok: false, kind: "unreachable" };
  }
}
