import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionRole, SESSION_COOKIE, type SessionRole } from "./session";

async function currentRole(): Promise<SessionRole | null> {
  const store = await cookies();
  return getSessionRole(store.get(SESSION_COOKIE)?.value);
}

/** Server Action の先頭で呼ぶ。proxy に加えた二重チェック */
export async function requireAuth(): Promise<void> {
  if (!(await currentRole())) redirect("/login");
}

/** Godmode(オーナー専用の全権限)でログインしているか */
export async function isGodMode(): Promise<boolean> {
  return (await currentRole()) === "god";
}

/** Godmode でしかできない操作(会計の修正・削除など)の先頭で呼ぶ。Godmode でなければ例外 */
export async function requireGod(): Promise<void> {
  const role = await currentRole();
  if (!role) redirect("/login");
  if (role !== "god") throw new Error("この操作はオーナー（Godmode）だけができます");
}
