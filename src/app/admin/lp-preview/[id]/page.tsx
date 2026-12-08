import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LpView } from "@/lp/ui/lp-view";
import { lpHost } from "@/lp/host/server";
import { getLpPage, getLpVersion, listLpNavPages } from "@/lp/server/store";
import { getHomeHeader, readLpSite } from "@/lp/server/site";
import { buildSiteView } from "@/lp/core/site";
import { LP_VERSION_KIND_LABELS } from "@/lp/core/history";
import { requireLpView } from "@/lp/server/guards";

export const metadata: Metadata = { title: "LP のプレビュー" };

/**
 * 下書きのプレビュー(管理画面のメニューは出さない)。ログインしていて、LP を開ける人だけが見られる。
 * ?v=<版の番号> を付けると、履歴の版を出す
 */
export default async function LpPreviewPage({ params, searchParams }: PageProps<"/admin/lp-preview/[id]">) {
  await connection();
  await requireLpView();
  const { id } = await params;
  const page = await getLpPage(Number(id));
  if (!page) notFound();
  const v = (await searchParams).v;
  const version = typeof v === "string" ? await getLpVersion(page.id, Number(v)) : null;
  if (typeof v === "string" && !version) notFound();
  const [data, { site: lpSite, saved: siteSaved }, navPages, homeHeader] = await Promise.all([lpHost.data.load({ live: true }), readLpSite(), listLpNavPages(), getHomeHeader()]);
  // ナビの行き先は、ほかのページのプレビュー。下書きのページも並べ、「未公開」の印を付ける
  const site = buildSiteView(lpSite, navPages, page.id, { saved: siteSaved, preview: true, homeHeader });
  const when = version ? new Date(version.createdAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <div className="flex min-h-dvh flex-col">
      {/* 高さを決めておき、LP のヘッダーはこの帯のすぐ下に止める(--lp-sticky-top) */}
      <div className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-3 border-b border-border bg-background/95 px-4 text-[13px] backdrop-blur">
        <span className="chip border" style={{ color: "var(--tag-amber-text)", background: "var(--tag-amber-bg)", borderColor: "var(--tag-amber-border)" }}>
          {version ? "履歴の版" : "下書きのプレビュー"}
        </span>
        <span className="min-w-0 flex-1 truncate text-soft">
          {version ? `${page.title}（${when} の「${LP_VERSION_KIND_LABELS[version.kind]}」${version.label ? `: ${version.label}` : ""}）` : `${page.title}（お客様にはまだ見えていない内容です）`}
        </span>
        <Link href={`/admin/lp/${page.id}`} className="btn-secondary">
          管理画面へ戻る
        </Link>
      </div>
      <div className="flex-1" style={{ "--lp-sticky-top": "48px" } as React.CSSProperties}>
        <LpView doc={version?.doc ?? page.draft} data={data} motion site={site} />
      </div>
    </div>
  );
}
