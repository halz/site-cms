import "server-only";

// Instagram・Google 連携のアプリの設定。アプリ(Meta・Google Cloud)は提供側が 1 つ用意して全店で使うので、
// 店ごとの DB ではなく環境変数(Vercel の Environment Variables)に置く。
//   INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET           … Meta アプリの「Instagram ログインの API」の ID とシークレット
//   GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET … Google Cloud の OAuth クライアント(ビジネスプロフィール用)
//   GOOGLE_MAPS_EMBED_KEY                               … 地図の埋め込み用(Maps Embed API だけを許可したキー。ページに出る)
//   GOOGLE_PLACES_API_KEY                               … 店を探す用(Places API だけを許可したキー。サーバーだけで使う)

export type AppCredentials = { id: string; secret: string };

const env = (k: string) => process.env[k]?.trim() || null;

export function instagramApp(): AppCredentials | null {
  const id = env("INSTAGRAM_APP_ID");
  const secret = env("INSTAGRAM_APP_SECRET");
  return id && secret ? { id, secret } : null;
}

export function googleApp(): AppCredentials | null {
  const id = env("GOOGLE_OAUTH_CLIENT_ID");
  const secret = env("GOOGLE_OAUTH_CLIENT_SECRET");
  return id && secret ? { id, secret } : null;
}

export const mapsEmbedKey = () => env("GOOGLE_MAPS_EMBED_KEY");
export const placesApiKey = () => env("GOOGLE_PLACES_API_KEY");

/** Meta のグラフ API のバージョン(古くなったら環境変数で上げられる) */
export const metaGraphVersion = () => env("META_GRAPH_VERSION") ?? "v24.0";

/**
 * 外部 API の URL。テストのときだけ SOCIAL_API_MOCK_BASE で、まねのサーバーへ向ける
 * (https://graph.instagram.com/me → <base>/graph.instagram.com/me)。本番では設定しない
 */
export function apiUrl(url: string): string {
  const base = env("SOCIAL_API_MOCK_BASE");
  if (!base) return url;
  const u = new URL(url);
  return `${base.replace(/\/+$/, "")}/${u.host}${u.pathname}${u.search}`;
}
