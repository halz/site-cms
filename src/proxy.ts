import { NextResponse, type NextRequest } from "next/server";
import { CMS_HOME, cmsAllows, isCmsMode } from "@/lib/app-mode";
import { ADMIN_BASE, siteRoute } from "@/lib/site-routes";
import { lpRewritePath, parseLpHosts } from "@/lp/public-edge";
import { BOOKING_SOURCE_COOKIE, BOOKING_SOURCE_DAYS, parseBookingSource } from "@/lib/domain/social";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const ADMIN_LOGIN = `${ADMIN_BASE}/login`;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // LP の独自ドメイン(環境変数 LP_HOST)では公開 LP だけを出す。管理画面・予約ページは出さない(それ以外のパスは LP の 404)
  const lpPath = lpRewritePath(request.headers.get("x-forwarded-host") ?? request.headers.get("host"), pathname, parseLpHosts(process.env.LP_HOST));
  if (lpPath) return NextResponse.rewrite(new URL(lpPath, request.url));

  // 管理画面のドメイン: トップ・/<URL 名> は公開 LP、管理画面は /admin(src/lib/site-routes.ts)
  const route = siteRoute(pathname);
  if (route.kind === "redirect") {
    // 以前の URL(管理画面が /admin に移る前・公開 LP の /site/…)は、新しい URL へ(ブックマークのため。クエリはそのまま)
    const url = new URL(route.to, request.url);
    url.search = request.nextUrl.search;
    return NextResponse.redirect(url, 308);
  }
  if (route.kind === "lp") return NextResponse.rewrite(new URL(route.to, request.url));

  // CMS モード(サイトの管理画面だけ。src/lib/app-mode.ts): サロンの画面・API は開けない。
  // サロンの画面は LP 作成へ。お客様向けの予約ページ・API は 404
  if (isCmsMode() && !cmsAllows(pathname)) {
    if (pathname === "/book" || pathname.startsWith("/book/") || pathname.startsWith("/api/")) return new NextResponse("Not Found", { status: 404 });
    return NextResponse.redirect(new URL(CMS_HOME, request.url));
  }

  // 予約ページに経路つき(/book?from=instagram など)で来たら、どこから来たかを Cookie に覚える(予約したときに記録する)
  if (pathname === "/book") {
    const from = parseBookingSource(request.nextUrl.searchParams.get("from"));
    if (from) {
      const res = NextResponse.next();
      res.cookies.set(BOOKING_SOURCE_COOKIE, from, { path: "/", maxAge: BOOKING_SOURCE_DAYS * 86400, httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:" });
      return res;
    }
  }

  // cron は CRON_SECRET で個別に認証する。お客様向けの予約ページと LINE ログイン・LP の写真は管理者ログイン不要
  if (
    pathname === ADMIN_LOGIN ||
    pathname === "/api/favicon" || // 設定で変えたサイトのアイコン
    pathname.startsWith("/api/cron") ||
    pathname === "/book" ||
    pathname.startsWith("/book/") ||
    pathname.startsWith("/api/auth/line/") ||
    pathname.startsWith("/api/book/") ||
    pathname.startsWith("/site-assets/") || // 公開 LP の写真
    pathname.startsWith("/api/sms/webhook/") // SMSLINK からの配信結果(URL の秘密の値で確かめる)
  )
    return NextResponse.next();

  const ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(ADMIN_LOGIN, request.url);
  if (pathname !== ADMIN_BASE) url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"],
};
