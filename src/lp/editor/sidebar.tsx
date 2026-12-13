"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CopyIcon, EyeIcon, EyeOffIcon, InfoIcon, PlusIcon, TrashIcon, XIcon } from "@/lp/host/ui";
import {
  LP_FIXED_CTA_MODES,
  LP_HEADER_SHOWS,
  LP_MAX_SECTIONS,
  LP_LAYOUT_IDS,
  LP_LAYOUTS,
  LP_MOTION_IDS,
  LP_MOTIONS,
  LP_SECTION_TYPES,
  LP_SECTIONS,
  type LpData,
  type LpDoc,
  type LpSection,
  type LpSectionType,
  newSection,
  parallaxBackdrop,
  sectionDef,
} from "@/lp/core/doc";
import { setSectionProp, setTheme, setVariant } from "@/lp/core/edit";
import type { DocOp } from "@/lp/core/track";
import { SectionFields } from "@/lp/sections/fields";
import type { SeoFix, SeoItem } from "@/lp/core/seo-check";
import { seoSummary } from "@/lp/core/seo-check";
import { SeoPanel } from "./seo-panel";
import type { FixRow } from "@/lp/core/needs";
import { FixListPanel } from "./sample-ui";
import { type AiInfo, AiPanel } from "./ai-panel";
import { SectionStatus } from "./field-kit";
import { FixedCtaPanel } from "./fixed-cta-panel";
import { HeaderPanel } from "./header-panel";
import { headerFor, type LpSiteView } from "@/lp/core/site";
import { HistoryPanel } from "./history-panel";
import { ParallaxSettings } from "./parallax-settings";
import { StylePanel } from "./style-panel";
import { type Device, SectionThumb } from "./thumb";

/** 通知(画面の下)。undo = 直前の操作を元に戻すボタンを出す(その操作が直前の 1 手のときだけ有効) / action = 別の操作のボタン(「もう一度」など) / ms = 出す長さ */
export type NotifyAction = { label: string; run: () => void };
export type NotifyOptions = { undo?: boolean; action?: NotifyAction; /** 操作を 2 つ以上出すとき(action より優先) */ actions?: NotifyAction[]; ms?: number };

export type EditorOps = {
  /** 内容を変える(履歴に 1 手として残る。key が同じ入力は続けて 1 手にまとまる)。何も変わらなかったときは false */
  apply: (fn: (d: LpDoc) => LpDoc, key?: string | null, hints?: readonly DocOp[] | ((before: LpDoc, after: LpDoc) => readonly DocOp[])) => boolean;
  /**
   * 文書を変えた操作の数(いまの画面に対応する)と、ある数からあとの操作(core/track.ts)。写真の保存待ちの入れ先を追いかける。
   * hints = セクションの中の操作の申告(項目の追加・削除・移動、文字・写真だけの書き換え = leaf)。申告の無い内容の変更は、そのセクションの保存待ちの写真を「入れない」にする
   */
  seq: number;
  opsSince: (seq: number) => readonly DocOp[];
  /** 3 つ目の強調色の帯を付けたセクションの ID(その設定パネルに、閉じられる 1 行の知らせを出す)。無ければ null */
  bandNotice: string | null;
  closeBandNotice: () => void;
  select: (id: string | null, opts?: { scroll?: boolean }) => void;
  openAdd: (index: number) => void;
  closeAdd: () => void;
  insert: (type: LpSectionType) => void;
  move: (id: string, delta: number) => void;
  /** 指定の位置(動かしたあとの並びでの番号)へ動かす(ドラッグ用。履歴に 1 手)。動いたか */
  moveTo: (id: string, index: number) => boolean;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
  setHidden: (id: string, hidden: boolean) => void;
  /** 画面の下に短い案内を出す(同時に 1 つ) */
  notify: (msg: string, opts?: NotifyOptions) => void;
  /** 履歴を 1 つ戻す(通知の「元に戻す」と同じ) */
  undoLast: () => void;
  /** セクションの並べ替えモードに入る・出る */
  reorder: (on: boolean) => void;
  /** 下書きを保存して、サイト共通のナビ・フッターの設定へ移る */
  openSite: (tab: "nav" | "footer" | "header") => void;
};

