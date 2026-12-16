"use client";

import { useEffect, useRef, useState } from "react";
import { FIX_KIND_LABELS, type FixRow } from "@/lp/core/needs";
import { XIcon } from "@/lp/host/ui";
import { FOCUS_RING, Modal } from "./modal";

/** 見本の文が残っているときの案内(帯)・「未入力・見本の文」の一覧・公開の前の確認 */

/** 一覧・確認の札。「未入力」だけ橙(amber)、ほかは青。文字がそのまま意味を持つ(色だけで見分けない) */
const FIX_TAG_TONE = {
  blue: "border-[var(--tag-blue-border)] bg-[var(--tag-blue-bg)] text-[var(--tag-blue-text)]",
  amber: "border-[var(--tag-amber-border)] bg-[var(--tag-amber-bg)] text-[var(--tag-amber-text)]",
} as const;
export function FixTag({ children, tone = "blue", className = "" }: { children: React.ReactNode; tone?: keyof typeof FIX_TAG_TONE; className?: string }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[12px] leading-none font-medium whitespace-nowrap ${FIX_TAG_TONE[tone]} ${className}`.trim()}>{children}</span>;
}

/** 見本の文は、書き換えると一覧・確認から消える(一覧と公開の前の確認の上に、1 行) */
export const SAMPLE_GONE_NOTE = "見本の文は、1 文字でも書き換えると消えます。";

/** 公開の前の確認の行(幅 640 未満・抜粋のある行だけ): 1 段目 = 項目名 + 札、2 段目 = 抜粋(行の幅いっぱい)。名前を、札と抜粋に挟まれた細い 1 列にしない */
const ROW_2TIER = "max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-2 max-sm:gap-y-0.5";
const SAMPLE_BANNER_KEY = (pageId: number) => `lp-sample-banner:${pageId}`;
/** sessionStorage を安全に読み書きする。他サイトの枠の中でブラウザーが保存を止めていると、触っただけで例外になるため(その場合は「閉じた記録」を残さないだけ) */
function safeSession(op: "get" | "set", key: string): string | null {
  try {
    if (op === "set") window.sessionStorage.setItem(key, "1");
    else return window.sessionStorage.getItem(key);
  } catch {}
  return null;
}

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
    if (safeSession("get", SAMPLE_BANNER_KEY(pageId)) === "1") setClosed(true);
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
      aria-label="見本の文の案内"
      data-testid="sample-banner"
      className="sticky top-0 z-30 -mx-3 flex min-h-12 items-center gap-2 border-b border-border bg-accent-soft px-3 py-1 text-[13px] lg:-mx-6 lg:px-6"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {total > 0 ? (
        <>
          <p className="min-w-0 flex-1 leading-snug">
            見本の文が入っています。お店の内容に書き換えてください。 <span className="font-semibold whitespace-nowrap">残り <span className="tabular-nums" data-testid="sample-left">{total}</span> か所</span>
          </p>
          <button type="button" onClick={onNext} className={`btn-secondary h-11! px-4! text-[13px]! ${FOCUS_RING}`}>
            次の場所へ
          </button>
        </>
      ) : (
        <p className="min-w-0 flex-1 leading-snug" role="status">
          見本の文はすべて書き換えました
        </p>
      )}
      <button
        type="button"
        aria-label="案内を閉じる"
        onClick={() => {
          safeSession("set", SAMPLE_BANNER_KEY(pageId));
          setClosed(true);
        }}
        className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-soft hover:bg-hover-strong ${FOCUS_RING}`}
      >
        <XIcon className="size-4" />
      </button>
    </div>
  );
}

/** 「次の場所へ」: 画面の上から順に、見本の文のままの文章へ移って、その入力欄にフォーカスを入れる(最後まで行ったら先頭へ) */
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

