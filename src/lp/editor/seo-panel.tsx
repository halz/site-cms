"use client";

import { useEffect, useRef, useState } from "react";
import type { LpDoc } from "@/lp/core/doc";
import { DESC_GOOD, seoOpenItems, type SeoFix, type SeoItem, seoSummary, TITLE_GOOD } from "@/lp/core/seo-check";
import { charLength, clipChars } from "@/lp/core/seo-settings";
import { AiDraftButton } from "./ai-draft";
import type { EditorOps } from "./sidebar";
import { SEO_BTN, SeoFixText, SeoItemRow, SeoSummaryRow } from "./seo-view";

/** 画面を動かさず、欄を 3 秒だけ囲む */
export function flashField(el: HTMLElement, holdRef: { current: number }) {
  el.classList.add("seo-hl");
  window.clearTimeout(holdRef.current);
  holdRef.current = window.setTimeout(() => el.classList.remove("seo-hl"), 3000);
}

/** タイトルの候補(「ページの名前 | 店名」)。いまの値と同じ・長すぎるときは出さない */
export function titleSuggestion(pageTitle: string, shopName: string, current: string): string | null {
  const parts = [pageTitle.trim(), shopName.trim()].filter(Boolean);
  const s = parts.join(" | ");
  if (!s || charLength(s) > TITLE_GOOD.hardMax || s === current.trim()) return null;
  return s;
}

/**
 * 編集画面の「検索での見つかりやすさ」のパネル(380px の幅)。items は、詳細のカード・一覧の札と同じ計算(編集の 300ms 後に数え直す)。
 * タイトル・説明は、要改善のときだけ、ここで直接直せる。ほかは「直す」で、直す場所へ移る(onFix)
 */
export function SeoPanel({ doc, items, pageTitle, shopName, ops, onFix }: { doc: LpDoc; items: SeoItem[]; pageTitle: string; shopName: string; ops: EditorOps; onFix: (fix: SeoFix, itemId?: SeoItem["id"]) => void }) {
  const open = seoOpenItems(items);
  const sum = seoSummary(items);
  const hold = useRef(0);
  useEffect(() => () => window.clearTimeout(hold.current), []);
  // 打っているうちに「良い」になっても、その欄は消さない(打っている途中で欄が消えて、フォーカスが外れないように)。パネルを閉じるまで残す
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const setMeta = (k: "title" | "description", v: string) => {
    setKept((s) => (s.has(k) ? s : new Set(s).add(k)));
    ops.apply((d) => ({ ...d, meta: { ...d.meta, [k]: v } }), `meta:${k}`);
  };
  const shown = [...open, ...items.filter((x) => x.ok && kept.has(x.id))];

  const body = (it: SeoItem) => {
    const fix: SeoFix | null = it.fix ?? (it.id === "title" || it.id === "description" ? { kind: "input", field: it.id } : null);
    if (!fix) return null;
    if (fix.kind === "input") {
      const isTitle = fix.field === "title";
      const value = isTitle ? doc.meta.title : doc.meta.description;
      const n = charLength(value);
      const good = isTitle ? TITLE_GOOD : DESC_GOOD;
      const hardMax = good.hardMax;
      const sug = isTitle ? titleSuggestion(pageTitle, shopName, value) : null;
      const id = `lp-seo-${fix.field}`;
      return (
        <div className="space-y-2" data-seo-inplace={fix.field}>
          <label htmlFor={id} className="label">
            {isTitle ? "検索結果に出すタイトル" : "検索結果に出す説明"}
          </label>
          {isTitle ? (
            <input id={id} className="field" value={value} onChange={(e) => setMeta("title", clipChars(e.target.value, hardMax))} placeholder="空なら「ページの名前 | 店名」" />
          ) : (
            <textarea id={id} className="field" rows={3} value={value} onChange={(e) => setMeta("description", clipChars(e.target.value, hardMax))} placeholder="空なら、ページの先頭の文章を使います" />
          )}
          <p className="text-[12px] text-soft" aria-live="off" data-seo-count>
            {n} / {hardMax} 文字・目安は {good.min}〜{good.max} 文字
          </p>
          <AiDraftButton target={{ kind: fix.field }} value={value} fieldId={id} what={isTitle ? "ページのタイトル" : "ページの説明"} before={() => setKept((s) => (s.has(fix.field) ? s : new Set(s).add(fix.field)))} />
          {sug && (
            <button type="button" className="btn-secondary h-auto! min-h-11 w-full px-4! py-2! text-left text-[13px]! whitespace-normal" onClick={() => setMeta("title", sug)} data-seo-suggest>
              この名前にする: {sug}
            </button>
          )}
        </div>
      );
    }
    if (fix.kind === "info")
      return (
        <details className="text-[13px]">
          <summary className={`${SEO_BTN} inline-flex cursor-pointer items-center justify-center rounded-lg`}>
            <SeoFixText item={it} />
          </summary>
          <p className="mt-2 leading-relaxed text-soft">提供側の作業です。環境の設定 LP_HOST にお店専用のドメインを入れると、そのドメインのトップに「ホーム」のページが出ます。</p>
        </details>
      );
    return (
      <button type="button" className={SEO_BTN} data-seo-fix={it.id} onClick={() => onFix(fix, it.id)}>
        <SeoFixText item={it} />
      </button>
    );
  };

  return (
    <div className="space-y-4 p-4" data-seo-panel>
      <SeoSummaryRow open={sum.open} good={sum.good} total={items.length} />
      <p className="text-[12px] leading-relaxed text-soft">点数は付けません。直したほうがよい点だけを、先に出します。</p>
      {shown.length > 0 && (
        <ul className="list" data-seo-open>
          {shown.map((it) => (
            <SeoItemRow key={it.id} item={it} button={body(it)} compact />
          ))}
        </ul>
      )}
      <p className="text-[12px] text-soft" data-seo-good-count tabIndex={-1}>
        問題のない項目: {sum.good} 件
      </p>
    </div>
  );
}
