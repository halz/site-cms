import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton, PageHeader, SubmitButton, Tag } from "@/lp/host/ui";
import { fixRows, needsFix } from "@/lp/core/needs";
import { lpHost } from "@/lp/host/server";
import { getLpPage, listLpNavPages, listLpPages } from "@/lp/server/store";
import { seoCheck, seoSummary } from "@/lp/core/seo-check";
import { loadSeoBase, seoContextFor } from "@/lp/server/seo-check";
import { SeoCard } from "@/lp/editor/seo-card";
import { getLpSite } from "@/lp/server/site";
import { LP_NAV_MAX, navLabelFor, sharedNoticeText } from "@/lp/core/site";
import { LP_SECTIONS, LP_STATUS_LABELS, lpMeta, lpStatus, sectionsWithHiddenButton } from "@/lp/core/doc";
import { lpPublicUrl } from "@/lp/core/routing";
import { requireLpView } from "@/lp/server/guards";
import { publishLp, setLpHomePage } from "../actions";
import { DeleteLpButton, LpInfoForm, UnpublishLpButton } from "../lp-forms";
import { PublishForm } from "./publish-form";
import { lpUrlOptions } from "@/lp/server/origin";

export const metadata: Metadata = { title: "LP" };

const dateTime = (iso: string) => new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function LpDetailPage({ params, searchParams }: PageProps<"/admin/lp/[id]">) {
  const access = await requireLpView();
  const { id } = await params;
  const page = await getLpPage(Number(id));
  if (!page) notFound();
  const [urlOpts, data, lpSite, navPages, allPages, god] = await Promise.all([lpUrlOptions(), lpHost.data.load({ live: true }), getLpSite(), listLpNavPages(), listLpPages(), lpHost.auth.isProvider()]);
  // 「検索での見つかりやすさ」(編集画面のパネル・一覧の札と同じ計算)。提供側の項目(お店専用のドメイン)は Godmode の人にだけ
  const seoBase = await loadSeoBase({ includeProvider: god, data });
  const seoItems = seoCheck({ ...seoContextFor(seoBase, allPages, page), doc: page.draft });
  const meta = lpMeta(page.draft, page.title, data.shop.name);
  // ナビに出ているページか(出ているなら、非公開・削除の前に確かめる)。ホームは、公開しているページが 2 つ以上あるときだけナビに出る
  const navLabel = navLabelFor(lpSite, navPages, page.id);
  const { navAdded, navFull, navNoRoom, navShared, navLeft, navBy } = await searchParams;
  // 共通のヘッダー・ナビ・フッターに切り替わったお知らせ(数字は表示だけに使う)
  const sharedPages = /^\d{1,3}$/.test(String(navShared ?? "")) ? Number(navShared) : null;
  const sharedLeft = /^\d{1,3}$/.test(String(navLeft ?? "")) ? Number(navLeft) : 0;
  const noButton = sectionsWithHiddenButton(page.draft, data);
  const status = lpStatus(page);
  const url = lpPublicUrl(page, urlOpts);
  // 未入力・見本の文が残っていれば、公開の前に確認を出す(止めない。編集画面と同じ計算・同じダイアログ)
  const fix = needsFix(page.draft);
  const fixRowList = fixRows(fix.all);
  const publishCheck = { empty: fix.empty.length, sample: fix.sample.length, sampleHasFigure: fix.sampleHasFigure, seoHigh: seoSummary(seoItems).high };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title={page.title}
        back="/admin/lp"
        meta={<Tag tone={status === "draft" ? "neutral" : status === "published" ? "green" : "amber"}>{LP_STATUS_LABELS[status]}</Tag>}
        action={
          <>
            <Link href={`/admin/lp-preview/${page.id}`} target="_blank" className="btn-secondary">
              プレビュー
            </Link>
            {access.edit && (
              <Link href={`/admin/lp-editor/${page.id}`} className="btn-primary">
                ページを編集
              </Link>
            )}
          </>
        }
      />

      {sharedPages !== null && (
        <p role="status" className={sharedLeft > 0 ? "banner-warning" : "banner-success"} data-nav-shared>
          {sharedNoticeText(navBy === "home" ? "home" : "publish", { pages: sharedPages, left: sharedLeft })}
          変更は「<Link href="/admin/lp/site" className="underline">ナビ・フッター</Link>」で。
        </p>
      )}
      {navAdded === "1" && (
        <p role="status" className="banner-success">
          公開しました。ナビの最後に追加しました。名前・並びは「<Link href="/admin/lp/site" className="underline">ナビ・フッター</Link>」で変えられます。
        </p>
      )}
      {navNoRoom === "1" && (
        <p role="status" className="banner-warning">
          公開しました。ナビがいっぱい（{LP_NAV_MAX} ページ）のため、ナビには追加していません。「<Link href="/admin/lp/site" className="underline">ナビ・フッター</Link>」で入れ替えられます。
        </p>
      )}
      {navFull === "1" && (
        <p role="status" className="banner-warning">
          ホームを付け替えました。ナビがいっぱい（{LP_NAV_MAX} ページ）のため、元のホームはナビから外れています。「<Link href="/admin/lp/site" className="underline">ナビ・フッター</Link>」で入れ替えてください。
        </p>
      )}

      {noButton.length > 0 && (
        <p className="banner-warning">
          {noButton.map((s) => `「${LP_SECTIONS[s.type].label}」`).join("")}
          のボタンは、いまは表示されません。予約ボタンの行き先も、お店の電話番号も未設定のためです（設定 → 店舗情報）。
        </p>
      )}

      <section className="card space-y-4">
        <h2 className="section-title">公開</h2>
        <div className="space-y-1 text-[13px] leading-relaxed text-soft">
          {status === "draft" && <p>まだ公開していません。お客様には見えていません。</p>}
          {status === "published" && <p>公開中です（{page.publishedAt ? dateTime(page.publishedAt) : ""} に公開）。</p>}
          {status === "changed" && <p>公開中です。下書きに、まだ公開していない変更があります（「変更を公開」を押すとお客様側に反映されます）。</p>}
          <p className="flex flex-wrap items-center gap-2">
            <span>公開ページの URL:</span>
            {page.published ? (
              <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium break-all text-foreground underline">
                {url}
              </a>
            ) : (
              <span className="font-medium break-all text-foreground">{url}</span>
            )}
            <CopyButton text={url} label="URL をコピー" />
          </p>
          {page.isHome && <p>この LP は「ホーム」です。{urlOpts.lpHosts.length ? "独自ドメインのトップに出ます。" : "独自ドメインを設定すると、そのトップに出ます。"}</p>}
        </div>
        {access.publish ? (
          /* 削除に失敗した知らせは、幅 640 以上では「削除」の下に重ねて出す(枠の下の余白に収まるよう、出ている間だけ下に余白を足す。ボタンは動かさない)。640 未満では、削除の行の下に 1 行で出す(ボタンを右端のまま動かさない) */
          <div className="flex flex-wrap items-center gap-2 sm:has-[[role=alert]]:pb-3">
            {status !== "published" && (
              <PublishForm
                action={publishLp.bind(null, page.id)}
                label={status === "draft" ? "公開する" : "変更を公開"}
                check={publishCheck}
                rows={fixRowList}
                editHref={access.edit ? `/admin/lp-editor/${page.id}` : null}
              />
            )}
            {page.published && (
              <UnpublishLpButton id={page.id} navLabel={navLabel} />
            )}
            <form action={setLpHomePage.bind(null, page.id, !page.isHome)}>
              <SubmitButton className="btn-secondary" pendingText="処理中…">
                {page.isHome ? "ホームの指定を外す" : "ホームに指定"}
              </SubmitButton>
            </form>
            <span className="relative ml-auto max-sm:contents">
              <DeleteLpButton id={page.id} title={page.title} published={page.published != null} inNav={page.published != null && navLabel !== null} className="max-sm:ml-auto max-sm:h-11!" />
            </span>
          </div>
        ) : (
          <p className="text-[12px] text-subtle">公開・非公開・削除は、権限のある人だけができます（設定 → 権限）。</p>
        )}
      </section>

      <SeoCard
        pageId={page.id}
        items={seoItems}
        preview={{ title: meta.title, description: meta.description, url }}
        shop={{ name: data.shop.name, address: data.shop.address, phone: data.shop.phone }}
        canEdit={access.edit}
        canPublish={access.publish}
      />

      <LpInfoForm page={{ id: page.id, title: page.title, slug: page.slug, metaTitle: page.draft.meta.title, metaDescription: page.draft.meta.description }} canEdit={access.edit} />

      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="section-title mb-0">ページの構成（下書き）</h2>
          {access.edit && (
            <Link href={`/admin/lp-editor/${page.id}`} className="btn-secondary">
              編集画面を開く
            </Link>
          )}
        </div>
        <ol className="list">
          {page.draft.sections.map((s, i) => {
            const def = LP_SECTIONS[s.type];
            return (
              <li key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-[13px]">
                <span className="w-5 text-right text-subtle tabular-nums">{i + 1}</span>
                <span className="font-medium">{def.label}</span>
                <span className="text-soft">{def.variants.find((v) => v.id === s.variant)?.label}</span>
                {s.hidden && <Tag>非表示</Tag>}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
