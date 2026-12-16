import "server-only";
import { cookies } from "next/headers";
import { readSession } from "@/lib/session";

// MyCRM の枠の中(rota_embed_session で入った人)向けの案内に使う小さな部品

/** いまの人が、MyCRM の枠の中から入った人か(共通パスワードで入った人は false) */
export async function isEmbedSession(): Promise<boolean> {
  const store = await cookies();
  return (await readSession((n) => store.get(n)?.value))?.via === "embed";
}

/** MyCRM の左のメニューの項目(画面のキー)と、画面の名前。キーは src/lib/mycrm/url.ts の EMBED_TARGETS と同じ */
export const DENIED_SCREENS = {
  lp: "ページ作成",
  marketing: "口コミ・集客",
  instagram: "Instagram 連携",
  google: "Google 連携",
  search: "検索と AI への表示",
} as const;
export type DeniedKey = keyof typeof DENIED_SCREENS;
export const isDeniedKey = (v: unknown): v is DeniedKey => typeof v === "string" && Object.hasOwn(DENIED_SCREENS, v);

/** 開けない人の移し先。枠の中の人は「ここはまだ使えません」の画面へ、それ以外は今までどおり fallback へ */
export async function deniedHref(key: DeniedKey, fallback: string): Promise<string> {
  return (await isEmbedSession()) ? `/admin/embed-denied?to=${key}` : fallback;
}