export type Tab = "design" | "content" | "ai";

/** 「選んでいるもの」がヘッダーのときの目印(セクションの ID とは重ならない) */
export const HEADER_ID = "__header";
/** 「選んでいるもの」が画面に固定する予約・連絡ボタンのときの目印 */
export const FIXED_CTA_ID = "__fixed-cta";
/** 「選んでいるもの」が「検索での見つかりやすさ」のパネルのときの目印 */
export const SEO_ID = "__seo";

/** 「検索での見つかりやすさ」の計算の結果と、「直す」の動き(編集画面が作る) */
export type SeoPanelInfo = { items: SeoItem[]; pageTitle: string; shopName: string; onFix: (fix: SeoFix, itemId?: SeoItem["id"]) => void; returnBar: boolean; onReturn: () => void };

/** 「未入力・見本の文」の一覧(ページ全体のパネルの一番上)と、行を押したときの動き */
export type FixPanelInfo = { rows: FixRow[]; onPick: (key: string) => void };

type Common = { doc: LpDoc; data: LpData; device: Device; pageId: number; ops: EditorOps; site: LpSiteView; seo: SeoPanelInfo; fix: FixPanelInfo };
/** AI の情報(LP の AI 編集が使えないときは null)と、ページ上で最後にクリックした文章の場所 */
type AiProps = { ai: AiInfo | null; focusedPart: { sectionId: string; path: string } | null; onAiApply: (next: LpSection) => void };

const variantLabel = (s: LpSection) => LP_SECTIONS[s.type].variants.find((v) => v.id === s.variant)?.label ?? "";

export function Sidebar(
  props: Common &
    AiProps & {
      selected: LpSection | null;
      /** ヘッダーの設定を開いている */
      headerOpen?: boolean;
      /** 固定ボタンの設定を開いている */
      fixedOpen?: boolean;
      /** 「検索での見つかりやすさ」のパネルを開いている */
      seoOpen?: boolean;
      adding: number | null;
      /** このアプリで使えるセクションの種類(追加の画面に出すもの) */
      allowedTypes: LpSectionType[];
      tab: Tab;
      onTab: (t: Tab) => void;
      publicUrl: string;
      isPublished: boolean;
      history: { onRestore: (doc: LpDoc, when: string) => void; onClose: () => void } | null;
    },
) {
  if (props.history) return <HistoryPanel pageId={props.pageId} doc={props.doc} onRestore={props.history.onRestore} onClose={props.history.onClose} />;
  if (props.adding !== null)
    return (
      <div style={props.seo.returnBar ? RETURN_BAR_VARS : undefined}>
        <SeoReturnBar seo={props.seo} />
        <AddPanel {...props} index={props.adding} />
      </div>
    );
  if (props.selected)
    return (
      <div style={props.seo.returnBar ? RETURN_BAR_VARS : undefined}>
        <SeoReturnBar seo={props.seo} />
        <SectionPanel {...props} section={props.selected} />
      </div>
    );
  if (props.headerOpen)
    return (
      <div>
        <PanelHeader title="ヘッダー" onBack={() => props.ops.select(null)} backLabel="ページ全体に戻る" />
        <HeaderPanel doc={props.doc} data={props.data} ops={props.ops} pageId={props.pageId} site={props.site} />
      </div>
    );
  if (props.fixedOpen)
    return (
      <div>
        <PanelHeader title="固定ボタン" onBack={() => props.ops.select(null)} backLabel="ページ全体に戻る" />
        <FixedCtaPanel doc={props.doc} data={props.data} ops={props.ops} />
      </div>
    );
  if (props.seoOpen)
    return (
      <div>
        <PanelHeader title="検索での見つかりやすさ" onBack={() => props.ops.select(null)} backLabel="ページ全体に戻る" />
        <SeoPanel doc={props.doc} items={props.seo.items} pageTitle={props.seo.pageTitle} shopName={props.seo.shopName} ops={props.ops} onFix={props.seo.onFix} />
      </div>
    );
  return <PagePanel {...props} />;
}

