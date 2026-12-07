import { connection } from "next/server";
import { isGodMode } from "@/lib/auth";
import { AppHeader } from "@/components/shell/app-header";
import { CommandMenu } from "@/components/shell/command-menu";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { UpdateNotice } from "@/components/shell/update-notice";
import { Sidebar } from "@/components/shell/sidebar";
import { getSettings } from "@/lib/settings";
import { lpAccess } from "@/lp/public";
import { currentVersion } from "@/lib/version";

/** 管理画面の枠: メニュー(LP 作成・設定・操作の記録) */
export default async function AppLayout({ children }: LayoutProps<"/admin">) {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const god = await isGodMode();
  const [s, lp] = await Promise.all([getSettings(), lpAccess()]);
  const features = { god, lp: lp.view };
  const shopName = s.shopName.trim(); // 店舗名が未設定なら空(表示側で「サイト管理」だけにする)
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar shopName={shopName} features={features} />
      <section className="flex min-w-0 flex-1 flex-col">
        <AppHeader shopName={shopName} features={features} god={god} />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-4 py-5 lg:px-6">{children}</div>
        </main>
      </section>
      <CommandMenu features={features} />
      <LiveRefresh />
      <UpdateNotice version={currentVersion()} />
    </div>
  );
}
