"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { seoOpenItems, type SeoFix, type SeoItem, seoSummary } from "@/lp/core/seo-check";
import type { SeoFrom } from "@/lp/core/seo-from";
import { SeoGbpDialog } from "./seo-gbp-dialog";
import { seoFixHref, seoSettingsHref } from "./seo-links";
import { SearchPreview, SEO_BTN, SeoFixText, SeoItemRow, SeoSummaryRow, useFocusWhenFixed } from "./seo-view";

/** 直す欄を 3 秒だけ囲む(詳細の「基本の設定」の欄) */
function highlight(id: string, holdRef: { current: number }) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  el.focus({ preventScroll: true });
  el.classList.add("seo-hl");
  window.clearTimeout(holdRef.current);
  holdRef.current = window.setTimeout(() => el.classList.remove("seo-hl"), 3000);
}

const INPUT_ID = { title: "metaTitle", description: "metaDescription" } as const;

/**
 * ページの詳細の「検索での見つかりやすさ」のカード。計算の結果(items)は、編集画面のパネル・一覧の札と同じもの
 * canEdit = ページを編集できる(タイトル・説明・編集画面へ行く「直す」を押せる) / canPublish = 公開できる(Google ビジネスプロフィールの確認を記録できる)
 */
export function SeoCard({
  pageId,
  items,
  preview,
  shop,
  canEdit,
  canPublish,
}: {
  pageId: number;
  items: SeoItem[];
  preview: { title: string; description: string; url: string };
  shop: { name: string; address: string; phone: string };
  canEdit: boolean;
  canPublish: boolean;
}) {
  const router = useRouter();
  const from: SeoFrom = { kind: "lpd", id: pageId };
  const open = seoOpenItems(items);
  const good = items.filter((x) => x.ok);
  const sum = seoSummary(items);
  const [gbp, setGbp] = useState(false);
  const afterGbpSaved = useFocusWhenFixed("[data-seo-card]", "gbp", items.find((x) => x.id === "gbp")?.ok);
  const hold = useRef(0);
  useEffect(() => () => window.clearTimeout(hold.current), []);

  const needsEdit = (fix: SeoFix) => fix.kind === "input" || fix.kind === "section" || fix.kind === "add";
  const button = (item: SeoItem) => {
    const fix = item.fix;
    if (item.ok) return null;
    if (!fix) return null;
    if (fix.kind === "info")
      return (
        <details className="text-[13px]">
          <summary className={`${SEO_BTN} inline-flex cursor-pointer items-center justify-center rounded-lg`}>
            <SeoFixText item={item} />
          </summary>
          <p className="mt-2 leading-relaxed text-soft">提供側の作業です。環境の設定 LP_HOST にお店専用のドメインを入れると、そのドメインのトップに「ホーム」のページが出ます。</p>
        </details>
      );
    if (needsEdit(fix) && !canEdit)
      return (
        <button type="button" className={SEO_BTN} disabled data-seo-fix={item.id}>
          <SeoFixText item={item} />
        </button>
      );
    const href = seoFixHref(fix, pageId, from);
    if (href)
      return (
        <Link href={href} className={SEO_BTN} data-seo-fix={item.id}>
          <SeoFixText item={item} />
        </Link>
      );
    return (
      <button
        type="button"
        className={SEO_BTN}
        data-seo-fix={item.id}
        onClick={() => {
          if (fix.kind === "input") highlight(INPUT_ID[fix.field], hold);
          else if (fix.kind === "gbp") setGbp(true);
        }}
      >
        <SeoFixText item={item} />
      </button>
    );
  };

  return (
    <section id="seo" className="card scroll-mt-4 space-y-4" data-seo-card aria-labelledby="seo-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="seo-title" className="section-title mb-0">
          検索での見つかりやすさ
        </h2>
        <Link href={seoSettingsHref("search", null, from)} className="btn-secondary h-11! px-5! text-[14px]!">
          サイト全体の設定
        </Link>
      </div>
      <SeoSummaryRow open={sum.open} good={sum.good} total={items.length} />
      <p className="text-[13px] text-soft">点数は付けません。直したほうがよい点だけを、先に出します。</p>
      {open.length > 0 && (
        <ul className="list" data-seo-open>
          {open.map((it) => (
            <SeoItemRow key={it.id} item={it} button={button(it)} />
          ))}
        </ul>
      )}
      {!canEdit && open.some((x) => x.fix && needsEdit(x.fix)) && <p className="text-[12px] text-soft">ページの内容を直すには、編集の権限が必要です。</p>}
      {good.length > 0 && (
        <details className="rounded-lg border border-border" data-seo-good>
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-[13px] font-medium">問題のない項目（{good.length}）を見る</summary>
          <ul className="list border-t border-border">
            {good.map((it) => (
              <SeoItemRow key={it.id} item={it} />
            ))}
          </ul>
        </details>
      )}
      <SearchPreview {...preview} />
      {gbp && (
        <SeoGbpDialog
          shop={shop}
          canSave={canPublish}
          shopHref={seoSettingsHref("shop", "shopName", from)}
          onClose={() => setGbp(false)}
          onSaved={() => {
            afterGbpSaved();
            setGbp(false);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
