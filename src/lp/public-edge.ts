// LP(将来の CMS)の外から使う入口のうち、純粋な関数・型・定数だけを集めたもの。
// DB やサーバーの機能を読まないので、proxy.ts・テスト・DB の型定義(schema.ts)からも使える。
// サーバーの処理(設定・権限・キャッシュ)は public.ts から。LP の外のコードは、この 2 つ以外の src/lp の中を直接読まない(ESLint で確かめる)
export { LP_ASSET_PATH, LP_BASE_PATH, LP_ICON_PATH, LP_NOT_FOUND_PATH, LP_REVIEWS_PATH, lpIconUrl, lpPublicUrl, lpRewritePath, parseLpHosts, seoRewritePath, slugInPath } from "./core/routing";
export { LP_RESERVED_SLUGS } from "./core/doc";
export { offRedirectUrlError, REVIEW_POOL, sniffImageType } from "./core/doc";
export type { LpData, LpDoc, LpSectionType, LpSettings } from "./core/doc";
export type { LpPlaceReview, LpPlaceReviews } from "./core/sources";
export { resolveSchemaType } from "./core/seo-settings";
