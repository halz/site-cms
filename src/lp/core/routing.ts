// 公開 LP の URL の出し分け。proxy から使う純関数(DB・環境には触らない)。
// どのドメインでも、トップ(/)が「ホーム」に指定した LP、/<URL 名> がその LP(中身は src/app/site/[[...slug]] で出す)。
//   独自ドメイン(環境変数 LP_HOST。カンマ区切りで複数可): 公開 LP だけを出し、管理画面は出さない(それ以外のパスは 404)
//   管理画面のドメイン: 管理画面は /admin。それ以外の 1 階層のパスを LP の URL 名として探す
//                       (振り分けは src/lib/site-routes.ts。ホームの LP が無ければ、トップは管理画面へ)

/** 公開 LP を出すルート(src/app/site/[[...slug]])。中で使う場所で、外からは /・/<URL 名> で開く(/site/… は転送する) */
export const LP_BASE_PATH = "/site";
/** LP の写真(src/app/site-assets/[id])。独自ドメインでも管理画面のドメインでも、ログインなしで開ける */
export const LP_ASSET_PATH = "/site-assets";
/** 公開 LP がブラウザから読む口(src/app/site-data/reviews)。ログイン不要・どのドメインでも開ける。このパスだけ(/site-data は LP の URL 名として使える) */
export const LP_REVIEWS_PATH = "/site-data/reviews";
/**
 * サイトのアイコン(ファビコン)の URL。設定で変えていれば、写真と同じ /site-assets/ の下の公開用の URL(src/app/site-assets/icon/[v]。
 * ログイン不要・どのドメインでも 200。管理画面の /api/favicon は robots.txt で拒否していて、独自ドメインでは開けないので、公開ページには使わない)。
 * 版(更新時刻)を URL の一部にして、変えたらすぐ反映される。設定していなければ、既定の /icon.svg
 */
export const LP_ICON_PATH = `${LP_ASSET_PATH}/icon`;
export const lpIconUrl = (version: string | null): string => (version ? `${LP_ICON_PATH}/${encodeURIComponent(version)}` : "/icon.svg");

/** 検索・AI 向けのファイル(sitemap.xml・robots.txt・llms.txt・IndexNow のキー)を返すルート(src/app/site-seo)。外からは、サイトの根の /sitemap.xml などで開く */
export const LP_SEO_PATH = "/site-seo";
/** IndexNow のキーのファイル名(/<32 字の 16 進>.txt) */
const INDEX_NOW_FILE = /^\/([a-f0-9]{32})\.txt$/;

/** サイトの根にある、検索・AI 向けのファイルのパスなら、返すルート(rewrite 先)。違えば null */
export function seoRewritePath(pathname: string): string | null {
  if (pathname === "/sitemap.xml") return `${LP_SEO_PATH}/sitemap`;
  if (pathname === "/robots.txt") return `${LP_SEO_PATH}/robots`;
  if (pathname === "/llms.txt") return `${LP_SEO_PATH}/llms`;
  const key = INDEX_NOW_FILE.exec(pathname);
  return key ? `${LP_SEO_PATH}/key/${key[1]}` : null;
}

/** 2 階層のパスは LP に当たらないので、公開 LP の 404 画面になる */
export const LP_NOT_FOUND_PATH = `${LP_BASE_PATH}/not-found/404`;

/** ホスト名を小文字にし、ポート番号と末尾の . を外す */
export function normalizeHost(host: string | null | undefined): string {
  return (host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

export function parseLpHosts(env: string | undefined): string[] {
  return [...new Set((env ?? "").split(",").map(normalizeHost).filter(Boolean))];
}

export function isLpHost(host: string | null | undefined, lpHosts: string[]): boolean {
  const h = normalizeHost(host);
  return h !== "" && lpHosts.includes(h);
}

/**
 * 独自ドメインへのアクセスなら、表示するパス(rewrite 先)を返す。独自ドメインでなければ null(これまでどおり)。
 */
export function lpRewritePath(host: string | null | undefined, pathname: string, lpHosts: string[]): string | null {
  if (!isLpHost(host, lpHosts)) return null;
  if (pathname === "/" || pathname === "") return LP_BASE_PATH;
  if (pathname.startsWith(`${LP_ASSET_PATH}/`)) return pathname; // LP の写真はそのまま出す
  if (pathname === LP_REVIEWS_PATH) return pathname; // 公開ページが読む口
  const seo = seoRewritePath(pathname);
  if (seo) return seo;
  const slug = slugInPath(pathname);
  return slug ? `${LP_BASE_PATH}/${slug}` : LP_NOT_FOUND_PATH;
}

/** 1 階層のパス(/spring または /spring/)が URL 名の形なら、その URL 名。違えば null */
export function slugInPath(pathname: string): string | null {
  const m = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname);
  return m ? m[1] : null;
}

/**
 * 公開ページの URL。独自ドメインがあればそのドメイン、なければ管理画面のドメインの、
 * トップ(「ホーム」の LP)か /<URL 名>。
 */
export function lpPublicUrl(page: { slug: string; isHome: boolean }, opts: { lpHosts: string[]; origin: string }): string {
  const base = opts.lpHosts.length ? `https://${opts.lpHosts[0]}` : opts.origin.replace(/\/+$/, "");
  return page.isHome ? `${base}/` : `${base}/${page.slug}`;
}
