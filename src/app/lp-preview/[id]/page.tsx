import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LpView } from "@/components/lp/lp-view";
import { getLpPage, loadLpData } from "@/lib/data/lp";
import { requireLpView } from "@/lib/lp/auth";

export const metadata: Metadata = { title: "LP のプレビュー" };

/** 下書きのプレビュー(管理画面のメニューは出さない)。ログインしていて、LP を開ける人だけが見られる */
export default async function LpPreviewPage({ params }: PageProps<"/lp-preview/[id]">) {
  await connection();
  await requireLpView();
  const { id } = await params;
  const page = await getLpPage(Number(id));
  if (!page) notFound();
  const data = await loadLpData();
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/95 px-4 py-2 text-[13px] backdrop-blur">
        <span className="chip border" style={{ color: "var(--tag-amber-text)", background: "var(--tag-amber-bg)", borderColor: "var(--tag-amber-border)" }}>
          下書きのプレビュー
        </span>
        <span className="min-w-0 flex-1 truncate text-soft">{page.title}（お客様にはまだ見えていない内容です）</span>
        <Link href={`/lp/${page.id}`} className="btn-secondary">
          管理画面へ戻る
        </Link>
      </div>
      <div className="flex-1">
        <LpView doc={page.draft} data={data} />
      </div>
    </div>
  );
}