/**
 * 「直す」で、設定の欄・セクションへ飛んだあと、検索のチェックへ戻る札(パネルの上に留める = スクロールしても見える。Esc でも戻る)。
 * 隣の「‹」(丸いアイコンだけのボタン)と見分けがつくよう、枠つきの楕円・「←」つきの文字にする。高さ 56px(押すところは 44px)
 */
function SeoReturnBar({ seo }: { seo: SeoPanelInfo }) {
  if (!seo.returnBar) return null;
  return (
    <div className="sticky top-0 z-20 flex h-14 items-center border-b border-border bg-card px-3" data-seo-return>
      <button type="button" className="btn-secondary h-11! border-2 border-foreground/60 px-4! text-[14px]! font-semibold" onClick={seo.onReturn}>
        <span aria-hidden>←</span>
        検索のチェックに戻る
      </button>
    </div>
  );
}

/** 戻る札を出しているときは、その下にパネルの見出しを留める(札の高さ = 3.5rem だけ下げる) */
const RETURN_BAR_VARS = { "--lp-return-h": "3.5rem" } as React.CSSProperties;

function PanelHeader({ title, onBack, backLabel, children }: { title: string; onBack?: () => void; backLabel?: string; children?: React.ReactNode }) {
  return (
    <div className="sticky top-[var(--lp-return-h,0px)] z-10 flex min-h-12 items-center gap-2 border-b border-border bg-card/95 px-3 py-2 backdrop-blur">
      {onBack && (
        <button type="button" className="btn-icon-ghost max-sm:size-11" onClick={onBack} aria-label={backLabel ?? "戻る"}>
          <ChevronLeft />
        </button>
      )}
      <h2 className="min-w-0 flex-1 truncate text-[14px] font-medium">{title}</h2>
      {children}
    </div>
  );
}

// ---- ページ全体(何も選んでいないとき) ----

