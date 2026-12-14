import "server-only";
import { lookup } from "node:dns/promises";
import { request as httpsRequest, type RequestOptions } from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import type { FailKind, StatusFailKind } from "./format";
import { parseSiteData, type MycrmSnapshot } from "./schema";
import { checkMycrmUrl, EMBED_TOKEN_PATH, isLocalAlias, isPrivateAddress, SITE_DATA_PATH, STATUS_PATH } from "./url";

// MyCRM の「サイト連携」を読みに行く(読むだけ。GET 1 本)。
// 宛先は、保存した URL の origin + SITE_DATA_PATH だけ。リダイレクトは追わない / 5 秒で打ち切る / 1MB まで / JSON 以外は失敗。
// キーは Authorization ヘッダーにだけ載せる。ログ・エラーの文面には出さない(失敗は種類だけを返す)
// 本番(公開の宛先)は、確かめた公開のアドレスにそのまま繋ぐ(接続のときに名前を引き直さない)。TLS の名前確認と Host は、元のホスト名のまま。
// 5 秒の締め切りは 1 つだけ(名前を引く所から本文を読み終わるまで)。締め切りを過ぎたら、通信は始めない

export { FAIL_MESSAGES, type FailKind } from "./format";
export const FETCH_TIMEOUT_MS = 5000;
export const MAX_BODY_BYTES = 1024 * 1024;

export type FetchResult =
  | { ok: true; snapshot: MycrmSnapshot }
  | { ok: false; kind: FailKind; status?: number };

/** 手元の確認用の宛先(http://localhost)を許すか。本番ではない場合だけ(新しい環境変数は足さない) */
export function allowLocalTargets(
  env: Record<string, string | undefined> = process.env,
): boolean {
  // テスト用のサーバー(ブラウザテスト)。LP_AI_FAKE=1 は scripts/browser-test/run.mts がテスト用のサーバーにだけ渡す目印で、Vercel の上では無効(host/ai-fake.ts の isFakeAiEnabled と同じ条件)
  if (env.LP_AI_FAKE === "1" && !env.VERCEL && !env.VERCEL_ENV) return true;
  return env.NODE_ENV !== "production";
}

/** 手元の確認用(allowLocal)だけ: *.localhost / *.test の名前は、手元(127.0.0.1)へ繋ぐ(RFC 6761 の予約名。名前が引けないことがあるため)。それ以外はそのまま */
function loopbackForLocalName(url: string): string {
  const u = new URL(url);
  if (!isLocalAlias(u.hostname.toLowerCase())) return url;
  u.hostname = "127.0.0.1";
  return u.toString();
}

/** 確かめた公開のアドレス(接続はこれだけに向ける)と、元のホスト名(TLS の名前確認・Host に使う) */
export type Pin = { address: string; family: 4 | 6; hostname: string };
type FetchLike = (
  url: string,
  init: RequestInit,
  pin?: Pin,
) => Promise<Response>;

type Deps = {
  fetch?: FetchLike;
  /** 本番の通信(確かめたアドレスに固定して繋ぐ)の差し替え口。テスト用 */
  httpsRequest?: typeof httpsRequest;
  resolve?: (host: string) => Promise<string[]>;
  allowLocal?: boolean;
  timeoutMs?: number;
  maxBytes?: number;
};

async function defaultResolve(host: string): Promise<string[]> {
  const r = await lookup(host, { all: true });
  return r.map((x) => x.address);
}

