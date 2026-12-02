// アプリの動かし方(モード)。環境変数 APP_MODE で決める。純粋な関数だけ(proxy・テストからも使う)。
//   salon(既定) = サロンの管理画面(予約・会計・在庫…と、LP 作成)
//   cms         = サイトの管理画面(LP 作成・店舗情報・AI と Instagram / Google 連携の設定・権限・操作の記録だけ)。
//                 お店ごとに Vercel のプロジェクトと DB を分けてデプロイする(docs/cms-deploy.md)

export type AppMode = "salon" | "cms";

/** 値の前後の空白・引用符と大文字・小文字の違いは無視する(Vercel の画面で「 cms」「CMS」「"cms"」と入れても CMS モード) */
export const parseAppMode = (value: string | undefined): AppMode =>
  (value ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim().toLowerCase() === "cms" ? "cms" : "salon";

export const appMode = (): AppMode => parseAppMode(process.env.APP_MODE);
export const isCmsMode = () => appMode() === "cms";

/** CMS モードで開ける管理画面(この下の画面も含む)。公開 LP(/・/<URL 名>)は proxy が先に出すので、ここには入れない */
const CMS_PAGES = ["/admin/lp", "/admin/lp-editor", "/admin/lp-preview", "/site-assets", "/admin/settings/ai", "/admin/settings/instagram", "/admin/settings/google", "/admin/settings/permissions", "/admin/marketing", "/admin/audit", "/admin/login"];
/** CMS モードで開ける画面(その画面だけ。下の画面は含まない) */
const CMS_EXACT = ["/admin/settings"];
/** CMS モードで使える API */
const CMS_APIS = ["/api/social", "/api/cron", "/api/favicon", "/api/export/audit", "/api/version"];

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** CMS モードで、その URL を開いてよいか */
export function cmsAllows(pathname: string): boolean {
  if (CMS_EXACT.includes(pathname)) return true;
  return [...CMS_PAGES, ...CMS_APIS].some((base) => under(pathname, base));
}

/** CMS モードのトップ(ログインしたときと、開けない画面から移る先) */
export const CMS_HOME = "/admin/lp";
