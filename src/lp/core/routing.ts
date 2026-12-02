// LP の独自ドメインでの出し分け。proxy から使う純関数(DB・環境には触らない)。
// 独自ドメイン(環境変数 LP_HOST。カンマ区切りで複数可)では公開 LP だけを出し、管理画面や予約ページは出さない。
//   独自ドメインの /        → /site        (「ホーム」に指定した LP)
//   独自ドメインの /spring  → /site/spring (その URL 名の LP)
//   それ以外のパス          → 404

/** 公開 LP のルート(src/app/site/[[...slug]])。管理画面のドメインでは /site/… で同じページを開ける */
export const LP_BASE_PATH = "/site";
/** LP の写真(src/app/site-assets/[id])。独自ドメインでも管理画面のドメインでも、ログインなしで開ける */
export const LP_ASSET_PATH = "/site-assets";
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
  const m = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname);
  return m ? `${LP_BASE_PATH}/${m[1]}` : LP_NOT_FOUND_PATH;
}

/** 管理画面のドメインで、ログインなしで開ける公開 LP のパスか(LP と、その写真) */
export function isPublicLpPath(pathname: string): boolean {
  return pathname === LP_BASE_PATH || pathname.startsWith(`${LP_BASE_PATH}/`) || pathname.startsWith(`${LP_ASSET_PATH}/`);
}

/**
 * 公開ページの URL。独自ドメインがあればそのトップ(「ホーム」の LP)か /<URL 名>、
 * なければ管理画面のドメインの /site(「ホーム」)か /site/<URL 名>。
 */
export function lpPublicUrl(page: { slug: string; isHome: boolean }, opts: { lpHosts: string[]; origin: string }): string {
  const base = opts.lpHosts.length ? `https://${opts.lpHosts[0]}` : `${opts.origin.replace(/\/+$/, "")}${LP_BASE_PATH}`;
  if (page.isHome) return opts.lpHosts.length ? `${base}/` : base;
  return `${base}/${page.slug}`;
}
