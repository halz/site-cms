import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, LINE_STATE_COOKIE } from "@/lib/line-login";
import { safeBookPath } from "@/lib/member";
import { getBookingSettings } from "@/lib/settings";
import { apiGuard } from "@/lib/api-guard";

/** LINE ログインを始める: state / nonce を Cookie に入れて LINE の認可画面へ */
export async function GET(request: NextRequest) {
  const off = await apiGuard("line"); // 設定 → API でオフなら 404
  if (off) return off;
  const next = safeBookPath(request.nextUrl.searchParams.get("next"));
  const s = await getBookingSettings();
  if (!s.lineChannelId || !s.lineChannelSecret) {
    return NextResponse.redirect(new URL(`/book/login?error=setup&next=${encodeURIComponent(next)}`, request.url));
  }
  const state = randomBytes(16).toString("base64url");
  const nonce = randomBytes(16).toString("base64url");
  const redirectUri = new URL("/api/auth/line/callback", request.url).toString();
  const res = NextResponse.redirect(authorizeUrl({ channelId: s.lineChannelId, redirectUri, state, nonce }));
  res.cookies.set(LINE_STATE_COOKIE, JSON.stringify({ state, nonce, next }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/line",
    maxAge: 600,
  });
  return res;
}
