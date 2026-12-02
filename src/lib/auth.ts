import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { mayEditSale, mayManageSms, mayVoidSale } from "./domain/permissions";
import { getSessionRole, SESSION_COOKIE, type SessionRole } from "./session";
import { getPermissionSettings, getSmsSettings } from "./settings";

async function currentRole(): Promise<SessionRole | null> {
  const store = await cookies();
  return getSessionRole(store.get(SESSION_COOKIE)?.value);
}

/** Server Action の先頭で呼ぶ。proxy に加えた二重チェック */
export async function requireAuth(): Promise<void> {
  if (!(await currentRole())) redirect("/admin/login");
}

/** 操作履歴の actor: Godmode なら owner、通常のログインなら staff */
export async function auditActor(): Promise<"owner" | "staff"> {
  return (await currentRole()) === "god" ? "owner" : "staff";
}

/** Godmode(オーナー専用の全権限)でログインしているか */
export async function isGodMode(): Promise<boolean> {
  return (await currentRole()) === "god";
}

/** Godmode でしかできない操作(会計の修正・削除など)の先頭で呼ぶ。Godmode でなければ例外 */
export async function requireGod(): Promise<void> {
  const role = await currentRole();
  if (!role) redirect("/admin/login");
  if (role !== "god") throw new Error("この操作はオーナー（Godmode）だけができます");
}

/** 会計を修正できるか(Godmode、または設定 → 権限でスタッフに許可されている) */
export async function canEditSale(): Promise<boolean> {
  const [role, p] = await Promise.all([currentRole(), getPermissionSettings()]);
  return mayEditSale(role, p);
}

/** 会計を削除できるか(Godmode、または設定 → 権限でスタッフに許可されている) */
export async function canVoidSale(): Promise<boolean> {
  const [role, p] = await Promise.all([currentRole(), getPermissionSettings()]);
  return mayVoidSale(role, p);
}

/** SMS 連携の設定を見る・変えられるか(Godmode、または SMS がオンで設定 → 権限でスタッフに許可されている) */
export async function canManageSms(): Promise<boolean> {
  const [role, p, s] = await Promise.all([currentRole(), getPermissionSettings(), getSmsSettings()]);
  return mayManageSms(role, p, s.enabled);
}