function PagePanel({ doc, device, ops, pageId, publicUrl, isPublished, site, seo, fix }: Common & { publicUrl: string; isPublished: boolean }) {
  const seoOpenCount = seoSummary(seo.items).open;
  return (
    <div>
      <PanelHeader title="ページ全体" />
      <div className="space-y-6 p-4">
        <FixListPanel rows={fix.rows} onPick={fix.onPick} />

        <p className="text-[12px] leading-relaxed text-soft">左のページの部分（セクション）をクリックすると、その部分のデザインと内容を変えられます。文字はクリックすると、その場で書き換えられます。</p>

        {/* 検索での見つかりやすさ(詳細のカード・一覧の札と同じ計算)。押すとチェックのパネルを開く */}
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-left text-[13px] hover:bg-hover"
          onClick={() => ops.select(SEO_ID)}
          data-open-seo
          data-seo-open-count={seoOpenCount}
        >
          <span className="flex-1 font-medium">検索での見つかりやすさ</span>
          <span className={`flex items-center gap-1 text-[12px] font-bold ${seoOpenCount === 0 ? "text-[var(--tag-green-text)]" : "text-[var(--tag-amber-text)]"}`}>
            <span aria-hidden>{seoOpenCount === 0 ? "✓" : "!"}</span>
            {seoOpenCount === 0 ? "整っています" : `あと ${seoOpenCount} 件`}
          </span>
          <ChevronRight className="size-3 text-subtle" aria-hidden />
        </button>

        <StylePanel doc={doc} ops={ops} />

        <section className="space-y-2">
          <h3 className="section-title">レイアウト</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {LP_LAYOUT_IDS.map((id) => {
              const active = doc.theme.layout === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => ops.apply((d) => setTheme(d, { layout: id }))}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${active ? "border-primary bg-accent-soft ring-1 ring-primary" : "border-border hover:bg-hover"}`}
                >
                  {/* 見本: 標準 = 帯が縦に並ぶ / パララックス = 背景の上にカードが浮く */}
                  <span
                    className={`relative block h-12 overflow-hidden rounded-md ${id === "parallax" ? "bg-[linear-gradient(160deg,#9db4c8,#5b6f86)]" : "bg-muted"}`}
                    aria-hidden
                  >
                    {id === "parallax" ? (
                      <>
                        <span className="absolute inset-x-2 top-5 h-3 rounded-[3px] bg-white shadow-[0_3px_6px_rgb(0_0_0/0.35)]" />
                        <span className="absolute inset-x-2 top-9.5 h-3 rounded-[3px] bg-white shadow-[0_3px_6px_rgb(0_0_0/0.35)]" />
                      </>
                    ) : (
                      <>
                        <span className="absolute inset-x-0 top-0 h-4 bg-current opacity-25" />
                        <span className="absolute inset-x-0 top-5 h-3 bg-current opacity-12" />
                        <span className="absolute inset-x-0 top-9 h-3 bg-current opacity-20" />
                      </>
                    )}
                  </span>
                  <span className="mt-2 block text-[13px]">{LP_LAYOUTS[id].label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[12px] leading-relaxed text-soft">{LP_LAYOUTS[doc.theme.layout].hint}</p>
          {doc.theme.layout === "parallax" && !parallaxBackdrop(doc.sections) && (
            <p className="text-[12px] leading-relaxed text-warning">最初のセクションがメインビジュアルで、写真を設定すると、その写真がページの背景になります（いまは配色の色を背景にしています）。</p>
          )}
          {doc.theme.layout === "parallax" && <ParallaxSettings doc={doc} ops={ops} />}
        </section>

        <section className="space-y-2">
          <h3 className="section-title">動き</h3>
          {/* 公開ページで、画面に入った部分がふわっと現れる(lp-motion.css)。指を乗せると見本が動く */}
          <div className="grid grid-cols-3 gap-1.5">
            {LP_MOTION_IDS.map((id) => {
              const active = doc.theme.motion === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => ops.apply((d) => setTheme(d, { motion: id }))}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${active ? "border-primary bg-accent-soft ring-1 ring-primary" : "border-border hover:bg-hover"}`}
                >
                  <span className="lpm-demo block" {...(id === "none" ? {} : { "data-lp-motion": id })} aria-hidden>
                    <span className="flex flex-col gap-1" data-lpm-stagger>
                      <span className="h-1 w-4/5 rounded-full bg-current opacity-40" />
                      <span className="h-1 w-3/5 rounded-full bg-current opacity-25" />
                      <span className="h-1 w-2/5 rounded-full bg-current opacity-25" />
                    </span>
                  </span>
                  <span className="mt-2 block text-[13px]">{LP_MOTIONS[id].label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[12px] leading-relaxed text-soft">
            {LP_MOTIONS[doc.theme.motion].hint}
            {doc.theme.motion !== "none" &&
              (doc.theme.layout === "parallax"
                ? "。編集画面ではパララックスの背景の動きだけが出ます。カードの動きは上の「プレビュー」で確かめられます"
                : "。編集画面では動きません。上の「プレビュー」で確かめられます")}
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="section-title">ページの構成</h3>
          {/* ヘッダー(スクロールすると上に出る帯)。押すと設定を開く */}
          <button type="button" className="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-left text-[13px] hover:bg-hover" onClick={() => ops.select(HEADER_ID)} data-open-header>
            <span className="flex-1 font-medium">ヘッダー</span>
            <span className="text-[12px] text-subtle">{headerFor(doc, site).enabled ? LP_HEADER_SHOWS[headerFor(doc, site).show].label : "出さない"}{site.header ? "（全ページ共通）" : ""}</span>
          </button>
          {/* 画面に固定する予約・連絡ボタン(スマホの下の帯など)。押すと設定を開く */}
          <button type="button" className="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-left text-[13px] hover:bg-hover" onClick={() => ops.select(FIXED_CTA_ID)} data-open-fixed-cta>
            <span className="flex-1 font-medium">固定ボタン（予約・電話）</span>
            <span className="text-[12px] text-subtle">{LP_FIXED_CTA_MODES[doc.fixedCta.mode].label}</span>
          </button>
          <ol className="list">
            {doc.sections.map((s, i) => (
              <li key={s.id} className="flex items-center gap-1 py-1 pr-1 pl-3">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-[13px]" onClick={() => ops.select(s.id, { scroll: true })}>
                  <span className="w-4 text-right text-[11px] text-subtle tabular-nums">{i + 1}</span>
                  <span className={`truncate ${s.hidden ? "text-subtle line-through" : "font-medium"}`}>{LP_SECTIONS[s.type].label}</span>
                  <span className="truncate text-[12px] text-subtle">{variantLabel(s)}</span>
                </button>
                <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`${LP_SECTIONS[s.type].label}を上へ`} disabled={i === 0} onClick={() => ops.move(s.id, -1)}>
                  <ChevronUp />
                </button>
                <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`${LP_SECTIONS[s.type].label}を下へ`} disabled={i === doc.sections.length - 1} onClick={() => ops.move(s.id, 1)}>
                  <ChevronDown />
                </button>
              </li>
            ))}
            {doc.sections.length === 0 && <li className="px-3 py-4 text-center text-[12px] text-subtle">セクションがありません</li>}
          </ol>
          <button type="button" className="btn-secondary w-full" disabled={doc.sections.length >= LP_MAX_SECTIONS} onClick={() => ops.openAdd(doc.sections.length)}>
            <PlusIcon className="size-3" />
            セクションを追加
          </button>
          <button type="button" className="btn-secondary w-full" disabled={doc.sections.length < 2} onClick={() => ops.reorder(true)} data-reorder-open>
            <ChevronUp className="size-3" />
            セクションを並べ替える
          </button>
        </section>

        <section className="space-y-1.5 border-t border-border pt-4 text-[12px] leading-relaxed text-soft">
          <p>
            公開ページの URL:{" "}
            {isPublished ? (
              <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="break-all text-foreground underline">
                {publicUrl}
              </a>
            ) : (
              <span className="break-all text-foreground">{publicUrl}（まだ公開していません）</span>
            )}
          </p>
          <p>
            URL 名や、検索結果に出すタイトル・説明は{" "}
            <Link href={`/admin/lp/${pageId}`} className="text-foreground underline">
              LP の基本の設定
            </Link>{" "}
            で変えられます。
          </p>
          <p>
            住所・電話・営業時間は「設定 → 店舗情報」の内容が自動で入ります。表示は{device === "sp" ? "スマホ" : "PC"}の幅です。
          </p>
        </section>
      </div>
    </div>
  );
}

