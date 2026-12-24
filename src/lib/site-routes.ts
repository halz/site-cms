// 管理画面のドメインでの URL の振り分け(proxy から使う純関数。DB・環境には触らない)。
//   /admin/…       管理画面(ログインが必要)
//   /book/…・/api/… サロン時代の予約ページ(いまは無い)・API(これまでどおり)
//   /              「ホーム」に指定した公開 LP(無ければ管理画面へ。src/app/site/[[...slug]])
//   /<URL 名>      その公開 LP
//   以前の URL     /login・/reservations など(管理画面が /admin に移る前)と /site/…(公開 LP の以前の URL)は、新しい URL へ転送する
import { LP_ASSET_PATH, LP_BASE_PATH, LP_NOT_FOUND_PATH, LP_RESERVED_SLUGS, LP_REVIEWS_PATH, seoRewritePath, slugInPath } from "@/lp/public-edge";

export const ADMIN_BASE = "/admin";

/** 管理画面が /admin に移る前の、管理画面の 1 階層めの名前(開くと /admin/… へ転送する) */
export const LEGACY_ADMIN_ROOTS = [
  "login",
  "lp",
  "lp-editor",
  "lp-preview",
  "reservations",
  "reception",
  "checkout",
  "messages",
  "customers",
  "inventory",
  "stocktake",
  "purchases",
  "suppliers",
  "sales",
  "reports",
  "marketing",
  "settings",
  "promotions",
  "audit",
  "receipt",
] as const;

/** そのまま出すパス(アプリの画面・API・写真) */
const APP_ROOTS = ["admin", "api", "book", LP_ASSET_PATH.slice(1)];

export type SiteRoute =
  | { kind: "app" } // アプリの画面・API(ログインの確認などは proxy で)
  | { kind: "redirect"; to: string } // 以前の URL → 新しい URL(クエリはそのまま付ける)
  | { kind: "lp"; to: string }; // 公開 LP を出す(rewrite 先)

const firstSegment = (pathname: string) => pathname.split("/")[1] ?? "";

export function siteRoute(pathname: string): SiteRoute {
  if (pathname === "/" || pathname === "") return { kind: "lp", to: LP_BASE_PATH };
  // 検索・AI 向けのファイル(sitemap.xml・robots.txt・llms.txt・IndexNow のキー)。サイトの根に置く
  const seo = seoRewritePath(pathname);
  if (seo) return { kind: "lp", to: seo };
  if (pathname === LP_REVIEWS_PATH) return { kind: "app" }; // 公開 LP がブラウザから読む口
  const head = firstSegment(pathname);
  if (APP_ROOTS.includes(head)) return { kind: "app" };
  // 公開 LP の以前の URL: /site → /、/site/<URL 名> → /<URL 名>
  if (head === LP_BASE_PATH.slice(1)) {
    const rest = pathname.slice(LP_BASE_PATH.length);
    return { kind: "redirect", to: rest === "" || rest === "/" ? "/" : rest };
  }
  // 管理画面の以前の URL: /reservations/12 → /admin/reservations/12
  if ((LEGACY_ADMIN_ROOTS as readonly string[]).includes(head)) return { kind: "redirect", to: `${ADMIN_BASE}${pathname}` };
  // 1 階層の URL 名の形なら、その LP。それ以外(2 階層・大文字など)は公開 LP の 404
  const slug = slugInPath(pathname);
  return { kind: "lp", to: slug && !LP_RESERVED_SLUGS.includes(slug) ? `${LP_BASE_PATH}/${slug}` : LP_NOT_FOUND_PATH };
}

/**
 * 管理画面のトップ(/admin。ログイン直後も、権限が足りずに戻されたときも、ここを通る)から移る先。
 * 行き先は、その人が開ける画面で決める。LP を開ける人(編集か公開の権限がある人)は LP 作成、開けない人は設定。
 * /admin/lp は開けない人を /admin へ戻すので、開けない人を /admin/lp へ移すと、リダイレクトが止まらなくなる。
 * 設定(/admin/settings)は、ログインしていれば誰でも開けて、/admin へは戻さない。
 */
export const adminHomeFor = (canViewLp: boolean) => (canViewLp ? `${ADMIN_BASE}/lp` : `${ADMIN_BASE}/settings`);
