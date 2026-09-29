import { connection } from "next/server";
import Link from "next/link";
import { BottomNav } from "@/components/bottom-nav";
import { GearIcon } from "@/components/icons";
import { Sidebar } from "@/components/sidebar";
import { countPendingByKind } from "@/lib/data/messages";
import { countAwaitingCheckout } from "@/lib/data/reservations";
import { jstDate } from "@/lib/domain/time";
import { getSettings } from "@/lib/settings";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const today = jstDate();
  const [s, pending, awaiting] = await Promise.all([getSettings(), countPendingByKind(today), countAwaitingCheckout(today)]);
  const pendingCount = Object.values(pending).reduce((a, n) => a + (n ?? 0), 0);
  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar shopName={s.shopName} pendingMessages={pendingCount} awaitingCheckout={awaiting} />
      <div className="min-w-0 flex-1 pb-24 lg:pb-0">
        <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur lg:hidden">
          <div className="mx-auto flex h-12 max-w-3xl items-center px-4">
            <Link href="/" className="font-serif text-lg font-bold text-accent">
              {s.shopName}
            </Link>
            <span className="ml-2 text-xs text-muted">管理</span>
            <Link href="/settings" className="ml-auto rounded-lg p-2 text-muted" aria-label="設定">
              <GearIcon className="size-5" />
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-4 lg:max-w-6xl lg:px-8 lg:py-6">{children}</main>
      </div>
      <BottomNav pendingMessages={pendingCount} />
    </div>
  );
}
