import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon, Tag, Toolbar } from "@/lp/host/ui";
import { listLpNavPages, listLpPages } from "@/lp/server/store";
import { LP_STATUS_LABELS, lpStatus } from "@/lp/core/doc";
import { lpPublicUrl } from "@/lp/core/routing";
import { LpSiteSettingsForm } from "@/lp/editor/site-settings-form";
import { lpHost } from "@/lp/host/server";
import { EmptyEntry } from "./empty-entry";
import { DeleteLpButton } from "./lp-forms";
import { seoSummaries } from "@/lp/server/seo-check";
import { requireLpView } from "@/lp/server/guards";
import { getLpSettings } from "@/lp/server/settings";
import { getLpSite } from "@/lp/server/site";
import { navLabelFor } from "@/lp/core/site";
import { lpUrlOptions } from "@/lp/server/origin";

export const metadata: Metadata = { title: "LP 作成" };

const dateTime = (iso: string) => new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function LpListPage({ searchParams }: PageProps<"/admin/lp">) {
  // 削除のあとの知らせ(?deleted=1 のときだけ。値は画面に出さない)
  const { deleted } = await searchParams;
  const access = await requireLpView();
  const [pages, urlOpts, settings, god] = await Promise.all([listLpPages(), lpUrlOptions(), getLpSettings(), lpHost.auth.isProvider()]);
  // 削除の前の確認に、ナビに出ているページかを伝える(公開の権限がある人にだけ「削除」を出すので、その人のときだけ読む)
  const [lpSite, navPages] = access.publish ? await Promise.all([getLpSite(), listLpNavPages()]) : [null, []];
  // 「検索: 要改善 N」の札(詳細のカード・編集画面のパネルと同じ計算。0 件なら出さない)
  const seo = await seoSummaries(god);
  // サイトの設定(業種・予約ボタンの行き先)。「設定 → 店舗情報」の画面に出す
  const features = lpHost.features();
  const siteSettingsHere = !features.alwaysOn;
  const custom = urlOpts.lpHosts[0];
  const aiStatus = pages.length === 0 ? await lpHost.ai.status() : null;
  const aiUsable = Boolean(aiStatus?.ready && aiStatus.remaining !== 0);
  const noHome = pages.length > 0 && !pages.some((p) => p.isHome && p.published);

  return (
    <div className="space-y-4">
      {deleted === "1" && (
        <p role="status" className="banner-success" data-lp-deleted>
          ページを削除しました。
        </p>
      )}
      <Toolbar
        action={
          <>
            {pages.length > 0 && (
              <Link href="/admin/lp/site" className="btn-secondary h-11! px-4!">
                ナビ・フッター
              </Link>
            )}
            {access.edit && pages.length > 0 && (
              <Link href="/admin/lp/setup" className="btn-secondary h-11! px-4!">
                かんたん開設
              </Link>
            )}
            {access.edit && (
              <Link href="/admin/lp/new" className="btn-primary h-11! px-4!">
                <PlusIcon className="size-3" />
                LP を作成
              </Link>
            )}
          </>
        }
      >
        <p className="text-[13px] text-soft">お店の紹介やキャンペーンのページ（LP）を作って公開します。料金・営業時間などは「設定」の内容が自動で反映されます。</p>
      </Toolbar>

      <div className="rounded-xl border border-border bg-card px-4 py-3 text-[13px] leading-relaxed text-soft">
        {custom ? (
          <p>
            公開先のドメイン: <span className="font-medium text-foreground">{custom}</span>
            （「ホーム」に指定した LP がトップに出ます。ほかの LP は <span className="tabular-nums">{custom}/URL 名</span>）
          </p>
        ) : (
          <p>
            公開先: <span className="font-medium text-foreground">{urlOpts.origin}</span>
            （「ホーム」に指定した LP がトップに出ます。ほかの LP は <span className="tabular-nums">{urlOpts.origin}/URL 名</span>。管理画面は {urlOpts.origin}/admin）
          </p>
        )}
        {noHome && (
          <p className="mt-1">
            「ホーム」の LP が公開されていないため、いまトップのページを開くと{custom ? "何も出ません" : "管理画面に移ります"}。LP を開いて「ホームに指定」し、公開してください。
          </p>
        )}
      </div>

      {pages.length === 0 ? (
        <EmptyEntry canEdit={access.edit} ai={aiUsable} />
      ) : (
        <ul className="list">
          {pages.map((p) => {
            const status = lpStatus(p);
            const url = lpPublicUrl(p, urlOpts);
            // 行の操作の数(プレビュー・公開・設定は必ず。編集・削除は権限がある人にだけ)
            const ops = 2 + (access.edit ? 1 : 0) + (access.publish && lpSite ? 1 : 0);
            return (
              <li key={p.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/lp/${p.id}`} className="truncate text-[14px] font-medium hover:underline">
                      {p.title}
                    </Link>
                    <Tag tone={status === "draft" ? "neutral" : status === "published" ? "green" : "amber"}>{LP_STATUS_LABELS[status]}</Tag>
                    {p.isHome && <Tag tone="blue">ホーム</Tag>}
                    {p.setup && <Tag tone="blue">かんたん開設の途中</Tag>}
                    {p.setup && access.edit && (
                      <>
                        <Link href={`/admin/lp/setup/${p.id}?step=2`} className="inline-flex min-h-11 items-center text-[13px] text-accent underline" data-setup-link={p.id}>
                          続きから
                        </Link>
                      </>
                    )}
                  </div>
                  <p className="truncate text-[12px] text-subtle">
                    {p.published ? (
                      <a href={url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {url}
                      </a>
                    ) : (
                      url
                    )}
                    ・更新 {dateTime(p.updatedAt)}
                  </p>
                  {(seo.get(p.id)?.open ?? 0) > 0 && (
                    <Link href={`/admin/lp/${p.id}#seo`} className="inline-flex min-h-11 items-center" data-seo-badge={seo.get(p.id)!.open}>
                      <Tag tone="amber">
                        <span aria-hidden>! </span>検索: 要改善 {seo.get(p.id)!.open}
                      </Tag>
                    </Link>
                  )}
                </div>
                {/* 幅 640 未満は、操作を 2 列に並べ、高さを全部 44px にそろえる(「削除」だけの行を作らない。数が奇数なら、先頭のプレビューを 1 行に使う)。PC の並びと大きさは変えない */}
                <div className="relative flex flex-wrap items-center gap-1.5 max-sm:grid max-sm:grid-cols-2">
                  <Link href={`/admin/lp-preview/${p.id}`} target="_blank" className={`btn-secondary max-sm:h-11 ${ops % 2 === 1 ? "max-sm:col-span-2" : ""}`.trim()}>
                    プレビュー
                  </Link>
                  <Link href={`/admin/lp/${p.id}`} className="btn-secondary max-sm:h-11">
                    公開・設定
                  </Link>
                  {access.edit && (
                    <Link href={`/admin/lp-editor/${p.id}`} className="btn-primary max-sm:h-11">
                      編集
                    </Link>
                  )}
                  {access.publish && lpSite && (
                    <DeleteLpButton id={p.id} title={p.title} published={p.published != null} inNav={p.published != null && navLabelFor(lpSite, navPages, p.id) !== null} label={`「${p.title}」を削除`} className="max-sm:h-11" />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {siteSettingsHere && <LpSiteSettingsForm value={settings} webBooking={features.webBooking} canEdit={access.publish} />}
    </div>
  );
}
