import "server-only";
import { getLpSettings } from "@/lp/server/settings";
import { listLpNavPages } from "@/lp/server/store";
import { LpSnsSettingsForm } from "./sns-settings-form";

/**
 * 設定のカード「SNS・連絡先」。保存してある設定とこのサイトのページ(プライバシーのページの選び先)を読んで、フォームに渡す。
 * instagramHandle = 既存の Instagram 連携で登録してあるアカウント名(読むだけ。画面の外にある設定なので、呼ぶ側から受け取る)
 */
export async function LpSnsSettingsCard({ instagramHandle, canEdit }: { instagramHandle: string | null; canEdit: boolean }) {
  const [settings, pages] = await Promise.all([getLpSettings(), listLpNavPages()]);
  return <LpSnsSettingsForm value={settings.sns} instagramHandle={instagramHandle} pages={pages.map((p) => ({ id: p.id, title: p.title, published: p.published }))} canEdit={canEdit} />;
}
