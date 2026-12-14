import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_BASE, siteRoute } from "@/lib/site-routes";
import { LP_BASE_PATH, lpRewritePath, parseLpHosts } from "@/lp/public-edge";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { frameAncestorsValue, getEmbedState } from "@/lib/mycrm/embed";
import { EMBED_ENTRY_PATH } from "@/lib/mycrm/url";

const ADMIN_LOGIN = `${ADMIN_BASE}/login`;

/**
 * 管理画面(/admin 以下)の応答には、「どこの画面の中に出してよいか」を付ける(frame-ancestors)。
 * 「MyCRM の中に表示する」がオンで接続中なら、自分と、つないである MyCRM の origin だけ。それ以外は自分だけ。
 * 公開ページ(LP)には付けない(読まない)。設定は短く覚える(5 秒)ので、切り替えは数秒で効く
 */
async function withFrameRule(pathname: string, res: NextResponse): Promise<NextResponse> {
  if (pathname !== ADMIN_BASE && !pathname.startsWith(`${ADMIN_BASE}/`)) return res;
  res.headers.set("Content-Security-Policy", frameAncestorsValue(await getEmbedState()));
  return res;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // LP の独自ドメイン(環境変数 LP_HOST)では公開 LP だけを出す。管理画面は出さない(それ以外のパスは LP の 404)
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
  if (route.kind === "lp") {
    // 独自ドメイン(LP_HOST)があるのに、管理画面のドメインで公開ページが開かれたとき: 検索に載るのは独自ドメイン側だけにする。
    // 転送(301)にしないのは、管理画面のドメインの「/」が管理画面の入口を兼ねていて、転送を覚えられると戻しにくいため。
    // ページの <head> の noindex・独自ドメインへの正規 URL と合わせて、X-Robots-Tag でも知らせる(公開ページだけ。/site-seo のファイルは別に処理)
    const isPage = route.to === LP_BASE_PATH || route.to.startsWith(`${LP_BASE_PATH}/`);
    if (isPage && parseLpHosts(process.env.LP_HOST).length > 0) return NextResponse.rewrite(new URL(route.to, request.url), { headers: { "X-Robots-Tag": "noindex, nofollow" } });
    return NextResponse.rewrite(new URL(route.to, request.url));
  }

  // cron は CRON_SECRET で個別に認証する。LINE ログイン・予約の写真・LP の写真・SMS の Webhook は管理者ログイン不要
  // (サロン時代から残している API は、設定 → API でオンのときだけ動く。src/lib/api-guard.ts)
  if (pathname === ADMIN_LOGIN) return withFrameRule(pathname, NextResponse.next());
  if (
    pathname === EMBED_ENTRY_PATH || // MyCRM の画面の中から開く口(印を MyCRM に確かめる。route.ts の中で、スイッチ・Origin・印の形を確かめる)
    pathname === "/api/favicon" || // 設定で変えたサイトのアイコン
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/api/auth/line/") ||
    pathname.startsWith("/api/book/") ||
    pathname.startsWith("/site-assets/") || // 公開 LP の写真
    pathname.startsWith("/api/sms/webhook/") // SMSLINK からの配信結果(URL の秘密の値で確かめる)
  )
    return NextResponse.next();

  const ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return withFrameRule(pathname, NextResponse.next());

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
