"use client";

import { type RefObject, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, XIcon } from "@/lp/host/ui";
import type { LpData } from "@/lp/core/doc";
import { LpView } from "@/lp/ui/lp-view";
import { buildTemplateDoc, previewData, type LpTemplate } from "@/lp/templates";
import { FOCUS_RING, Modal } from "@/lp/editor/modal";
import { industryLabel, PaletteDots } from "./template-card";

const idCounter = () => {
  let n = 0;
  return () => `v${++n}`;
};

const bandBtn = `inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-3 text-[13px] font-medium ${FOCUS_RING}`;

/**
 * B. 「大きく見る」。見本の全セクションを、実物の部品で描く(ヘッダー・フッターも。押せない)。
 * PC は「PC」「スマホ」の切り替え、スマホは画面の幅のまま。前へ / 次へは、絞り込みの中で巡る
 */
export function PreviewDialog({
  templates,
  index,
  data: real,
  onIndex,
  onClose,
  onCreate,
  returnFocusRef,
  createLabel = "これで作る",
}: {
  templates: readonly LpTemplate[];
  index: number;
  data: LpData;
  onIndex: (i: number) => void;
  onClose: () => void;
  onCreate: (t: LpTemplate) => void;
  returnFocusRef: RefObject<HTMLElement | null>;
  /** 右下のボタンの文字(かんたん開設では「この見本にする」。ページを作る画面は既定のまま) */
  createLabel?: string;
}) {
  const t = templates[index];
  const [device, setDevice] = useState<"pc" | "sp">("pc");
  const doc = useMemo(() => buildTemplateDoc(t, idCounter()), [t]);
  const { data, usingExample } = useMemo(() => previewData(real, t), [real, t]);
  const many = templates.length > 1;
  const go = (d: number) => onIndex((index + d + templates.length) % templates.length);
  // 見本を替えたら、本文を先頭へ戻す
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    scroller?.scrollTo({ top: 0 });
  }, [t.id, scroller]);

  return (
    <Modal label={`${t.label}を大きく見る`} onClose={onClose} backdropClose returnFocusRef={returnFocusRef} className="max-md:h-dvh max-md:w-dvw md:h-[calc(100dvh-64px)] md:w-[min(1040px,calc(100vw-64px))] md:rounded-2xl">
      <div className="flex h-full flex-col overflow-hidden bg-card md:rounded-2xl">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4">
          <button type="button" onClick={onClose} aria-label="閉じる" className={`${bandBtn} text-soft hover:bg-hover-strong md:order-last md:ml-auto`}>
            <XIcon className="size-4" />
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[15px] font-semibold">{t.label}</h2>
            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] leading-none text-soft">{industryLabel(t)}</span>
            <PaletteDots template={t} size={14} />
          </div>
          <div role="group" aria-label="表示の幅" className="mx-auto hidden items-center gap-1 rounded-full bg-muted p-1 md:flex">
            {(["pc", "sp"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={device === d}
                onClick={() => setDevice(d)}
                className={`min-h-9 rounded-full px-4 text-[13px] font-medium ${FOCUS_RING} ${device === d ? "bg-card shadow-raised" : "text-soft hover:text-foreground"}`}
              >
                {d === "pc" ? "PC" : "スマホ"}
              </button>
            ))}
          </div>
        </div>

        <div ref={setScroller} className="min-h-0 flex-1 overflow-y-auto bg-muted" tabIndex={0} aria-label="見本の全体">
          {usingExample && <p className="bg-accent-soft px-4 py-2 text-center text-[12px] text-soft">例のお店の情報で表示しています</p>}
          <div className={device === "sp" ? "mx-auto w-[390px] max-w-full bg-white shadow-card md:my-4" : "bg-white"}>
            {/* 押せない・フォーカスも入らない(スクロールは外側の領域が受ける) */}
            <div inert data-testid="preview-body">
              <LpView doc={doc} data={data} />
            </div>
          </div>
        </div>

        <div
          className="shrink-0 border-t border-border bg-card px-3 pt-2 pb-3 md:px-4"
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" && many) go(-1);
            if (e.key === "ArrowRight" && many) go(1);
          }}
        >
          <p className="mb-2 text-[12px] text-soft">サンプルの文章・数字です。作ったあとに、お店の内容へ書き換えます</p>
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => go(-1)} disabled={!many} className={`${bandBtn} border border-line-strong text-foreground hover:bg-hover-strong disabled:opacity-40`}>
                <ChevronLeft className="size-3.5" />
                前の見本
              </button>
              <button type="button" onClick={() => go(1)} disabled={!many} className={`${bandBtn} border border-line-strong text-foreground hover:bg-hover-strong disabled:opacity-40`}>
                次の見本
                <ChevronRight className="size-3.5" />
              </button>
              <span className="ml-1 text-[12px] text-soft tabular-nums" aria-live="polite">
                {index + 1} / {templates.length}
              </span>
            </div>
            <button type="button" onClick={() => onCreate(t)} className="btn-primary h-12! text-[14px]! md:ml-auto md:h-11! md:px-6!">
              {createLabel}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
