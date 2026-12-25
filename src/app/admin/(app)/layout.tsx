import { connection } from "next/server";
import { isGodMode } from "@/lib/auth";
import { AppHeader } from "@/components/shell/app-header";
import { CommandMenu } from "@/components/shell/command-menu";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { UpdateNotice } from "@/components/shell/update-notice";
import { Sidebar } from "@/components/shell/sidebar";
import { EmbedReady } from "@/components/embed-ready";
import { getConn } from "@/lib/mycrm/store";
import { exactOrigin } from "@/lib/mycrm/url";
import { getEffectiveSettings } from "@/lib/shop-info";
import { lpAccess } from "@/lp/public";
import { currentVersion } from "@/lib/version";

/** 管理画面の枠: メニュー(LP 作成・設定・操作の記録) */
export default async function AppLayout({ children }: LayoutProps<"/admin">) {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const god = await isGodMode();
  const [s, lp, conn] = await Promise.all([getEffectiveSettings(), lpAccess(), getConn()]);
  const features = { god, lp: lp.view, mycrm: conn?.enabled === true }; // mycrm = MyCRM とつながっているときだけ「MyCRM の情報」を出す
  const readyOrigin = conn?.enabled && conn.embed ? exactOrigin(conn.url) : null; // 枠の中で画面が出たことを、つないである MyCRM の origin にだけ知らせる
  const shopName = s.shopName.trim(); // 店舗名が未設定なら空(表示側で「サイト管理」だけにする)
  return (
    <div className="ab-app flex h-dvh overflow-hidden bg-background text-foreground">
      <Sidebar shopName={shopName} features={features} />
      <section className="flex min-w-0 flex-1 flex-col">
        <AppHeader shopName={shopName} features={features} god={god} />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="px-4 py-5 lg:px-6">{children}</div>
        </main>
      </section>
      <CommandMenu features={features} />
      <LiveRefresh />
      {readyOrigin && <EmbedReady origin={readyOrigin} />}
      <UpdateNotice version={currentVersion()} />
    </div>
  );
}
