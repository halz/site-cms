import "server-only";
import { resolveSocialApps, type ResolvedSocialApps } from "@/lib/domain/social";
import { getSocialApps } from "./store";

// Instagram・Google 連携のアプリの設定。アプリ(Meta・Google Cloud)は提供側が 1 つ用意して全店で使う。
// 提供側(Godmode)が「設定 → Instagram 連携 / Google 連携」の画面で入れる。画面で入れていない項目は環境変数を使う。
//   INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET           … Meta アプリの「Instagram ログインの API」の ID とシークレット
//   GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET … Google Cloud の OAuth クライアント(ビジネスプロフィール用)
//   GOOGLE_MAPS_EMBED_KEY                               … 地図の埋め込み用(Maps Embed API だけを許可したキー。ページに出る)
//   GOOGLE_PLACES_API_KEY                               … 店を探す用(Places API だけを許可したキー。サーバーだけで使う)

export type AppCredentials = { id: string; secret: string };

const env = (k: string) => process.env[k]?.trim() || null;

/** 実際に使う値(画面 > 環境変数)と、その出どころ */
export async function socialApps(): Promise<ResolvedSocialApps> {
  return resolveSocialApps(await getSocialApps(), process.env);
}

export async function instagramApp(apps?: ResolvedSocialApps): Promise<AppCredentials | null> {
  const a = apps ?? (await socialApps());
  return a.instagramAppId.value && a.instagramAppSecret.value ? { id: a.instagramAppId.value, secret: a.instagramAppSecret.value } : null;
}

export async function googleApp(apps?: ResolvedSocialApps): Promise<AppCredentials | null> {
  const a = apps ?? (await socialApps());
  return a.googleClientId.value && a.googleClientSecret.value ? { id: a.googleClientId.value, secret: a.googleClientSecret.value } : null;
}

export const mapsEmbedKey = async (apps?: ResolvedSocialApps) => (apps ?? (await socialApps())).mapsEmbedKey.value;
export const placesApiKey = async (apps?: ResolvedSocialApps) => (apps ?? (await socialApps())).placesApiKey.value;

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