// ---- セクションを選んでいるとき ----

/**
 * 強調色の帯が 3 つ以上になったときの知らせ(灰色の文字 + ⓘ の 1 行。閉じられる)。
 * 編集パネル(スマホは画面の下のシート)が下へスクロールされていても見えるよう、出た瞬間にパネルを先頭へ戻す(フォーカスは動かさない。
 * 読み上げは、いつも置いてある live region(role=status)が伝える)
 */
function BandNotice({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = ref.current?.closest<HTMLElement>("[data-lp-panel]");
    if (panel) panel.scrollTop = 0;
  }, []);
  return (
    <div ref={ref} className="flex items-start gap-2 border-b border-border bg-muted/50 px-4 py-2 text-[12px] leading-relaxed text-[#555555]" data-lp-band-notice>
      <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <p className="flex-1">色の帯が 3 つ以上あります。強調したい所だけに絞ると、ページが引き締まります。</p>
      <button type="button" className="btn-icon-ghost -my-1 shrink-0 max-sm:size-11" aria-label="この知らせを閉じる" onClick={onClose}>
        <XIcon className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

function SectionPanel({
  doc,
  data,
  device,
  ops,
  pageId,
  section: s,
  tab: tabProp,
  onTab,
  ai,
  focusedPart,
  onAiApply,
}: Common & AiProps & { section: LpSection; tab: Tab; onTab: (t: Tab) => void }) {
  const def = LP_SECTIONS[s.type];
  const i = doc.sections.findIndex((x) => x.id === s.id);
  const tab = tabProp === "ai" && !ai ? "design" : tabProp;
  const tabs: [Tab, string][] = [
    ["design", "デザイン"],
    ["content", "内容"],
    ...(ai ? ([["ai", "AI に頼む"]] as [Tab, string][]) : []),
  ];
  return (
    <div className="flex min-h-full flex-col">
      <PanelHeader title={def.label} onBack={() => ops.select(null)} backLabel="ページ全体に戻る">
        {s.hidden && <span className="chip border border-border text-subtle">非表示</span>}
      </PanelHeader>
      {/* 強調色の帯が 3 つ以上になったとき(3 つ目を付けた瞬間だけ): 灰色の文字 + アイコンの 1 行。閉じられる。保存・公開は止めない。いつも置いてある live region の中に出して、読み上げに伝える */}
      <div role="status" aria-live="polite" data-lp-band-notice-region>
        {ops.bandNotice === s.id && <BandNotice onClose={ops.closeBandNotice} />}
      </div>

      <div className="sticky top-12 z-10 flex gap-1 border-b border-border bg-card px-3 py-2" role="tablist">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={`flex-1 rounded-full px-3 py-1.5 text-[13px] transition-colors ${tab === id ? "bg-muted font-medium text-foreground shadow-raised" : "text-subtle hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 p-4">
        {tab === "design" ? (
          <div className="space-y-4">
            <p className="text-[12px] leading-relaxed text-soft">デザインを選ぶと、すぐ左のページに反映されます。文章や写真はそのまま引き継がれます。</p>
            {def.variants.map((v) => (
              <SectionThumb
                key={v.id}
                section={{ ...s, variant: v.id } as LpSection}
                data={data}
                theme={doc.theme}
                device={device}
                label={v.label}
                active={s.variant === v.id}
                onClick={() => ops.apply((d) => setVariant(d, s.id, v.id))}
              />
            ))}
          </div>
        ) : tab === "ai" && ai ? (
          <AiPanel
            key={s.id}
            pageId={pageId}
            section={s}
            data={data}
            theme={doc.theme}
            device={device}
            info={ai}
            initialPart={focusedPart?.sectionId === s.id ? focusedPart.path : null}
            onApply={onAiApply}
          />
        ) : (
          <ContentFields doc={doc} section={s} data={data} ops={ops} pageId={pageId} />
        )}
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-1 border-t border-border bg-card/95 px-3 py-2 backdrop-blur">
        <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label="上へ" title="上へ" disabled={i <= 0} onClick={() => ops.move(s.id, -1)}>
          <ChevronUp />
        </button>
        <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label="下へ" title="下へ" disabled={i >= doc.sections.length - 1} onClick={() => ops.move(s.id, 1)}>
          <ChevronDown />
        </button>
        <button type="button" className="btn-ghost max-sm:h-11" disabled={doc.sections.length >= LP_MAX_SECTIONS} onClick={() => ops.duplicate(s.id)}>
          <CopyIcon />
          複製
        </button>
        <button type="button" className="btn-ghost max-sm:h-11" onClick={() => ops.setHidden(s.id, !s.hidden)}>
          {s.hidden ? <EyeIcon /> : <EyeOffIcon />}
          {s.hidden ? "表示する" : "非表示"}
        </button>
        <button type="button" className="btn-ghost ml-auto max-sm:h-11 text-danger hover:text-danger" onClick={() => ops.remove(s.id)}>
          <TrashIcon />
          削除
        </button>
      </div>
    </div>
  );
}

/** セクションの種類ごとの「内容」(編集フォームは src/lp/sections/<パック>/<種類>/fields.tsx) */
function ContentFields({ doc, section, data, ops, pageId }: { doc: LpDoc; section: LpSection; data: LpData; ops: EditorOps; pageId: number }) {
  // 文字の入力は、続けて打った分を「元に戻す」1 回にまとめる(key)。切り替え・選択は毎回 1 回
  // 文字・数・真偽・写真(値が 1 つ)の書き換えは、並びを変えない(leaf)。一覧などをまとめて置き換える書き換えは、申告しない(保存待ちの写真は入れない側へ)
  const set = (path: string, v: unknown, typing = true) =>
    ops.apply((d) => setSectionProp(d, section.id, path, v), typing ? `${section.id}:${path}` : null, v === null || typeof v !== "object" ? [{ k: "leaf", sectionId: section.id }] : []);
  return (
    <>
      <SectionFields section={section} doc={doc} data={data} ops={ops} pageId={pageId} set={set} />
      {/* 太字・リンクを使える欄がある種類(def.ts の rich): 書き方の補足(サイドバーの欄は記号のまま。デザイン仕様 3.6.4) */}
      {sectionDef(section.type).rich?.length ? (
        <p className="mt-4 rounded-lg bg-muted/60 p-3 text-[12px] leading-relaxed text-soft" data-lp-rich-hint>
          文章の欄では、太字は **文字**、リンクは [文字](https://…) と書けます。画面上で文字を選んでも付けられます（記号も文字数に数えます）。
        </p>
      ) : null}
    </>
  );
}

// ---- セクションを追加 ----

/** 追加パネルの並び: Instagram・Google の情報(定義の addGroup が integration のもの)・業種向け(industry)を先にまとめて出す。allowed = このアプリで使える種類 */
function addGroups(allowed: LpSectionType[]): { title: string; note?: string; types: LpSectionType[] }[] {
  const types = LP_SECTION_TYPES.filter((t) => allowed.includes(t));
  const integration = types.filter((t) => sectionDef(t).addGroup === "integration");
  const industry = types.filter((t) => sectionDef(t).addGroup === "industry");
  return [
    { title: "Instagram・Google の情報", note: "Instagram の新しい投稿、Google の口コミ、Google マップの地図が自動で入ります。ボタンの行き先にも選べます。", types: integration },
    { title: "業種向け", note: "サービスの一覧・施工事例・年表・注意事項・対応エリア・取引先。見本の文章は「◯」の所を自分の内容に直します。", types: industry },
    { title: "そのほかのセクション", types: types.filter((t) => !integration.includes(t) && !industry.includes(t)) },
  ].filter((g) => g.types.length > 0);
}

function AddPanel({ doc, data, device, ops, index, allowedTypes }: Common & { index: number; allowedTypes: LpSectionType[] }) {
  const full = doc.sections.length >= LP_MAX_SECTIONS;
  const where = index >= doc.sections.length ? "ページの最後" : index === 0 ? "ページの最初" : `${index} 番目と ${index + 1} 番目の間`;
  return (
    <div>
      <PanelHeader title="セクションを追加" onBack={ops.closeAdd} backLabel="追加をやめる" />
      <div className="space-y-4 p-4">
        <p className="text-[12px] leading-relaxed text-soft">{full ? `セクションは ${LP_MAX_SECTIONS} 個までです。` : `選んだものを${where}に入れます。デザインはあとから変えられます。`}</p>
        {addGroups(allowedTypes).map((g) => (
          <section key={g.title} className="space-y-3" aria-label={g.title}>
            <h3 className="text-[12px] font-medium tracking-wide text-soft">{g.title}</h3>
            {g.note && <p className="-mt-1.5 text-[12px] leading-relaxed text-subtle">{g.note}</p>}
            {g.types.map((t) => (
              <div key={t} className={full ? "pointer-events-none opacity-50" : ""}>
                <SectionThumb section={newSection(t, `add-${t}`) as LpSection} data={data} theme={doc.theme} device={device} label={LP_SECTIONS[t].label} onClick={() => ops.insert(t)} />
                <p className="mt-0.5 text-[12px] leading-relaxed text-subtle">{LP_SECTIONS[t].description}</p>
                <SectionStatus type={t} data={data} compact />
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