/** https の通信を、確かめたアドレスに固定して行う。名前は引き直さない(lookup はそのアドレスだけを返す)。リダイレクトは追わない。証明書の確認は初期設定のまま */
export function pinnedHttpsFetch(
  request: typeof httpsRequest = httpsRequest,
): FetchLike {
  return (url, init, pin) =>
    new Promise<Response>((resolve, reject) => {
      if (!pin) return reject(new Error("pin required"));
      const u = new URL(url);
      const hostIsIp = isIP(u.hostname.replace(/^\[|\]$/g, "")) !== 0;
      const headers: Record<string, string> = {};
      new Headers(init.headers).forEach((v, k) => (headers[k] = v));
      // 本文を送るのは、文字列だけ(状態の通知の PUT)。GET は今までどおり本文なし
      const payload = typeof init.body === "string" ? init.body : undefined;
      if (payload !== undefined) headers["content-length"] = String(Buffer.byteLength(payload));
      const options: RequestOptions = {
        method: init.method ?? "GET",
        host: pin.hostname.replace(/^\[|\]$/g, ""),
        port: u.port ? Number(u.port) : 443,
        path: u.pathname + u.search,
        headers,
        agent: false,
        signal: init.signal ?? undefined,
        // 接続のときに名前を引き直さない: 確かめた公開のアドレスだけを返す
        lookup: ((
          _h: string,
          opts: { all?: boolean },
          cb: (...a: unknown[]) => void,
        ) =>
          opts?.all
            ? cb(null, [{ address: pin.address, family: pin.family }])
            : cb(null, pin.address, pin.family)) as RequestOptions["lookup"],
        ...(hostIsIp ? {} : { servername: pin.hostname }),
      };
      const req = request(options, (res) => {
        // あとから(非同期に)呼ばれる所: ここで出た例外は、Promise の外へ出て「捕まえていない例外」になる。全体を守って reject に渡す
        try {
          // 返事が終わったあとに流れがエラーになっても、外へ抜けない(本文なしで捨てる場合・読み手がいない場合も)
          res.on("error", () => {});
          const status = res.statusCode;
          // Response で表せないステータス(200〜599 以外・無い)は、Response を作る前に分けて、失敗にする(相手の返事の中身は使わない)
          if (
            typeof status !== "number" ||
            !Number.isInteger(status) ||
            status < 200 ||
            status > 599
          ) {
            res.destroy();
            req.destroy();
            return reject(new Error("unsupported status"));
          }
          const outHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (v === undefined) continue;
            try {
              for (const one of Array.isArray(v) ? v : [v])
                outHeaders.append(k, one);
            } catch {
              // 不正なヘッダーは捨てる
            }
          }
          const noBody = status === 204 || status === 205 || status === 304;
          if (noBody) res.resume();
          resolve(
            new Response(
              noBody
                ? null
                : (Readable.toWeb(
                    res,
                  ) as unknown as ReadableStream<Uint8Array>),
              {
                status,
                headers: outHeaders,
              },
            ),
          );
        } catch (e) {
          res.destroy();
          req.destroy();
          reject(e);
        }
      });
      req.on("error", reject);
      if (payload !== undefined) req.end(payload);
      else req.end();
    });
}

