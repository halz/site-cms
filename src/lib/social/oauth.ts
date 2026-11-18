import "server-only";
import { cookies } from "next/headers";
import { safeEqual } from "@/lib/safe-equal";

// OAuth のログイン(Instagram・Google)の state。ログイン画面へ送り出すときに Cookie に覚え、戻ってきたときに照らし合わせる
// (他人が用意した「接続」リンクで、この店に別のアカウントをつながせる攻撃を防ぐ)

const COOKIE = "social_oauth";
export type OAuthProvider = "instagram" | "google";

export async function newOAuthState(provider: OAuthProvider, secure: boolean): Promise<string> {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
  (await cookies()).set(COOKIE, `${provider}.${state}`, { httpOnly: true, secure, sameSite: "lax", path: "/api/social", maxAge: 600 });
  return state;
}

/** 戻ってきた state が、送り出したときのものと同じか(確かめたら Cookie は消す) */
export async function checkOAuthState(provider: OAuthProvider, state: string | null): Promise<boolean> {
  const store = await cookies();
  const saved = store.get(COOKIE)?.value ?? "";
  store.delete({ name: COOKIE, path: "/api/social" });
  return Boolean(state) && safeEqual(saved, `${provider}.${state}`);
}
