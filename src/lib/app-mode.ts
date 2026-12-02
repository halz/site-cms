// アプリの動かし方(モード)。環境変数 APP_MODE で決める。純粋な関数だけ(proxy・テストからも使う)。
//   salon(既定) = サロンの管理画面(予約・会計・在庫…と、LP 作成)
//   cms         = サイトの管理画面(LP 作成・店舗情報・AI と Instagram / Google 連携の設定・権限・操作の記録だけ)。
//                 お店ごとに Vercel のプロジェクトと DB を分けてデプロイする(docs/cms-deploy.md)

export type AppMode = "salon" | "cms";

export const appMode = (): AppMode => (process.env.APP_MODE === "cms" ? "cms" : "salon");
export const isCmsMode = () => appMode() === "cms";

/** CMS モードで開ける画面(この下の画面も含む) */
const CMS_PAGES = ["/lp", "/lp-editor", "/lp-preview", "/site", "/site-assets", "/settings/ai", "/settings/instagram", "/settings/google", "/settings/permissions", "/marketing", "/audit", "/login"];
/** CMS モードで開ける画面(その画面だけ。下の画面は含まない) */
const CMS_EXACT = ["/settings"];
/** CMS モードで使える API */
const CMS_APIS = ["/api/social", "/api/cron", "/api/favicon", "/api/export/audit", "/api/version"];

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** CMS モードで、その URL を開いてよいか */
export function cmsAllows(pathname: string): boolean {
  if (CMS_EXACT.includes(pathname)) return true;
  return [...CMS_PAGES, ...CMS_APIS].some((base) => under(pathname, base));
}

/** CMS モードのトップ(ログインしたときと、開けない画面から移る先) */
export const CMS_HOME = "/lp";
