"use client";

import { useEffect, useRef, useState } from "react";
import { XIcon } from "@/lp/host/ui";
import { FOCUS_RING, Modal } from "./modal";

/** 見本のサンプルの文章が残っているときの案内(帯)と、公開の前の確認 */

export type SampleRow = { key: string; sectionLabel: string; excerpt: string };

const SAMPLE_BANNER_KEY = (pageId: number) => `lp-sample-banner:${pageId}`;

/**
 * 作成した直後(?welcome=template)の編集画面の上端の帯。残りの数・「次の場所へ」・閉じる。
 * 閉じたら、そのタブの間は出さない(sessionStorage)。0 になったら「すべて書き換えました」を 2 秒出して消える
 */
export function SampleBanner({ pageId, total, onNext, onShownChange }: { pageId: number; total: number; onNext: () => void; onShownChange?: (shown: boolean) => void }) {
  const [closed, setClosed] = useState(false);
  // これまでに残りが 1 か所以上あったか(0 になったときに「すべて書き換えました」を出すため。描いている途中の更新は React が許す形)
  const [seen, setSeen] = useState(total > 0);
  if (total > 0 && !seen) setSeen(true);
  useEffect(() => {
    // 閉じた記録を読む(サーバーの描画と食い違わないよう、描いたあとに読む)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.sessionStorage.getItem(SAMPLE_BANNER_KEY(pageId)) === "1") setClosed(true);
  }, [pageId]);
  // 0 になったら、2 秒後に帯を消す
  useEffect(() => {
    if (total > 0 || !seen) return;
    const t = window.setTimeout(() => setClosed(true), 2000);
    return () => window.clearTimeout(t);
  }, [total, seen]);
  const shown = !closed && seen;
  useEffect(() => {
    onShownChange?.(shown);
  }, [shown, onShownChange]);
  if (!shown) return null;
  return (
    <div
      role="region"
      aria-label="サンプルの文章の案内"
      data-testid="sample-banner"
      className="sticky top-0 z-30 -mx-3 flex min-h-12 items-center gap-2 border-b border-border bg-accent-soft px-3 py-1 text-[13px] lg:-mx-6 lg:px-6"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {total > 0 ? (
        <>
          <p className="min-w-0 flex-1 leading-snug">
            見本のサンプル文章が入っています。お店の内容に書き換えてください。 <span className="font-semibold whitespace-nowrap">残り <span className="tabular-nums" data-testid="sample-left">{total}</span> か所</span>
          </p>
          <button type="button" onClick={onNext} className={`btn-secondary h-11! px-4! text-[13px]! ${FOCUS_RING}`}>
            次の場所へ
          </button>
        </>
      ) : (
        <p className="min-w-0 flex-1 leading-snug" role="status">
          サンプルの文章はすべて書き換えました
        </p>
      )}
      <button
        type="button"
        aria-label="案内を閉じる"
        onClick={() => {
          window.sessionStorage.setItem(SAMPLE_BANNER_KEY(pageId), "1");
          setClosed(true);
        }}
        className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-soft hover:bg-hover-strong ${FOCUS_RING}`}
      >
        <XIcon className="size-4" />
      </button>
    </div>
  );
}

/** 「次の場所へ」: 画面の上から順に、サンプルのままの文章へ移って、その入力欄にフォーカスを入れる(最後まで行ったら先頭へ) */
export function useGoToNextSample() {
  const last = useRef<HTMLElement | null>(null);
  return () => {
    const marks = Array.from(document.querySelectorAll<HTMLElement>("[data-lp-canvas] .lp-sample-mark"));
    if (!marks.length) return;
    const from = last.current?.isConnected ? last.current : document.activeElement;
    const next = (from && marks.find((m) => m !== from && from.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING)) || marks[0];
    last.current = next;
    next.scrollIntoView({ behavior: "smooth", block: "center" });
    next.focus({ preventScroll: true });
  };
}

/**
 * 公開の前の確認(止めない。確認して直すか、そのまま公開するか)。
 * 見出しは「サンプルの文章が N か所のままです」。一覧は最大 5 件。Esc = 確認して直す
 */
export function SamplePublishDialog({ total, rows, onFix, onPublish, onPick }: { total: number; rows: SampleRow[]; onFix: () => void; onPublish: () => void; onPick?: (key: string) => void }) {
  const shown = rows.slice(0, 5);
  return (
    <Modal label={`サンプルの文章が ${total} か所のままです`} onClose={onFix} className="max-md:mb-0 max-md:w-full max-md:rounded-t-2xl md:w-[480px] md:rounded-2xl">
      <div className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto p-5">
        <h2 className="text-[18px] leading-snug font-semibold">サンプルの文章が {total} か所のままです</h2>
        <p className="text-[13px] leading-relaxed text-soft">このまま公開すると、お客様に見えます。料金・数字・電話番号などは、お店の内容になっているか確かめてください。</p>
        <ul className="list text-[13px]" data-testid="sample-rows">
          {shown.map((r) => (
            <li key={r.key}>
              {onPick ? (
                <button type="button" onClick={() => onPick(r.key)} className={`flex min-h-11 w-full items-baseline gap-2 px-3 py-2 text-left hover:bg-hover ${FOCUS_RING}`}>
                  <span className="shrink-0 font-medium">{r.sectionLabel}:</span>
                  <span className="min-w-0 truncate text-soft">『{r.excerpt}』</span>
                </button>
              ) : (
                <p className="flex min-h-11 items-baseline gap-2 px-3 py-2">
                  <span className="shrink-0 font-medium">{r.sectionLabel}:</span>
                  <span className="min-w-0 truncate text-soft">『{r.excerpt}』</span>
                </p>
              )}
            </li>
          ))}
        </ul>
        {total > shown.length && <p className="text-[12px] text-soft">ほか {total - shown.length} 件</p>}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button type="button" onClick={onPublish} className={`btn-secondary h-11! px-4! text-[13px]! ${FOCUS_RING}`}>
            このまま公開する
          </button>
          <button type="button" data-autofocus onClick={onFix} className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`}>
            確認して直す
          </button>
        </div>
      </div>
    </Modal>
  );
}
