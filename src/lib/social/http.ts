import "server-only";
import { apiUrl } from "./config";

/** 外部 API の失敗(message はそのまま画面に出せる日本語) */
export class SocialApiError extends Error {
  constructor(
    message: string,
    readonly status: number = 0,
    readonly code: string | null = null,
  ) {
    super(message);
  }
}

/**
 * 外部 API を呼んで JSON を返す。トークンを含む URL はログに出さない。
 * 失敗したら describe(status, body) の日本語で SocialApiError を投げる
 */
export async function fetchJson<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}, describe?: (status: number, body: unknown) => string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(url), { ...init, cache: "no-store", signal: AbortSignal.timeout(init.timeoutMs ?? 15_000) });
  } catch {
    throw new SocialApiError("相手のサーバーにつながりませんでした。時間をおいてもう一度お試しください");
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const msg = describe?.(res.status, body) ?? `相手のサーバーがエラーを返しました（${res.status}）`;
    throw new SocialApiError(msg, res.status, errorCode(body));
  }
  return body as T;
}

function errorCode(body: unknown): string | null {
  const e = (body as { error?: unknown } | null)?.error;
  if (e && typeof e === "object") {
    const o = e as { code?: unknown; status?: unknown; type?: unknown };
    return String(o.status ?? o.code ?? o.type ?? "") || null;
  }
  return typeof e === "string" ? e : null;
}

/** 写真をダウンロードする(上限を超えたら null) */
export async function fetchBytes(url: string, maxBytes: number): Promise<Uint8Array | null> {
  try {
    const res = await fetch(apiUrl(url), { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.length > 0 && buf.length <= maxBytes ? buf : null;
  } catch {
    return null;
  }
}
