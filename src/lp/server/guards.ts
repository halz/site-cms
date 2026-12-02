import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { mayEditLp, mayPublishLp } from "@/lib/domain/permissions";
import { getSessionRole, SESSION_COOKIE } from "@/lib/session";
import { getPermissionSettings } from "@/lib/settings";
import { getLpSettings } from "./settings";

export type LpAccess = {
  enabled: boolean; // LP 機能がオン
  edit: boolean; // 作成・編集(下書きまで)
  publish: boolean; // 公開・非公開・削除
  view: boolean; // LP の画面を開ける(編集か公開のどちらかができる)
};

/** ログイン中の人が LP でできること(Godmode は機能がオンなら全部。スタッフは設定 → 権限で許可されたものだけ) */
export async function lpAccess(): Promise<LpAccess> {
  const store = await cookies();
  const [role, p, s] = await Promise.all([getSessionRole(store.get(SESSION_COOKIE)?.value), getPermissionSettings(), getLpSettings()]);
  const edit = mayEditLp(role, p, s.enabled);
  const publish = mayPublishLp(role, p, s.enabled);
  return { enabled: s.enabled, edit, publish, view: edit || publish };
}

/** LP の画面の先頭で呼ぶ。開けない人はダッシュボードへ戻す */
export async function requireLpView(): Promise<LpAccess> {
  const a = await lpAccess();
  if (!a.view) redirect("/");
  return a;
}

/** Server Action の先頭で呼ぶ。編集できなければ例外 */
export async function requireLpEdit(): Promise<LpAccess> {
  const a = await lpAccess();
  if (!a.edit) throw new Error(a.enabled ? "LP を編集する権限がありません" : "LP 作成の機能はオフになっています");
  return a;
}

/** Server Action の先頭で呼ぶ。公開・非公開・削除ができなければ例外 */
export async function requireLpPublish(): Promise<LpAccess> {
  const a = await lpAccess();
  if (!a.publish) throw new Error(a.enabled ? "LP を公開する権限がありません" : "LP 作成の機能はオフになっています");
  return a;
}
