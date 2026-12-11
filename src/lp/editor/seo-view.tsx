// 「検索での見つかりやすさ」の見た目の部品(詳細のカードと、編集画面のパネルで共通)。状態は持たない(どちらの画面からも使える)
import type { ReactNode } from "react";
import { Tag } from "@/lp/host/ui";
import type { SeoItem } from "@/lp/core/seo-check";

/** 状態: 記号 + 文字(色だけで伝えない)。要改善は黄土色の ! 、良いは緑の ✓ */
export function SeoStatus({ ok }: { ok: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[12px] font-bold ${ok ? "text-[var(--tag-green-text)]" : "text-[var(--tag-amber-text)]"}`} data-seo-status={ok ? "ok" : "ng"}>
      <span aria-hidden className="text-[18px] leading-none">
        {ok ? "✓" : "!"}
      </span>
      {ok ? "良い" : "要改善"}
    </span>
  );
}

export function SeoPriorityTag({ priority }: { priority: SeoItem["priority"] }) {
  return <Tag tone={priority === "high" ? "amber" : "neutral"}>{priority === "high" ? "優先" : "おすすめ"}</Tag>;
}

/** まとめの 1 行(あと N 件で整います / すべて整っています)と、良い・要改善の数 */
export function SeoSummaryRow({ open, good, total }: { open: number; good: number; total: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-seo-summary data-open={open}>
      <p className={`flex items-center gap-2 text-[15px] font-bold ${open === 0 ? "text-[var(--tag-green-text)]" : "text-[var(--tag-amber-text)]"}`}>
        <span aria-hidden className="text-[20px] leading-none">
          {open === 0 ? "✓" : "!"}
        </span>
        {open === 0 ? "すべて整っています" : `あと ${open} 件で整います`}
      </p>
      <Tag tone="neutral">
        良い {good} / 要改善 {total - good}
      </Tag>
    </div>
  );
}

/**
 * 1 項目の行。button = 「直す」(押せるもの・リンク)。compact = 編集画面のパネル(幅が狭い。ボタンは本文の下)
 * 広い入れ物(640px 以上)のカードでは、状態 / 本文 / ボタンの 3 列
 */
export function SeoItemRow({ item, button, compact = false }: { item: SeoItem; button?: ReactNode; compact?: boolean }) {
  return (
    <li className={compact ? "" : "@container"} data-seo-item={item.id} data-ok={item.ok ? "1" : "0"} data-priority={item.priority}>
      <div className={compact ? "grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 px-3 py-3" : "grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 px-4 py-3.5 @[640px]:grid-cols-[6.5rem_1fr_auto] @[640px]:items-start"}>
        <div className="pt-0.5">
          <SeoStatus ok={item.ok} />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 text-[14px] font-bold">
            {item.label}
            {!item.ok && <SeoPriorityTag priority={item.priority} />}
          </p>
          <p className="text-[13px] leading-[1.7] text-soft">{item.reason}</p>
        </div>
        {button && <div className={compact ? "col-span-2" : "col-span-2 @[640px]:col-span-1"}>{button}</div>}
      </div>
    </li>
  );
}

/** 「直す」ボタンの文字(下書きのサンプルに合わせた言い方がある項目だけ変える) */
const FIX_LABEL: Partial<Record<SeoItem["id"], string>> = { title: "タイトルを直す", description: "説明を直す", alt: "写真を見る", gbp: "確かめる", register: "登録する", domain: "やり方を見る" };
export const seoFixLabel = (item: SeoItem): string => FIX_LABEL[item.id] ?? "直す";

/** 押せる大きさ(PC でも 44px 以上) */
export const SEO_BTN = "btn-secondary h-11! px-5! text-[14px]! max-md:w-full";

/** 「直す」ボタンの中身(読み上げには、どの項目かも伝える) */
export function SeoFixText({ item }: { item: SeoItem }) {
  return (
    <>
      {seoFixLabel(item)}
      <span className="sr-only">（{item.label}）</span>
    </>
  );
}

/** 検索結果でのイメージ(いまの下書きの値。実際の表示は検索サービスが決める) */
export function SearchPreview({ title, description, url }: { title: string; description: string; url: string }) {
  return (
    <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-3" data-seo-preview>
      <p className="text-[12px] font-medium text-soft">検索結果でのイメージ（実際の表示は検索サービスが決めます）</p>
      <p className="truncate text-[12px] text-soft">{url}</p>
      <p className="text-[16px] leading-snug font-medium text-[var(--tag-blue-text)] [overflow-wrap:anywhere]" data-seo-preview-title>
        {title || "（タイトルなし）"}
      </p>
      <p className="line-clamp-2 text-[13px] leading-relaxed text-soft [overflow-wrap:anywhere]" data-seo-preview-description>
        {description || "（説明なし）"}
      </p>
    </div>
  );
}
