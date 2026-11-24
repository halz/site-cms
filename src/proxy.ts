import { NextResponse, type NextRequest } from "next/server";
import { isPublicLpPath, lpRewritePath, parseLpHosts } from "@/lib/domain/lp-host";
import { BOOKING_SOURCE_COOKIE, BOOKING_SOURCE_DAYS, parseBookingSource } from "@/lib/domain/social";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // LP の独自ドメイン(環境変数 LP_HOST)では公開 LP だけを出す。管理画面・予約ページは出さない(それ以外のパスは LP の 404)
  const lpPath = lpRewritePath(request.headers.get("x-forwarded-host") ?? request.headers.get("host"), pathname, parseLpHosts(process.env.LP_HOST));
  if (lpPath) return NextResponse.rewrite(new URL(lpPath, request.url));

  // 予約ページに経路つき(/book?from=instagram など)で来たら、どこから来たかを Cookie に覚える(予約したときに記録する)
  if (pathname === "/book") {
    const from = parseBookingSource(request.nextUrl.searchParams.get("from"));
    if (from) {
      const res = NextResponse.next();
      res.cookies.set(BOOKING_SOURCE_COOKIE, from, { path: "/", maxAge: BOOKING_SOURCE_DAYS * 86400, httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:" });
      return res;
    }
  }

  // cron は CRON_SECRET で個別に認証する。お客様向けの予約ページと LINE ログインは管理者ログイン不要
  if (
    pathname === "/login" ||
    pathname === "/api/favicon" || // 設定で変えたサイトのアイコン
    pathname.startsWith("/api/cron") ||
    pathname === "/book" ||
    pathname.startsWith("/book/") ||
    pathname.startsWith("/api/auth/line/") ||
    pathname.startsWith("/api/book/") ||
    isPublicLpPath(pathname) || // 公開 LP(管理画面のドメインでは /site/… で開ける)
    pathname.startsWith("/api/sms/webhook/") // SMSLINK からの配信結果(URL の秘密の値で確かめる)
  )
    return NextResponse.next();

  const ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL("/login", request.url);
  if (pathname !== "/") url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"],
};
