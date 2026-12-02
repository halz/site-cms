import "server-only";
import { currentAdminOrigin } from "@/lp/server/origin";

/** ログインから戻ってくる URL(提供側のアプリに、店ごとの管理画面のドメインで登録しておく)。LP の独自ドメインからは null */
export async function socialRedirectUri(provider: "instagram" | "google"): Promise<string | null> {
  const origin = await currentAdminOrigin();
  return origin ? `${origin}/api/social/${provider}/callback` : null;
}

/** 接続に失敗した理由を設定画面に渡す Cookie(60 秒だけ) */
export const SOCIAL_FLASH_COOKIE = "social_flash";