/** 「ページ全体」パネルの一番上の一覧。0 件なら出さない。1 行 = 「セクション名 › 項目名」+ 札。押すとその欄へ移る */
export function FixListPanel({ rows, onPick }: { rows: FixRow[]; onPick: (key: string) => void }) {
  if (!rows.length) return null;
  const hasSample = rows.some((r) => r.kind === "sample");
  const hasEmpty = rows.some((r) => r.kind === "empty");
  // 見本の文があるときは、下の「見本の文は、1 文字でも書き換えると消えます。」が「書くと消える」を言うので、1 行目は短くする(未入力もあるときだけ、未入力の欄の分を言う)。
  // 「消えます」は、下の注意の 1 回だけにする(1 行目は「一覧から外れます」)
  const lead = !hasSample ? "押すと、その欄へ移ります。書くと、この一覧から外れます。" : hasEmpty ? "押すと、その欄へ移ります。未入力の欄は、書くと一覧から外れます。" : "押すと、その欄へ移ります。";
  return (
    <section className="space-y-2" data-fix-list aria-labelledby="fix-list-title">
      <h3 id="fix-list-title" tabIndex={-1} data-fix-list-title className="section-title outline-none">
        未入力・見本の文({rows.length})
      </h3>
      <p className="text-[12px] leading-relaxed text-soft">{lead}</p>
      {hasSample && (
        <p className="text-[12px] leading-relaxed text-soft" data-sample-gone-note>
          {SAMPLE_GONE_NOTE}
        </p>
      )}
      <ul className="list text-[13px]" data-testid="fix-list">
        {rows.map((r) => (
          <li key={`${r.key}:${r.kind}`}>
            <button type="button" onClick={() => onPick(r.key)} className={`flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left hover:bg-hover ${FOCUS_RING}`} data-fix-kind={r.kind}>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {r.sectionLabel} › {r.name}
              </span>
              <FixTag tone={r.kind === "empty" ? "amber" : "blue"}>{FIX_KIND_LABELS[r.kind]}</FixTag>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 上の帯の札「未入力 N・見本の文 N」(0 の側は書かない。両方 0 なら出さない)。押すとセクションの選択を外して一覧を出す */
export function FixSummaryButton({ empty, sample, onClick }: { empty: number; sample: number; onClick: () => void }) {
  if (empty + sample === 0) return null;
  const text = [empty > 0 ? `未入力 ${empty}` : "", sample > 0 ? `見本の文 ${sample}` : ""].filter(Boolean).join("・");
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="fix-tag"
      aria-label={`${text}。一覧を開く`}
      className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-[var(--tag-blue-border)] bg-[var(--tag-blue-bg)] px-3 text-[12px] font-medium whitespace-nowrap text-[var(--tag-blue-text)] hover:brightness-95 max-sm:hidden max-lg:min-w-11 ${FOCUS_RING}`}
    >
      {/* 狭い画面(上の帯に余白が無い)では、数だけ。文は aria-label と、一覧の見出し「未入力・見本の文(N)」が伝える */}
      <span className="max-lg:hidden">{text}</span>
      <span className="lg:hidden" aria-hidden="true">
        {empty + sample}
      </span>
    </button>
  );
}

/** 公開の前の確認に渡す数(編集画面と詳細画面で同じ) */
export type PublishCheck = { empty: number; sample: number; sampleHasFigure: boolean; seoHigh: number };
/** 確認を出すか: 未入力か見本の文が 1 か所でもあるときだけ(検索だけでは出さない) */
export const needsPublishCheck = (c: Pick<PublishCheck, "empty" | "sample">) => c.empty + c.sample > 0;

/**
 * 公開の前の確認(止めない。先に直すか、そのまま公開するか)。編集画面と詳細画面で同じもの。
 * 行は 0 のものを出さない。場所の一覧は 5 件まで(「ほか N 件」)。Esc = 公開せずに閉じる(先に直す側と同じ扱いではなく、ただ閉じる)
 */
export function PublishCheckDialog({ check, rows, onFix, onPublish, onClose, onPick }: { check: PublishCheck; rows: FixRow[]; onFix: () => void; onPublish: () => void; onClose?: () => void; onPick?: (key: string) => void }) {
  // 未入力を先に出す(「ほか N 件」に未入力を残さない。未入力が 5 件より多いときは、未入力をすべて出す)。編集画面の一覧は、ページの上からの順のまま
  const ordered = [...rows.filter((r) => r.kind === "empty"), ...rows.filter((r) => r.kind !== "empty")];
  const emptyCount = rows.length - rows.filter((r) => r.kind !== "empty").length;
  const shown = ordered.slice(0, Math.max(5, emptyCount));
  const figure = check.sample > 0 && check.sampleHasFigure;
  return (
    <Modal label="公開の前に、確かめてください" onClose={onClose ?? onFix} className="max-md:mb-0 max-md:w-full max-md:rounded-t-2xl md:w-[480px] md:rounded-2xl">
      <div className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto p-5" data-testid="publish-check">
        <h2 className="text-[18px] leading-snug font-semibold">公開の前に、確かめてください</h2>
        {check.sample > 0 && (
          <p className="text-[13px] leading-relaxed text-soft" data-sample-gone-note>
            {SAMPLE_GONE_NOTE}
          </p>
        )}
        <ul className="space-y-2 text-[13px]" data-testid="publish-check-rows">
          {check.empty > 0 && (
            <li className="flex items-start gap-2">
              <FixTag tone="amber">未入力</FixTag>
              <span className="leading-snug">{check.empty} か所に、まだ何も入っていません</span>
            </li>
          )}
          {check.sample > 0 && (
            <li className="flex items-start gap-2">
              <FixTag>見本の文</FixTag>
              <span className="leading-snug">{check.sample} か所が、見本の文のままです{figure ? <span className="whitespace-nowrap">(数字・価格を含む)</span> : ""}</span>
            </li>
          )}
          {check.seoHigh > 0 && (
            <li className="flex items-start gap-2">
              <FixTag>検索</FixTag>
              <span className="leading-snug">検索で見つかりやすくするために、先に直したい点が {check.seoHigh} 件あります</span>
            </li>
          )}
        </ul>
        {figure && <p className="text-[13px] leading-relaxed text-soft">「見本の文」の数字や価格は、お店の事実ではありません。そのまま公開すると、お客様に誤った情報を見せるおそれがあります。</p>}
        {shown.length > 0 && (
          <>
            <ul className="list text-[13px]" data-testid="sample-rows">
              {shown.map((r) => (
                <li key={`${r.key}:${r.kind}`} data-fix-kind={r.kind}>
                  {onPick ? (
                    <button type="button" onClick={() => onPick(r.key)} className={`flex min-h-11 w-full items-baseline gap-2 px-3 py-2 text-left hover:bg-hover ${r.excerpt ? ROW_2TIER : ""} ${FOCUS_RING}`}>
                      <span className="min-w-0 shrink-0 font-medium max-sm:shrink max-sm:[overflow-wrap:anywhere] max-sm:[word-break:auto-phrase] max-sm:[line-break:strict]">{r.sectionLabel} › {r.name}</span>
                      {r.excerpt && <span className="min-w-0 truncate text-soft max-sm:col-span-full max-sm:row-start-2">『{r.excerpt}』</span>}
                      <FixTag tone={r.kind === "empty" ? "amber" : "blue"} className={`ml-auto self-center ${r.excerpt ? "max-sm:col-start-2 max-sm:row-start-1" : ""}`}>{FIX_KIND_LABELS[r.kind]}</FixTag>
                    </button>
                  ) : (
                    <p className={`flex min-h-11 items-baseline gap-2 px-3 py-2 ${r.excerpt ? ROW_2TIER : ""}`}>
                      <span className="min-w-0 shrink-0 font-medium max-sm:shrink max-sm:[overflow-wrap:anywhere] max-sm:[word-break:auto-phrase] max-sm:[line-break:strict]">{r.sectionLabel} › {r.name}</span>
                      {r.excerpt && <span className="min-w-0 truncate text-soft max-sm:col-span-full max-sm:row-start-2">『{r.excerpt}』</span>}
                      <FixTag tone={r.kind === "empty" ? "amber" : "blue"} className={`ml-auto self-center ${r.excerpt ? "max-sm:col-start-2 max-sm:row-start-1" : ""}`}>{FIX_KIND_LABELS[r.kind]}</FixTag>
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {ordered.length > shown.length && <p className="text-[12px] text-soft">ほか {ordered.length - shown.length} 件</p>}
          </>
        )}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button type="button" onClick={onPublish} className={`btn-secondary h-11! px-4! text-[13px]! ${FOCUS_RING}`}>
            このまま公開する
          </button>
          <button type="button" data-autofocus onClick={onFix} className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`}>
            先に直す(一覧へ)
          </button>
        </div>
      </div>
    </Modal>
  );
}
