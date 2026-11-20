import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { LpView } from "@/components/lp/lp-view";
import { getPublicLp } from "@/lib/data/lp";
import { LP_PALETTES, lpMeta } from "@/lib/domain/lp";
import { syncInstagram } from "@/lib/social/instagram";

// 公開 LP。独自ドメインでは proxy が / と /<URL 名> をここへ振り向ける。管理画面のドメインでは /site/… で開ける。
//   /site          → 「ホーム」に指定した LP
//   /site/<URL 名> → その LP

type Props = PageProps<"/site/[[...slug]]">;

async function load(params: Props["params"]) {
  const { slug } = await params;
  if (slug && slug.length > 1) return { kind: "missing" as const };
  return getPublicLp(slug?.[0] ?? null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lp = await load(params);
  if (lp.kind !== "ok") return { title: "ページが見つかりません", robots: { index: false, follow: false } };
  const meta = lpMeta(lp.doc, lp.title, lp.data.shop.name);
  return {
    // 管理画面のタイトルの書式(「… | Rota Hair 管理」)と「検索に載せない」設定を、公開 LP では上書きする
    title: { absolute: meta.title },
    description: meta.description || undefined,
    robots: { index: true, follow: true },
    openGraph: { title: meta.title, description: meta.description || undefined, type: "website" },
  };
}

export default async function LpPublicPage({ params }: Props) {
  const lp = await load(params);
  if (lp.kind === "off") {
    // LP 機能がオフの間は 404。「設定 → 権限」で転送先を有効にしていれば、そこへ転送する
    if (lp.redirectTo) redirect(lp.redirectTo);
    notFound();
  }
  if (lp.kind !== "ok") notFound();
  // Instagram のセクションがあれば、1 時間以上たった投稿を表示のあとで取り込み直す(お客様の表示は待たせない)
  if (lp.data.instagram && lp.doc.sections.some((s) => s.type === "instagram" && !s.hidden)) after(() => syncInstagram({ staleMinutes: 60 }));
  return (
    <>
      {/* 管理画面の配色(端末がダークモードだと暗い地色)が LP の外側に出ないよう、ページの地色を LP の配色に合わせる */}
      <style>{`html{color-scheme:light}body{background:${LP_PALETTES[lp.doc.theme.palette].bg}}`}</style>
      <LpView doc={lp.doc} data={lp.data} className="min-h-dvh" motion />
    </>
  );
}
