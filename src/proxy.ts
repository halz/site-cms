import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_BASE, siteRoute } from "@/lib/site-routes";
import { lpRewritePath, parseLpHosts } from "@/lp/public-edge";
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

  // cron は CRON_SECRET で個別に認証する。LINE ログイン・予約の写真・LP の写真・SMS の Webhook は管理者ログイン不要
  // (サロン時代から残している API は、設定 → API でオンのときだけ動く。src/lib/api-guard.ts)
  if (
    pathname === ADMIN_LOGIN ||
    pathname === "/api/favicon" || // 設定で変えたサイトのアイコン
    pathname.startsWith("/api/cron") ||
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
