import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LpView } from "@/lp/ui/lp-view";
import { getPublicLp } from "@/lp/server/store";
import { neededSources } from "@/lp/core/doc";
import { serializeJsonLd } from "@/lp/core/seo-jsonld";
import { getPageSeo } from "@/lp/server/seo";
import { themeBackground } from "@/lp/core/style";
import { lpHost } from "@/lp/host/server";
import { isAdminDomain } from "@/lp/server/origin";
import { buildSiteView } from "@/lp/core/site";

// 公開 LP。proxy が / と /<URL 名> をここへ振り向ける(独自ドメインでも、管理画面のドメインでも。src/lib/site-routes.ts)。
//   /          → 「ホーム」に指定した LP(管理画面のドメインで、ホームの LP が公開されていなければ管理画面 /admin へ)
//   /<URL 名>  → その LP

type Props = PageProps<"/site/[[...slug]]">;

async function load(params: Props["params"]) {
  const { slug } = await params;
  if (slug && slug.length > 1) return { kind: "missing" as const };
  return getPublicLp(slug?.[0] ?? null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = !slug || slug.length <= 1 ? await getPageSeo(slug?.[0] ?? null) : null;
  // アイコン(icon・apple-touch-icon)は、ルートの layout.tsx が、公開用の /site-assets/icon/<版> として出す(404 の画面も同じ)
  // 管理画面の名前(ルートの「… サイト管理」)がお客様のタブに出ないよう、title は absolute にする
  if (!found) return { title: { absolute: "ページが見つかりません" }, robots: { index: false, follow: false } };
  const h = found.seo.head;
  return {
    // 管理画面のタイトルの書式(「… | ◯◯ 管理」)と「検索に載せない」設定を、公開 LP では上書きする
    title: { absolute: h.title },
    description: h.description,
    alternates: { canonical: h.canonical },
    robots: h.robots,
    openGraph: {
      title: h.og.title,
      description: h.og.description,
      type: h.og.type,
      url: h.og.url,
      siteName: h.og.siteName,
      locale: h.og.locale,
      images: h.og.image ? [{ url: h.og.image.url, width: h.og.image.width, height: h.og.image.height, alt: h.og.image.alt }] : undefined,
    },
    twitter: { card: h.twitterCard, title: h.og.title, description: h.og.description, images: h.og.image ? [h.og.image.url] : undefined },
    verification: { google: h.googleVerification, other: h.bingVerification ? { "msvalidate.01": h.bingVerification } : undefined },
  };
}

export default async function LpPublicPage({ params }: Props) {
  const lp = await load(params);
  // 管理画面のドメインのトップで、出せる LP が無い(ホームが未公開・LP 機能がオフ)ときは、管理画面へ
  if (lp.kind !== "ok" && !(await params).slug && (await isAdminDomain())) redirect("/admin");
  if (lp.kind === "off") {
    // LP 機能がオフの間は 404。「設定 → 権限」で転送先を有効にしていれば、そこへ転送する
    if (lp.redirectTo) redirect(lp.redirectTo);
    notFound();
  }
  if (lp.kind !== "ok") notFound();
  // そのページが使っているお店のデータを知らせる(Instagram のセクションがあれば、古くなった投稿を表示のあとで取り込み直す。お客様の表示は待たせない)
  // 知らせるのは、表示しているセクションが使っていて、中身のあるデータ(未設定の連携は知らせない)
  lpHost.data.afterPublicView(neededSources(lp.doc).filter((n) => lp.data[n] != null));
  // サイト共通のナビ・フッター(公開しているページが 2 つ以上のときだけ、ページどうしのリンクになる。1 つだけなら、これまでと同じ)
  const site = buildSiteView(lp.site, lp.pages, lp.id, { saved: lp.siteSaved, homeHeader: lp.homeHeader });
  // 検索サービスに伝える、お店の情報(JSON-LD。<script type="application/ld+json">。画面には出ない)
  const jsonLd = (await getPageSeo((await params).slug?.[0] ?? null))?.seo.jsonLd ?? [];
  return (
    <>
      {jsonLd.map((x, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(x) }} />
      ))}
      {/* 管理画面の配色(端末がダークモードだと暗い地色)が LP の外側に出ないよう、ページの地色を LP の配色に合わせる */}
      <style>{`html{color-scheme:light}body{background:${themeBackground(lp.doc.theme)}}`}</style>
      <LpView doc={lp.doc} data={lp.data} className="min-h-dvh" motion site={site} />
    </>
  );
}
