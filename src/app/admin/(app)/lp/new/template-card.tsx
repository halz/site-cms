"use client";

import { CheckIcon } from "@/lp/host/ui";
import type { LpData } from "@/lp/core/doc";
import { styledColors } from "@/lp/core/style";
import { LP_TEMPLATE_INDUSTRIES, type LpTemplate } from "@/lp/templates";
import { FOCUS_RING } from "@/lp/editor/modal";
import { TemplateThumb } from "./template-thumb";

export const industryLabel = (t: LpTemplate) => LP_TEMPLATE_INDUSTRIES.find((i) => i.id === t.industry)?.label ?? "";

/** 配色の丸(地・面・強調の 3 つ) */
export function PaletteDots({ template, size = 16 }: { template: LpTemplate; size?: number }) {
  // 補正のあとの色(お店の色は、読める強調の色に直したもの。ページに出る色と同じ)
  const p = styledColors(template.design.style, template.design.color);
  return (
    <span className="inline-flex items-center" aria-hidden>
      {[p.bg, p.surface, p.accent].map((c, i) => (
        <span key={i} className="rounded-full border border-black/15" style={{ width: size, height: size, background: c, marginLeft: i ? -4 : 0 }} />
      ))}
    </span>
  );
}

/**
 * 見本のカード 1 枚。外枠は <label>(見えないラジオ)。「大きく見る」は <label> の外側のボタン(入れ子の操作部品にしない)。
 * 高さはそろえる(説明が 1 行でも 2 行でも同じ)
 */
export function TemplateCard({ template: t, data, selected, onSelect, onPreview }: { template: LpTemplate; data: LpData; selected: boolean; onSelect: () => void; onPreview: (trigger: HTMLElement) => void }) {
  return (
    // li の content-visibility: auto は、li の外へはみ出すものを切る(paint の包含)。フォーカスの枠(カードの外に 3px)が切れないよう、
    // li に 4px の余白を付け(p-1)、同じだけ外へ出して(-m-1)並びの大きさは変えない。「大きく見る」の位置は、その 4px 分を足している
    <li className="relative -m-1 flex p-1 [contain-intrinsic-size:auto_348px] [content-visibility:auto]">
      <label className="group flex min-w-0 flex-1 cursor-pointer">
        <input type="radio" name="template" value={t.id} checked={selected} onChange={onSelect} className="peer sr-only" />
        <span
          className={`relative flex min-w-0 flex-1 flex-col gap-2 rounded-xl border bg-card p-3 transition-shadow duration-[120ms] ease-out group-hover:border-line-strong group-hover:shadow-card ${
            // 選択中の枠(太い青の線)とフォーカスの枠が重なっても見分けがつくよう、選択中のフォーカスは、白い隙間をあけた外側の枠にする
            selected
              ? "border-primary shadow-[0_0_0_1px_var(--primary),0_0_0_2px_#fff] peer-focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_#4124fb]"
              : "border-border peer-focus-visible:shadow-[0_0_0_2px_#4124fb,0_0_0_3px_#fff]"
          }`}
        >
          <TemplateThumb template={t} data={data} />
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 truncate text-[15px] leading-tight font-semibold">{t.label}</span>
            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] leading-none text-soft">{industryLabel(t)}</span>
          </span>
          <span className="line-clamp-2 min-h-[2.7em] text-[13px] leading-snug text-soft">{t.summary}</span>
          <span className="flex flex-wrap gap-1">
            {t.tags.map((tag) => (
              <span key={tag} className="rounded-full border border-border px-2 py-0.5 text-[11px] leading-none text-soft">
                {tag}
              </span>
            ))}
          </span>
          {/* 下の段: 配色の丸。右には「大きく見る」の押す面(44 × 44)の場所を空ける */}
          <span className="mt-auto flex min-h-11 items-center pr-24">
            <PaletteDots template={t} />
          </span>
          {selected && (
            <span className="absolute top-5 right-5 flex size-6 items-center justify-center rounded-full bg-white text-primary shadow-raised" aria-hidden>
              <CheckIcon className="size-3.5" />
            </span>
          )}
        </span>
      </label>
      <button
        type="button"
        onClick={(e) => onPreview(e.currentTarget)}
        aria-label={`${t.label}(${industryLabel(t)})を大きく見る`}
        className={`absolute right-4 bottom-4 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-[13px] font-medium text-accent hover:bg-accent-soft ${FOCUS_RING}`}
      >
        大きく見る
      </button>
    </li>
  );
}
