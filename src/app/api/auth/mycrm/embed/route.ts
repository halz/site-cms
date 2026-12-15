import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/data/audit";
import { getKey, getConn } from "@/lib/mycrm/store";
import { verifyEmbedToken } from "@/lib/mycrm/client";
import { acquireEmbedSlot, EMBED_BODY_MAX_BYTES, EMBED_SESSION_TTL_SEC, frameAncestorsValue, isEmbedTokenShape, refusalHtml, releaseEmbedSlot } from "@/lib/mycrm/embed";
import { createSessionToken, SESSION_COOKIE, verifySessionToken } from "@/lib/session";

// MyCRM の画面の中から、パスワードなしで管理画面へ入る口(POST だけ)。proxy のログイン確認から、このパスだけを外している。
// 順番(上から。どこかで止まったら、それより下は何もしない):
//   1. スイッチがオフ・MyCRM につながっていない・キーが無い → 404(この口が無いのと同じ)
//   2. メソッドが POST でない → 405
//   3. Origin が、つないである MyCRM の origin と違う → 開けませんでした(403)。MyCRM への通信はしない
//   4. 本文が大きすぎる・形式が違う・印の形(43 文字の base64url)が違う → 開けませんでした。MyCRM への通信はしない
//   5. すでに有効なセッションがある → 印は使わず、ログインは変えず、/admin へ
//   6. 問い合わせの量の制限(embed.ts)を超えている → 開けませんでした。MyCRM への通信はしない
//   7. MyCRM に印を確かめる(守りつきの通信)。通るのは、200 かつ本文 {"ok":true} だけ
//   8. 通ったら、通常(staff)のセッションを出して /admin へ。Godmode は出さない。Cookie に Domain は付けない
// 印は、URL・ログ・監査ログ・エラーの文に書かない。「開けませんでした」の理由は、画面には出さない(MyCRM に確かめて断られたときだけ、監査ログに種類だけ)

export const dynamic = "force-dynamic";

const baseHeaders = (fa: string): Record<string, string> => ({
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": fa,
});

function refused(fa: string, status = 403): NextResponse {
  return new NextResponse(refusalHtml(), { status, headers: { ...baseHeaders(fa), "Content-Type": "text/html; charset=utf-8" } });
}

async function failed(reason: string): Promise<void> {
  await audit("login.mycrm_embed_failed", { actor: "system", targetType: "session", details: { via: "MyCRM", reason }, withRequest: true }).catch(() => undefined);
}

/** 本文を、上限(1 KB)を超えたら読むのをやめて文字にする。超えたら null */
async function readSmallBody(request: NextRequest): Promise<string | null> {
  const len = Number(request.headers.get("content-length"));
  if (Number.isFinite(len) && len > EMBED_BODY_MAX_BYTES) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > EMBED_BODY_MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(request: NextRequest) {
  const conn = await getConn().catch(() => null);
  const key = conn?.enabled && conn.embed ? await getKey().catch(() => null) : null;
  if (!conn?.enabled || !conn.embed || !conn.url || !key) return new NextResponse("Not Found", { status: 404, headers: baseHeaders("frame-ancestors 'self'") });
  const fa = frameAncestorsValue({ on: true, origin: conn.url });

  // ここから MyCRM への通信までの断りは、操作履歴に書かない(ログイン前の誰でも叩けるので、書くと履歴を埋められる)。履歴に残るのは、MyCRM に確かめた結果だけ
  if (request.headers.get("origin") !== conn.url) return refused(fa);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/x-www-form-urlencoded")) {
    return refused(fa);
  }
  const raw = await readSmallBody(request);
  const tokens = raw === null ? [] : new URLSearchParams(raw).getAll("token");
  const token = tokens.length === 1 ? tokens[0] : null; // 2 つ以上あるものは、どれも使わない
  if (!isEmbedTokenShape(token)) return refused(fa);
  if (await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) {
    return new NextResponse(null, { status: 303, headers: { ...baseHeaders(fa), Location: "/admin" } });
  }
  if (!acquireEmbedSlot()) return refused(fa, 429);
  let res;
  try {
    res = await verifyEmbedToken({ url: conn.url, key }, token);
  } finally {
    releaseEmbedSlot();
  }
  if (!res.ok) {
    await failed(res.kind);
    return refused(fa);
  }
  await audit("login.mycrm_embed", { actor: "staff", targetType: "session", details: { via: "MyCRM", role: "通常" }, withRequest: true });
  const response = new NextResponse(null, { status: 303, headers: { ...baseHeaders(fa), Location: "/admin" } });
  response.cookies.set(SESSION_COOKIE, await createSessionToken("staff", Date.now(), EMBED_SESSION_TTL_SEC), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: EMBED_SESSION_TTL_SEC,
  });
  return response;
}

/** POST 以外。スイッチがオフ・未接続なら 404(この口が無いのと同じ)、オンなら 405 */
async function notPost() {
  const conn = await getConn().catch(() => null);
  if (!conn?.enabled || !conn.embed || !(await getKey().catch(() => null))) return new NextResponse("Not Found", { status: 404, headers: baseHeaders("frame-ancestors 'self'") });
  return new NextResponse("Method Not Allowed", { status: 405, headers: { ...baseHeaders("frame-ancestors 'self'"), Allow: "POST" } });
}
export const GET = notPost;
export const HEAD = notPost;
export const PUT = notPost;
export const PATCH = notPost;
export const DELETE = notPost;
