import "server-only";
import { lpAccess, type LpAccess } from "@/lp/server/guards";

// Instagram・Google 連携は「LP 作成」に含まれる機能。LP 作成がオンのときだけ使える。
//   見る(口コミ・集客の画面)   … LP を開ける人(編集か公開の権限)
//   接続・Google への反映・返信 … LP を公開できる人(お店の外に出る操作のため)

export type SocialAccess = { enabled: boolean; view: boolean; manage: boolean };

export async function socialAccess(): Promise<SocialAccess> {
  const a: LpAccess = await lpAccess();
  return { enabled: a.enabled, view: a.view, manage: a.publish };
}

/** Server Action の先頭で呼ぶ。接続・反映・返信ができなければ例外 */
export async function requireSocialManage(): Promise<void> {
  const a = await socialAccess();
  if (!a.manage) throw new Error(a.enabled ? "Instagram・Google 連携を変更する権限がありません（LP を公開できる人だけ）" : "LP 作成の機能はオフになっています");
}