/** 本文を、上限を超えたら(または締め切りを過ぎたら)読むのをやめて文字にする */
async function readCapped(
  res: Response,
  max: number,
  signal?: AbortSignal,
): Promise<string | null> {
  const len = Number(res.headers.get("content-length"));
  if (Number.isFinite(len) && len > max) {
    await res.body?.cancel().catch(() => {}); // 本文を閉じてから返す(期限まで接続を持ち続けない)
    return null;
  }
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const onAbort = () => void reader.cancel().catch(() => {});
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    return await readLoop();
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
  async function readLoop(): Promise<string | null> {
    for (;;) {
      if (signal?.aborted) throw new Error("timeout");
      const { done, value } = await reader.read();
      if (signal?.aborted) throw new Error("timeout");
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
}

/** 締め切りまでに終わらなければ、待つのをやめる(終わっていない処理は、あとで終わっても何も起こさない) */
function raceDeadline<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  p.catch(() => {});
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(new Error("timeout"));
    const onAbort = () => reject(new Error("timeout"));
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}

type GuardedInit = { method: "GET" | "PUT" | "POST"; path: string; headers: Record<string, string>; body?: string };
type GuardedFail = { ok: false; kind: "url" | "unreachable" };

/**
 * 守りつきの通信の入り口(読み取りも、状態の通知も、ここだけを通る)。
 * URL・宛先の確かめ → 名前を引いて内側のアドレスでないか確かめる → 確かめたアドレスに固定して繋ぐ → 返事を handle に渡す。
 * 締め切りは 1 つ(名前を引く所から handle が終わるまで)。リダイレクトは追わない。打ち切り・接続できない・名前が引けない・handle の例外は、
 * 中身(キーを含みうる)を返さず unreachable。URL・宛先が使えないときは url
 */
async function withGuardedResponse<T>(
  conn: { url: string; key: string },
  init: GuardedInit,
  deps: Deps,
  handle: (res: Response, ctx: { origin: string; signal: AbortSignal }) => Promise<T>,
): Promise<T | GuardedFail> {
  const allowLocal = deps.allowLocal ?? allowLocalTargets();
  const checked = checkMycrmUrl(conn.url, { allowLocal });
  if (!checked.ok) return { ok: false, kind: "url" };
  const origin = checked.origin;
  // 締め切りは 1 つ: 名前を引く所から本文を読み終わるまで
  const signal = AbortSignal.timeout(deps.timeoutMs ?? FETCH_TIMEOUT_MS);
  const doFetch: FetchLike =
    deps.fetch ??
    (allowLocal
      ? (url, i) => fetch(loopbackForLocalName(url), i)
      : pinnedHttpsFetch(deps.httpsRequest));
  try {
    let pin: Pin | undefined;
    if (!allowLocal) {
      // 公開の名前が内側のアドレスを指していないか。確かめたアドレスに、そのまま繋ぐ(DNS の引き直しによる内側への通信を防ぐ)
      const hostname = new URL(origin).hostname;
      const addrs = await raceDeadline(
        (deps.resolve ?? defaultResolve)(hostname),
        signal,
      );
      if (addrs.length === 0 || addrs.some(isPrivateAddress))
        return { ok: false, kind: "url" };
      const family = isIP(addrs[0].replace(/^\[|\]$/g, ""));
      if (family !== 4 && family !== 6) return { ok: false, kind: "url" };
      pin = { address: addrs[0].replace(/^\[|\]$/g, ""), family, hostname };
    }
    if (signal.aborted) throw new Error("timeout"); // 締め切りを過ぎたら、通信は始めない
    const res = await raceDeadline(
      doFetch(
        origin + init.path,
        {
          method: init.method,
          headers: { Authorization: `Bearer ${conn.key}`, ...init.headers },
          ...(init.body !== undefined ? { body: init.body } : {}),
          redirect: "manual",
          cache: "no-store",
          signal,
        },
        pin,
      ),
      signal,
    );
    return await handle(res, { origin, signal });
  } catch {
    // 打ち切り・接続できない・名前が引けない。中身(キーを含みうる)は返さない
    return { ok: false, kind: "unreachable" };
  }
}

/** MyCRM のサイト連携を読む。失敗は種類(kind)だけを返す */
export async function fetchSiteData(
  conn: { url: string; key: string },
  deps: Deps = {},
): Promise<FetchResult> {
  return withGuardedResponse<FetchResult>(
    conn,
    { method: "GET", path: SITE_DATA_PATH, headers: { Accept: "application/json" } },
    deps,
    async (res, { origin, signal }) => {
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
      const body = await readCapped(res, deps.maxBytes ?? MAX_BODY_BYTES, signal);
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
    },
  );
}

export type PutStatusResult = { ok: true } | { ok: false; kind: StatusFailKind; status?: number };

/**
 * 取り込みに成功したあと、自分の状態を MyCRM へ送る(PUT 1 回)。同じ URL・同じキー・同じ守りつきの道。
 * リダイレクトは追わない / 5 秒で打ち切る / 返事の本文は読まずに閉じる。
 * 404・405 は、MyCRM がこの機能にまだ対応していない(取り込みの読み取りは通った直後なので、スイッチ・キーの問題ではない)。失敗は種類だけを返す
 */
export async function putSiteStatus(
  conn: { url: string; key: string },
  body: string,
  deps: Deps = {},
): Promise<PutStatusResult> {
  return withGuardedResponse<PutStatusResult>(
    conn,
    { method: "PUT", path: STATUS_PATH, headers: { "Content-Type": "application/json", Accept: "application/json" }, body },
    deps,
    async (res) => {
      await res.body?.cancel().catch(() => {}); // 返事の本文は読まない
      if (res.status === 200) return { ok: true };
      if (res.status >= 300 && res.status < 400) return { ok: false, kind: "redirect", status: res.status };
      if (res.status === 401) return { ok: false, kind: "unauthorized", status: 401 };
      if (res.status === 404 || res.status === 405) return { ok: false, kind: "unsupported", status: res.status };
      return { ok: false, kind: "http_error", status: res.status };
    },
  );
}

/** 「1 回だけ使える印」の確かめの結果。失敗は種類だけ(印・キー・返事の中身は持たない) */
export type EmbedVerifyResult =
  | { ok: true }
  | { ok: false; kind: "refused" | "unauthorized" | "unsupported" | "redirect" | "invalid" | "unreachable" | "url" };

const EMBED_REPLY_MAX_BYTES = 256;

/**
 * MyCRM の画面の中から開かれたとき、渡された「1 回だけ使える印」を MyCRM に確かめる(POST 1 回)。同じ URL・同じキー・同じ守りつきの道。
 * 通るのは、MyCRM が 200 を返し、本文がちょうど {"ok":true} のときだけ。それ以外(403・404・401・転送・形が違う・時間切れ)は、すべて通らない。
 * 返事の本文は 256 バイトまで。印はこの本文にだけ入れ、ログ・エラーには出さない
 */
export async function verifyEmbedToken(conn: { url: string; key: string }, token: string, deps: Deps = {}): Promise<EmbedVerifyResult> {
  return withGuardedResponse<EmbedVerifyResult>(
    conn,
    { method: "POST", path: EMBED_TOKEN_PATH, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ token }) },
    deps,
    async (res, { signal }) => {
      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel().catch(() => {});
        return { ok: false, kind: "redirect" };
      }
      if (res.status !== 200) {
        await res.body?.cancel().catch(() => {});
        if (res.status === 401) return { ok: false, kind: "unauthorized" };
        if (res.status === 404 || res.status === 405) return { ok: false, kind: "unsupported" };
        return { ok: false, kind: "refused" };
      }
      if (!(res.headers.get("content-type") ?? "").toLowerCase().includes("json")) {
        await res.body?.cancel().catch(() => {});
        return { ok: false, kind: "invalid" };
      }
      const body = await readCapped(res, EMBED_REPLY_MAX_BYTES, signal);
      if (body === null) return { ok: false, kind: "invalid" };
      try {
        const json = JSON.parse(body) as unknown;
        const ok = typeof json === "object" && json !== null && !Array.isArray(json) && (json as { ok?: unknown }).ok === true;
        return ok ? { ok: true } : { ok: false, kind: "invalid" };
      } catch {
        return { ok: false, kind: "invalid" };
      }
    },
  );
}
