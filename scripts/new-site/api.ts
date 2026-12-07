// Turso・Vercel の API を呼ぶ部品。返り値は成功・失敗をまとめた形にする(例外にしない。失敗の理由で次の動きを決めるため)
import { spawn } from "node:child_process";

export type ApiError = { status: number; code: string; message: string };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
export type Method = "GET" | "POST" | "PATCH" | "DELETE";

/** API を呼ぶ口。fetch(トークン)か、ログイン済みの CLI(vercel api) */
export interface Transport {
  call<T>(method: Method, path: string, body?: unknown): Promise<ApiResult<T>>;
}

function errorFrom(status: number, body: unknown): ApiError {
  const b = body as { error?: { code?: string; message?: string } | string; message?: string } | null;
  if (b && typeof b.error === "object" && b.error) return { status, code: b.error.code ?? String(status), message: b.error.message ?? "" };
  if (b && typeof b.error === "string") return { status, code: String(status), message: b.error };
  return { status, code: String(status), message: b?.message ?? "" };
}

/** トークンで呼ぶ。トークンは Authorization だけに入れる(ログには出さない) */
export class FetchTransport implements Transport {
  constructor(
    private base: string,
    private token: string,
  ) {}
  async call<T>(method: Method, path: string, body?: unknown): Promise<ApiResult<T>> {
    let res: Response;
    try {
      res = await fetch(`${this.base}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      return { ok: false, error: { status: 0, code: "network", message: (e as Error).message } };
    }
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { message: text.slice(0, 200) };
    }
    return res.ok ? { ok: true, data: json as T } : { ok: false, error: errorFrom(res.status, json) };
  }
}

export const VERCEL_CLI = ["-y", "vercel@66.5.0"];

/** コマンドを動かして、標準出力・標準エラー・終了コードを受け取る(入力は標準入力から渡す。秘密をコマンドの引数に出さないため) */
export function run(cmd: string, args: string[], input?: string): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"], shell: process.platform === "win32" });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => resolve({ code: -1, stdout, stderr: (e as Error).message }));
    child.on("close", (code) => resolve({ code: code ?? -1, stdout, stderr }));
    child.stdin.end(input ?? "");
  });
}

/** Vercel CLI(vercel login 済み)の資格で呼ぶ。体は標準入力から渡す */
export class VercelCliTransport implements Transport {
  async call<T>(method: Method, path: string, body?: unknown): Promise<ApiResult<T>> {
    const args = [...VERCEL_CLI, "api", path, "-X", method, "--raw", ...(method === "DELETE" ? ["--dangerously-skip-permissions"] : []), ...(body === undefined ? [] : ["--input", "-"])];
    const r = await run("npx", args, body === undefined ? undefined : JSON.stringify(body));
    let json: unknown = null;
    try {
      json = r.stdout.trim() ? JSON.parse(r.stdout.trim().split("\n").at(-1)!) : null;
    } catch {
      json = null;
    }
    const failed = r.code !== 0 || (json !== null && typeof json === "object" && "error" in (json as object));
    if (!failed) return { ok: true, data: json as T };
    const err = errorFrom(0, json);
    const msg = err.message || (r.stderr || r.stdout).trim().split("\n").slice(-3).join(" ");
    const notFound = /not[_ ]found|404/i.test(`${err.code} ${msg}`);
    return { ok: false, error: { status: notFound ? 404 : 0, code: notFound ? "not_found" : err.code, message: msg } };
  }
}
