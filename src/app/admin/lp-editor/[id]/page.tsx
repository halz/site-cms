import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { lpHost } from "@/lp/host/server";
import { getLpPage, listLpNavPages } from "@/lp/server/store";
import { getHomeHeader, readLpSite } from "@/lp/server/site";
import { buildSiteView } from "@/lp/core/site";
import { availableSectionTypes } from "@/lp/core/doc";
import { lpPublicUrl } from "@/lp/core/routing";
import { requireLpView } from "@/lp/server/guards";
import { lpUrlOptions } from "@/lp/server/origin";
import { LpEditor } from "@/lp/editor/editor";
import { loadSeoBase, seoContextFor } from "@/lp/server/seo-check";
import { listLpPages } from "@/lp/server/store";
import { navLabelFor } from "@/lp/core/site";
import { deleteLp } from "../../(app)/lp/actions";

export const metadata: Metadata = { title: "LP を編集" };

/** LP の編集画面(画面いっぱいに使うので、管理画面のメニューは出さない)。編集の権限がない人は LP の詳細へ */
export default async function LpEditorPage({ params, searchParams }: PageProps<"/admin/lp-editor/[id]">) {
  await connection();
  const access = await requireLpView();
  const { id } = await params;
  const { welcome, fix, list } = await searchParams;
  const page = await getLpPage(Number(id));
  if (!page) notFound();
  if (!access.edit) redirect(`/admin/lp/${page.id}`);
  // 編集画面では地図を読み込まず目印を出す(縮小表示がいくつも並ぶため)
  const [data, urlOpts, ai, { site: lpSite, saved: siteSaved }, navPages, homeHeader] = await Promise.all([lpHost.data.load({ live: false }), lpUrlOptions(), lpHost.ai.status(), readLpSite(), listLpNavPages(), getHomeHeader()]);
  // 検索での見つかりやすさのチェックに要る入力(下書きの数え直しは、編集画面のブラウザでする)。提供側の項目(お店専用のドメイン)は Godmode の人にだけ
  const [allPages, god] = await Promise.all([listLpPages(), lpHost.auth.isProvider()]);
  const seo = seoContextFor(await loadSeoBase({ includeProvider: god, data }), allPages, page);
  return (
    <LpEditor
      page={{ id: page.id, title: page.title, updatedAt: page.updatedAt, draft: page.draft, published: page.published }}
      data={data}
      canPublish={access.publish}
      // LP の AI 編集: 設定 → AI 連携 でオンにしていて、接続先の設定が済んでいるときだけ
      ai={ai.ready ? { remaining: ai.remaining, provider: ai.providerLabel, model: ai.model } : null}
      publicUrl={lpPublicUrl(page, urlOpts)}
      // このアプリで使えるセクションの種類(メニュー・スタッフ・キャンペーンは、サロン時代の保存済みページのためだけに残していて、新しく置けない)
      allowedTypes={availableSectionTypes((await lpHost.features()).sources)}
      // 見本から作った直後: 見本の文を書き換える案内を出す
      welcome={welcome === "template"}
      seo={seo}
      initialFix={typeof fix === "string" ? fix : null}
      // 詳細の画面の「先に直す」: 「未入力・見本の文」の一覧を出して開く
      initialList={list === "1"}
      // サイト共通のナビ・フッター(編集画面では、下書きのページも並べる。ページは移動しない)
      site={buildSiteView(lpSite, navPages, page.id, { saved: siteSaved, preview: true, homeHeader })}
      // 太字・リンクの道具で、リンク先に選べるページ(公開中・下書きの両方。自分のページも)
      // ページの削除(公開の権限がある人にだけ渡す。Server Action 側でも権限を確かめる)。確認の文に、ナビから外れることを入れるための、ナビでの名前
      deletePage={access.publish ? deleteLp : undefined}
      navLabel={navLabelFor(lpSite, navPages, page.id)}
      linkPages={navPages.map((p) => ({ id: p.id, title: p.title, slug: p.slug, isHome: p.isHome, published: p.published }))}
    />
  );
}
