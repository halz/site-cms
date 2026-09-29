import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getSettings } from "@/lib/settings";
import { logout } from "../../login/actions";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "設定" };

export default async function SettingsPage() {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const s = await getSettings();
  return (
    <div className="space-y-4">
      <PageHeader title="設定" />
      <Link href="/settings/menus" className="card flex items-center justify-between">
        <span className="font-semibold">メニュー・料金・所要時間</span>
        <ChevronRight />
      </Link>
      <Link href="/promotions" className="card flex items-center justify-between">
        <span className="font-semibold">プロモーション（セット価格）</span>
        <ChevronRight />
      </Link>
      <SettingsForm settings={s} />
      <form action={logout}>
        <button className="btn-ghost w-full">ログアウト</button>
      </form>
    </div>
  );
}
