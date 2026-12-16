import "server-only";
import { redirect } from "next/navigation";
import { lpHost } from "@/lp/host/server";
import type { LpAccess } from "@/lp/core/ports";

export type { LpAccess };

/** ログイン中の人が LP でできること(決め方は、載っているアプリの側。src/lp/host/server.ts) */
export const lpAccess = (): Promise<LpAccess> => lpHost.auth.access();

/** LP の画面の先頭で呼ぶ。開けない人は /admin へ戻す(/admin が、その人の開ける画面へ移す。?denied=lp は、MyCRM の中から入った人への「まだ使えません」の案内の印) */
export async function requireLpView(): Promise<LpAccess> {
  const a = await lpAccess();
  if (!a.view) redirect("/admin?denied=lp");
  return a;
}

/** 編集できない理由(編集できるなら null)。画面に出す文 */
export const editDeniedReason = (a: LpAccess): string | null => (a.edit ? null : a.enabled ? "LP を編集する権限がありません" : "LP 作成の機能はオフになっています");

/** Server Action の先頭で呼ぶ。編集できなければ例外 */
export async function requireLpEdit(): Promise<LpAccess> {
  const a = await lpAccess();
  const denied = editDeniedReason(a);
  if (denied) throw new Error(denied);
  return a;
}

/** Server Action の先頭で呼ぶ。公開・非公開・削除ができなければ例外 */
export async function requireLpPublish(): Promise<LpAccess> {
  const a = await lpAccess();
  if (!a.publish) throw new Error(a.enabled ? "LP を公開する権限がありません" : "LP 作成の機能はオフになっています");
  return a;
}
