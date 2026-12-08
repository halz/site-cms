import Link from "next/link";
import { PageHeader } from "@/lp/host/ui";
import { lpHost } from "@/lp/host/server";
import { headerView } from "@/lp/core/doc";
import { requireLpView } from "@/lp/server/guards";
import { getLpPage, listLpNavPages } from "@/lp/server/store";
import { getLpSite } from "@/lp/server/site";
import { SiteForm, type SitePreview } from "./site-form";

const TABS = [
  { id: "nav", label: "ナビ", href: "/admin/lp/site" },
  { id: "footer", label: "フッター", href: "/admin/lp/site/footer" },
] as const;

/** サイト共通のナビ・フッターの設定の画面(タブ 2 つ。どちらも同じ設定を、別の面から直す) */
export async function SiteScreen({ tab }: { tab: "nav" | "footer" }) {
  const access = await requireLpView();
  const [site, pages, data] = await Promise.all([getLpSite(), listLpNavPages(), lpHost.data.load({ live: true })]);
  // 見た目の確認には、ホームのページ(無ければ最初のページ)の配色・ヘッダーを使う
  const homeId = (pages.find((p) => p.isHome) ?? pages[0])?.id;
  const home = homeId ? await getLpPage(homeId) : null;
  const doc = home ? (home.published ?? home.draft) : null;
  const preview: SitePreview | null =
    home && doc ? { theme: doc.theme, header: { show: "always", style: doc.header.style, tone: doc.header.tone, progress: false }, view: headerView(doc.header, data), homeId: home.id, data } : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="ナビ・フッター" back="/admin/lp" />
      <p className="-mt-2 text-[13px] leading-relaxed text-soft">全ページで同じ、ヘッダーのメニューとフッターの設定です。保存すると、すぐお客様のページに反映されます。</p>
      <nav aria-label="設定の種類" className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={t.id === tab ? "page" : undefined}
            className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-[14px] ${t.id === tab ? "border-primary font-medium text-foreground" : "border-transparent text-soft hover:text-foreground"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <SiteForm tab={tab} site={site} pages={pages} canEdit={access.publish} preview={preview} />
    </div>
  );
}
