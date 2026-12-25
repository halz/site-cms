"use client";

import { Fragment, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, CopyIcon, EyeIcon, EyeOffIcon, PlusIcon, TrashIcon } from "@/lp/host/ui";
import { EditableText, RICH_UI_ATTR } from "@/lp/editor/editable-text";
import { type LinkPage, RichToolbar } from "./rich-toolbar";
import { LpFixedCta } from "@/lp/ui/lp-fixed-cta";
import { LpHeader } from "@/lp/ui/lp-header";
import { LpRoot } from "@/lp/ui/lp-view";
import { type LpRhythm, type LpSize, planRhythm } from "@/lp/core/rhythm";
import { blurAction, checkTyping, type FocusPlace, noteTyped, startTracking, type TypingTrack } from "./typing-freeze";
import { LpSectionView } from "@/lp/sections/views";
import { LpFooter, lpFooterHasContent, type LpTextRender } from "@/lp/ui/section-kit";
import { LpSiteFooter } from "@/lp/ui/lp-footer";
import { headerFor, isMultiPage, type LpSiteView, resolveFooter } from "@/lp/core/site";
import { docHasRichLink, fixedCtaLinks, headerLinks, headerView, LP_MAX_SECTIONS, LP_SECTIONS, type LpData, type LpDoc, type LpSection, lpSectionAnchor, type LpSectionType, parallaxBackdrop } from "@/lp/core/doc";
import { autoEyebrow } from "@/lp/core/chapters";
import { setSectionProp, textLimit } from "@/lp/core/edit";
import { lpUsesWebFont } from "@/lp/core/fonts";
import type { FixItem } from "@/lp/core/needs";
import type { SampleLeft } from "@/lp/core/sample";
import { type SectionGrab, useDirectEdit } from "./direct-edit";
import { GripIcon } from "./direct-overlay";
import { ReorderMode } from "./reorder-mode";
import { type EditorOps, FIXED_CTA_ID, HEADER_ID } from "./sidebar";
import type { Device } from "./thumb";

/** 文章の場所ごとの、空のときの案内と、改行できるか */
const PLACEHOLDERS: Record<string, string> = {
  eyebrow: "小見出し",
  title: "キャッチコピーを入力",
  lead: "説明文を入力",
  heading: "見出しを入力",
  body: "本文を入力",
  note: "補足を入力（空なら表示しません）",
  "button.label": "ボタンの文字",
};
const SINGLE_LINE = new Set(["eyebrow", "button.label", "period"]);
/** 一覧の項目(items.0.title など)の、空のときの案内と、1 行だけの項目 */
const ITEM_PLACEHOLDERS: Record<string, string> = {
  title: "見出しを入力",
  body: "説明を入力",
  text: "ご感想を入力",
  name: "お名前（例: K 様）",
  attribute: "年代・ご利用内容（例: 30代・ご来店）",
  q: "質問を入力",
  a: "答えを入力",
  caption: "キャプション（空なら表示しません）",
};
const ITEM_SINGLE_LINE = new Set(["title", "name", "attribute", "caption"]);
/** 項目の番号を * にした場所(例: categories.*.rows.*.name)。種類によって同じ名前の項目でも意味が違うものは、ここで場所ごとに決める */
const generic = (path: string) => path.replace(/\.\d+(?=\.|$)/g, ".*");
const PATH_PLACEHOLDERS: Record<string, string> = {
  "categories.*.name": "カテゴリ名（例: カット）",
  "categories.*.note": "カテゴリの補足（空なら表示しません）",
  "categories.*.rows.*.name": "品名",
  "categories.*.rows.*.price": "価格（例: ¥3,000）",
  "categories.*.rows.*.duration": "所要時間（例: 約 60 分）",
  "categories.*.rows.*.desc": "説明（空なら表示しません）",
  footnote: "注記（空なら表示しません）",
  "rows.*.label": "項目名",
  "rows.*.value": "内容",
  "items.*.value": "数字",
  "items.*.unit": "単位",
  "items.*.label": "ラベル",
  "items.*.caption": "補足（空なら表示しません）",
  "steps.*.title": "ステップの名前",
  "steps.*.body": "説明を入力",
  "steps.*.duration": "所要時間（例: 約 10 分）",
};
/**
 * 種類ごとの場所(種類:番号を * にした場所)。上の表は種類を問わないので、同じ名前でも種類で意味が違うもの(人の名前・お知らせの見出しなど)は、ここで決める。
 * 種類ごとの表を先に見る
 */
const TYPE_PLACEHOLDERS: Record<string, string> = {
  "people:items.*.name": "名前（空なら表示しません）",
  "people:items.*.role": "肩書（例: 店長）",
  "people:items.*.bio": "紹介文（空なら表示しません）",
  "people:items.*.facts.*": "札（例: 経験 14 年）",
  "news:items.*.title": "お知らせの見出し（空なら表示しません）",
  "news:items.*.body": "本文（空なら表示しません）",
  "news:items.*.tag": "札（例: 営業）",
  "contact:methods.*.note": "一言（例: 受付 10:00〜19:00）",
  "service:items.*.name": "サービス名（空なら表示しません）",
  "service:items.*.desc": "どんなサービスか、1〜2 文で（空なら表示しません）",
  "service:items.*.tags.*": "札（例: 出張可）",
  "notes:items.*.title": "見出し（例: キャンセルについて）",
  "notes:items.*.body": "本文（空なら表示しません）",
  "area:groups.*.label": "まとまりの名前（例: 主な対応エリア）",
  "area:groups.*.note": "ひとこと（例: 出張費なし）",
  "area:groups.*.places": "地名を「、」で区切って入力",
  "clients:items.*.name": "取引先の名前（空なら表示しません）",
  "clients:items.*.kind": "種別（例: 法人）",
  "works:items.*.title": "事例の題名（空なら表示しません）",
  "works:items.*.tagA": "業種（例: 飲食）",
  "works:items.*.tagB": "種類（例: 袖看板）",
  "works:items.*.spec.*": "内容（空なら表示しません）",
  "works:items.*.no": "番号",
  "timeline:items.*.year": "年（例: 1998）",
  "timeline:items.*.title": "出来事（空なら表示しません）",
  "timeline:items.*.body": "くわしく（任意）",
};
const TYPE_SINGLE_LINE = new Set(["people:items.*.name", "people:items.*.role", "people:items.*.facts.*", "news:items.*.title", "news:items.*.tag", "contact:methods.*.note", "service:items.*.name", "service:items.*.tags.*", "notes:items.*.title", "area:groups.*.label", "area:groups.*.note", "area:groups.*.places", "clients:items.*.name", "clients:items.*.kind", "works:items.*.title", "works:items.*.tagA", "works:items.*.tagB", "works:items.*.spec.*", "works:items.*.no", "timeline:items.*.year", "timeline:items.*.title"]);
const PATH_SINGLE_LINE = new Set(["categories.*.name", "categories.*.note", "categories.*.rows.*.name", "categories.*.rows.*.price", "categories.*.rows.*.duration", "categories.*.rows.*.desc", "footnote", "rows.*.label", "items.*.value", "items.*.unit", "items.*.label", "items.*.caption", "steps.*.title", "steps.*.duration"]);
const isItemPath = (path: string) => /\.\d+\./.test(path);
const lastKey = (path: string) => path.split(".").at(-1) ?? path;
const placeholderFor = (path: string, type: string) =>
  TYPE_PLACEHOLDERS[`${type}:${generic(path)}`] ??
  PATH_PLACEHOLDERS[generic(path)] ?? (isItemPath(path) ? (ITEM_PLACEHOLDERS[lastKey(path)] ?? "文字を入力") : path === "period" ? "期間（例: 3月31日まで）" : (PLACEHOLDERS[path] ?? "文字を入力"));
const isSingleLine = (path: string, type: string) => TYPE_SINGLE_LINE.has(`${type}:${generic(path)}`) || (PATH_SINGLE_LINE.has(generic(path)) ? true : isItemPath(path) ? ITEM_SINGLE_LINE.has(lastKey(path)) : SINGLE_LINE.has(path));

const typeOf = (doc: LpDoc, sectionId: string) => doc.sections.find((x) => x.id === sectionId)?.type ?? "";
const limitOf = (doc: LpDoc, sectionId: string, path: string) => {
  const s = doc.sections.find((x) => x.id === sectionId);
  return s ? textLimit(s, path) : null;
};

/**
 * 見本の文のままの文章の目印(編集中だけ。公開ページには出ない): 点線の下線(#b45309。白地で 5:1 以上)と薄い黄の地。文字の色は変えない。
 * lp-sample-mark は「次の場所へ」が探す目印
 */
const SAMPLE_MARK_CLASS = "lp-sample-mark underline decoration-dotted decoration-[#b45309] decoration-[1.5px] underline-offset-4 bg-[rgb(255_214_102/0.22)]";
/**
 * 入れてほしい欄が空のときの目印(編集中だけ): 破線の枠(2px・#855600。未入力の札の文字と同じ色)と、欄の中の琥珀の文「ここを入れてください」(#855600 / 地 #fff6e5 = 5.88:1)。
 * 灰色の案内文(placeholder)は、このときだけ置き換える。公開ページには出ない。
 * 線の色は、どの背景の上でも同じ。濃い線が背景(強調色の帯・写真)に紛れないよう、線の外に白い縁(box-shadow 5px)を回す(lp-style.css)
 * 欄の中の文・白い縁・マウスを乗せたときの枠は、lp-style.css の `.lp-need-mark`(層の外の規則。Tailwind の utility は層の中にあり、層の外の案内文の規則が勝つため、ここには書けない)
 */
const NEED_MARK_CLASS = "lp-need-mark outline-2 outline-dashed outline-[#855600] outline-offset-2";
/** 価格の欄(狭い表の右端に出る)だけは、案内の文を短くする(lp-style.css の `.lp-need-short`)。品名の欄が細くならないように */
const NEED_SHORT_CLASS = "lp-need-short";
const needClassOf = (path: string) => (/(^|\.)price$/.test(path) ? `${NEED_MARK_CLASS} ${NEED_SHORT_CLASS}` : NEED_MARK_CLASS);
/** 文章 1 か所の目印のクラス(公開の確認の一覧から、その場所へ移るために使う) */
/** 固定する値(打ち始めの判定): 短い・通常・長い / 列数を決める項目の数 */
const freezeOf = (plan: ReadonlyMap<string, LpRhythm>) => ({
  sizes: new Map([...plan].map(([id, r]) => [id, r.size] as const)),
  counts: new Map([...plan].map(([id, r]) => [id, r.counts] as const)),
});

export const sampleClass = (sectionId: string, path: string) => `lps-${sectionId}-${path.replace(/\./g, "_")}`;

/** 実物と同じ部品で LP を描き、セクションの選択・文字の直接入力・追加の入口を重ねる */
export function Canvas({
  doc,
  data,
  device,
  selectedId,
  ops,
  onFocusPart,
  sample,
  needs = [],
  site,
  banner,
  bannerOn = false,
  pageId,
  reordering = false,
  linkPages = [],
}: {
  doc: LpDoc;
  data: LpData;
  device: Device;
  selectedId: string | null;
  ops: EditorOps;
  onFocusPart: (p: { sectionId: string; path: string }) => void;
  /** サンプルのまま残っている文章(目印とセクションごとの数に使う) */
  sample: SampleLeft;
  /** 入れてほしい欄が空のところ(「未入力」。破線の枠と「ここを入れてください」を出す) */
  needs?: readonly FixItem[];
  /** サイト共通のナビ・フッター。ページ間のナビのときは、ヘッダーの行き先がほかのページ(押しても移動しない)になり、フッターも複数ページ用になる */
  site: LpSiteView;
  /** 画面の上端に貼りつく案内の帯(作成した直後だけ) */
  banner?: ReactNode;
  /** 帯が出ているか(出ている間、ヘッダーの貼りつく位置を帯の分だけ下げる) */
  bannerOn?: boolean;
  /** 写真を画面の上で差し替えるときの保存先の LP */
  pageId: number;
  /** セクションの並べ替えモード(ページ本体を、1 行ずつの一覧に畳む) */
  reordering?: boolean;
  /** リンク先に選べるページ(太字・リンクの道具。公開中・下書きの両方) */
  linkPages?: readonly LinkPage[];
}) {
  // 画面の上での直接編集(写真・項目・セクションのドラッグ)。イベントはここ(枠とキャンバス)で 1 か所に受け、重ね描きの層は枠の中に 1 枚
  const [wrapper, setWrapper] = useState<HTMLDivElement | null>(null);
  const [grab, setGrab] = useState<SectionGrab | null>(null);
  // 並べ替えモードを出たあとのフォーカス: 選んでいたセクション(動かしたセクションがあれば、それ)の「移動」ボタンへ。無ければキャンバスへ(body に落とさない)
  const selectedBefore = useRef<string | null>(null);
  const afterReorder = useRef<{ id: string | null } | null>(null);
  useLayoutEffect(() => {
    if (!reordering && selectedId) selectedBefore.current = selectedId;
    if (reordering || !afterReorder.current) return;
    const { id } = afterReorder.current;
    afterReorder.current = null;
    const scroller = document.querySelector<HTMLElement>("[data-lp-canvas]");
    const handle = id ? scroller?.querySelector<HTMLElement>(`[data-section-id="${id}"] [data-lp-section-handle]`) : null;
    (handle ?? scroller)?.focus({ preventScroll: true });
    handle?.scrollIntoView({ block: "nearest" });
  }, [reordering, selectedId]);
  const de = useDirectEdit({
    doc,
    selectedId,
    ops,
    pageId,
    wrapper,
    onGrab: (g) => {
      setGrab(g);
      ops.reorder(true);
    },
  });
  const marked = useMemo(() => new Set(sample.items.map((i) => `${i.sectionId}\0${i.path}`)), [sample]);
  const needed = useMemo(() => new Set(needs.map((i) => `${i.sectionId}\0${i.path}`)), [needs]);
  const perSection = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of sample.items) m.set(i.sectionId, (m.get(i.sectionId) ?? 0) + 1);
    return m;
  }, [sample]);
  const text: LpTextRender = ({ sectionId, path, value, as, className, rich }) => (
    <EditableText
      value={value}
      as={as}
      className={marked.has(`${sectionId}\0${path}`) ? `${className ?? ""} ${SAMPLE_MARK_CLASS} ${sampleClass(sectionId, path)}` : needed.has(`${sectionId}\0${path}`) ? `${className ?? ""} ${needClassOf(path)} ${sampleClass(sectionId, path)}` : className}
      // 英字ラベル(新方式のページだけ): 空のあいだは、自動で入るラベルを薄い文字で見せる(公開ページに出るラベルと同じ)
      placeholder={(path === "eyebrow" && doc.theme.style !== undefined ? autoEyebrow(typeOf(doc, sectionId) as LpSectionType) : null) ?? placeholderFor(path, typeOf(doc, sectionId))}
      multiline={!isSingleLine(path, typeOf(doc, sectionId))}
      // 地名の欄: 貼った改行は区切りの「、」にする(サイドバーの欄と同じ結果)
      lineJoin={typeOf(doc, sectionId) === "area" && generic(path) === "groups.*.places" ? "、" : " "}
      // 保存するときに切られる長さ。定義の上限をそのまま使い、入力の時点で止める
      maxLength={limitOf(doc, sectionId, path)}
      // 太字・リンクを使える欄(def.ts の rich)。記号を付ける・外す変更は、文字を打つ変更とは別の 1 手
      rich={rich === true}
      onNotice={ops.notify}
      pageLinks={site.pageLinks}
      onChange={(v, kind) =>
        ops.apply(
          (d) => {
            const next = setSectionProp(d, sectionId, path, v);
            // 打った結果の文書を覚える(下の「打っている間の固定」が、打った変更と、それ以外の変更を見分ける)
            if (next !== d) track.current = noteTyped(track.current, next);
            return next;
          },
          kind === "fmt" ? `${sectionId}:${path}:fmt` : `${sectionId}:${path}`,
          [{ k: "leaf", sectionId }],
        )
      }
      onFocus={() => onFocusPart({ sectionId, path })}
    />
  );
  const full = doc.sections.length >= LP_MAX_SECTIONS;
  // パララックス: 背景の写真と、背景を見せる「窓」になる最初のセクション(メインビジュアルに写真があるとき)。ほかの枠はカードにする
  const parallax = doc.theme.layout === "parallax";
  const backdrop = parallax ? parallaxBackdrop(doc.sections) : null;
  const pagesMode = site.nav.mode === "pages";
  // 共通設定を使うサイト(公開ページが 2 つ以上): ヘッダーの見た目・フッターは全ページ共通(ナビが「ページの中のリンク」でも)
  const multi = isMultiPage(site);
  const hd = headerFor(doc, site);
  const siteFooter = multi ? resolveFooter(site.footer, site.nav, data) : null;
  // 余白・帯(新方式だけ): 公開ページと同じ関数・同じ規則で、編集のたびに計算し直す(非表示のセクションは判定に入れない)
  // 文字を打っている間は、短い・通常・長いの判定を、打ち始めたときの値に固定する(字数が 160 字の境目をまたいでも、本文が動かない)。
  // 固定をやめる(数え直す)とき: ① 欄を離れたとき ② 打っていた欄が画面から消えたとき(欄の項目を削除した・セクションを消した・並べ替えモードに入った など。消えた欄は blur を出さない)
  // ③ 打った変更以外で内容が変わったとき(項目・セクションの削除・非表示・並べ替え・元に戻す・やり直す・AI の反映・履歴の復元など。欄にフォーカスが残っていても)
  // 固定するのは、短い・通常・長いの判定(sizes)と、列数を決める項目の数(counts。空の項目に最初の 1 字を打って列数が変わり、位置が飛ばないように)
  const [frozen, setFrozen] = useState<{ sizes: ReadonlyMap<string, LpSize>; counts: ReadonlyMap<string, readonly number[]>; el: HTMLElement } | null>(null);
  const live = useMemo(() => (doc.theme.style !== undefined ? planRhythm(doc.sections, data, { parallax }) : null), [doc.sections, doc.theme.style, data, parallax]);
  const rhythm = useMemo(() => (frozen && live ? planRhythm(doc.sections, data, { parallax, sizes: frozen.sizes, counts: frozen.counts }) : live), [frozen, live, doc.sections, data, parallax]);
  // 打った変更とそれ以外の見分け(いつやめるかの規則は typing-freeze.ts)
  const track = useRef<TypingTrack>(startTracking(doc));
  const typingStart = (e: React.FocusEvent) => {
    const el = e.target as HTMLElement;
    if (!live || !el.isContentEditable) return;
    setFrozen((cur) => (cur ? { ...cur, el } : { ...freezeOf(live), el }));
  };
  const placeOf = (el: Element | null): FocusPlace => (el === null ? "other" : el.closest(`[${RICH_UI_ATTR}]`) ? "tool" : el instanceof HTMLElement && el.isContentEditable ? "field" : "other");
  const typingEnd = (e: React.FocusEvent) => {
    // 欄から太字・リンクの道具(リンクの窓の入力欄を含む)へ移る間は、欄を離れた扱いにしない(余白の判定が切り替わって、本文が動くため)
    if (blurAction(placeOf(e.target as Element), placeOf(e.relatedTarget as Element | null)) === "release") setFrozen(null);
  };
  // 欄・道具の外を押したとき(リンクの窓を開いたまま外を押すと、窓は消えて、フォーカスが外れる通知が出ない): 固定をやめて数え直す
  const keeping = frozen !== null;
  useEffect(() => {
    if (!keeping) return;
    const h = (e: globalThis.PointerEvent) => {
      if (e.target instanceof Element && placeOf(e.target) === "other") setFrozen(null);
    };
    document.addEventListener("pointerdown", h, true);
    return () => document.removeEventListener("pointerdown", h, true);
  }, [keeping]);
  // 描いたあと、画面に出る前に確かめる(固定が古いまま 1 枚も描かれないように)
  useLayoutEffect(() => {
    if (!frozen) {
      track.current = startTracking(doc); // 固定していない間の「打った結果」は、あとの判定に持ち越さない
      return;
    }
    const r = checkTyping(track.current, doc, frozen.el.isConnected);
    track.current = r.track;
    if (!r.release) return;
    // 欄にフォーカスが残っているときは、いまの判定で固定し直す(固定が古いまま残らない。続けて打っても動かない)
    const a = document.activeElement;
    const stay = a instanceof HTMLElement && a.isContentEditable && a.isConnected && wrapper?.contains(a) && live ? a : null;
    setFrozen(stay && live ? { ...freezeOf(live), el: stay } : null);
  }, [doc, frozen, live, wrapper]);
  const windowId = backdrop ? doc.sections.find((s) => !s.hidden)?.id : undefined;

  return (
    <div
      // スクロールバーの出入りで LP の幅が変わり、揺れないように(右のパネルと同じ)。
      // 上の余白は内側の mt で取る(枠の padding だと、パララックスの背景が枠の上端より padding の分だけ下で止まるため)
      className="min-h-0 flex-1 overflow-y-auto bg-muted px-3 pb-3 outline-none [scrollbar-gutter:stable] lg:px-6 lg:pb-6"
      onClick={() => ops.select(null)}
      // ファイルを落としても、ブラウザがそのファイルを開いて編集画面から離れないように(写真の上以外では、何も起きない)
      {...de.canvas}
      // 文字以外(セクションの余白・周りの灰色の部分)をクリックしたときは、選ぶ・選択を外すだけにする。
      // ブラウザは近くの文字の欄にカーソルを入れてしまうため、それを止めて、入力中の欄からも抜ける
      onMouseDown={(e) => {
        // 欄が自分で扱ったとき(見た目どおりに描いた太字・リンクを押して記号の形に戻すとき、押した文字は DOM から外れている)は、そのまま
        if (e.defaultPrevented || (e.target as Element).closest("[contenteditable], a, button, input, textarea, select, label")) return;
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
      }}
      data-lp-canvas
      tabIndex={-1}
      style={bannerOn ? ({ "--lp-sticky-top": "48px" } as React.CSSProperties) : undefined}
    >
      {banner}
      <div className={`mx-auto mt-3 transition-[width] duration-300 ease-out-3 lg:mt-6 ${device === "sp" ? "w-[390px] max-w-full" : "w-full max-w-[1280px]"}`}>
        {reordering ? (
          <div className="overflow-clip rounded-xl bg-white shadow-card">
            <ReorderMode
              doc={doc}
              ops={ops}
              grab={grab}
              onDone={(last) => {
                setGrab(null);
                ops.reorder(false);
                const back = last ?? selectedBefore.current;
                afterReorder.current = { id: back };
                if (back) ops.select(back, { scroll: Boolean(last) });
              }}
            />
          </div>
        ) : (
        <div
          ref={setWrapper}
          // overflow-clip: 角を丸く切りつつ、パララックスの背景(sticky)がこの枠ではなく、外のスクロールに合わせて止まるように。
          // relative: 重ね描きの層(直接編集の道具)の基準
          className="ab-on-lp relative overflow-clip rounded-xl bg-white shadow-card"
          // 編集中はボタン・リンクを押しても移動しない(文字を直すためにクリックするので)
          onClickCapture={(e) => {
            if ((e.target as Element).closest("a")) e.preventDefault();
            de.card.onClickCapture(e);
          }}
          onPointerMove={de.card.onPointerMove}
          onPointerLeave={de.card.onPointerLeave}
          onFocus={de.card.onFocus}
          onFocusCapture={typingStart}
          onBlurCapture={typingEnd}
          onKeyDownCapture={de.card.onKeyDownCapture}
        >
          <LpRoot theme={doc.theme} layout={doc.theme.layout} backdrop={backdrop} links={docHasRichLink(doc)}>
            {/* ヘッダー: 押すとヘッダーの設定を開く(開いている間はいつも出す)。リンクを押すと、そのセクションまでスクロールする */}
            {hd.enabled && (
              <LpHeader
                // ページ間のナビでは「最初の画面を過ぎたら」を選べない(公開ページと同じく、いつも出す)
                header={pagesMode && hd.show === "hero" ? { ...hd, show: "always" } : hd}
                view={headerView(hd, data)}
                links={pagesMode ? [] : headerLinks({ header: hd, sections: doc.sections })}
                motion={doc.theme.motion}
                pages={pagesMode ? { items: site.nav.items, fit: site.nav.fit } : undefined}
                editing={{
                  selected: selectedId === HEADER_ID,
                  onEdit: () => ops.select(HEADER_ID),
                  onNavClick: () => ops.notify("編集画面では、ページを移動しません。プレビューで確かめられます"),
                  onJump: (id) => document.getElementById(lpSectionAnchor(id))?.scrollIntoView({ behavior: "smooth", block: "start" }),
                }}
              />
            )}
            {pagesMode && hd.enabled && <div className="lp-header-spacer" data-style={hd.style} aria-hidden />}
            {doc.sections.length === 0 && (
              <div className="flex flex-col items-center gap-3 px-6 py-24 text-center font-sans">
                <p className="text-[14px] text-(--lp-muted)">セクションがありません</p>
                <button type="button" className="ab-mark btn-primary shadow-none! ring-1 ring-white/80" onClick={(e) => (e.stopPropagation(), ops.openAdd(0))}>
                  <PlusIcon className="size-3" />
                  セクションを追加
                </button>
              </div>
            )}
            {doc.sections.length > 0 && !full && <InsertSlot index={0} ops={ops} />}
            {doc.sections.map((s, i) => (
              <Fragment key={s.id}>
                <SectionFrame
                  section={s}
                  index={i}
                  count={doc.sections.length}
                  selected={s.id === selectedId}
                  ops={ops}
                  full={full}
                  samples={perSection.get(s.id) ?? 0}
                  card={parallax ? (s.id === windowId ? "first" : "rest") : undefined}
                  onDragHandle={de.startSectionDrag}
                >
                  <LpSectionView section={s} data={data} text={text} editing styled={doc.theme.style !== undefined} webfont={lpUsesWebFont(doc.theme)} rhythm={rhythm?.get(s.id)} />
                </SectionFrame>
                {!full && <InsertSlot index={i + 1} ops={ops} persist={s.id === selectedId} />}
              </Fragment>
            ))}
            {multi ? (
              <div className="relative" data-lp-card={parallax ? "footer" : undefined}>
                {siteFooter ? <LpSiteFooter content={siteFooter} /> : <p className="px-6 py-6 text-center font-sans text-[12px] text-(--lp-muted)/70">フッターに出す内容がありません</p>}
                {/* フッターは全ページ共通。ここでは直さず、ナビ・フッターの設定へ移る(下書きは先に保存する) */}
                <button
                  type="button"
                  className="absolute top-2 right-3 z-20 inline-flex min-h-11 items-center rounded-full bg-card px-3 font-sans text-[12px] text-foreground shadow-overlay hover:bg-hover"
                  onClick={(e) => (e.stopPropagation(), ops.openSite("footer"))}
                >
                  フッターは全ページ共通です・設定を開く
                </button>
              </div>
            ) : (
              <div className="relative" data-lp-card={parallax ? "footer" : undefined}>
                <LpFooter data={data} />
                {/* 店名・住所・電話がまだ無いとき、公開ページにはフッターが出ない。編集画面では、入れる場所を案内する */}
                {!lpFooterHasContent(data) && <p className="px-6 py-6 text-center font-sans text-[12px] text-(--lp-muted)/70">フッターは、「設定 → 店舗情報」に店名・住所・電話を入れると自動で出ます</p>}
                {lpFooterHasContent(data) && <span className="pointer-events-none absolute top-2 right-3 font-sans text-[11px] text-(--lp-muted)/70">フッター（店名・住所・電話は自動で入ります）</span>}
              </div>
            )}
            {/* 画面に固定する予約・連絡ボタン: 押すと設定を開く(ページの枠の下端・右端に重なる) */}
            <LpFixedCta
              mode={doc.fixedCta.mode}
              links={fixedCtaLinks(doc.fixedCta, data)}
              editing={{ selected: selectedId === FIXED_CTA_ID, onEdit: () => ops.select(FIXED_CTA_ID) }}
            />
          </LpRoot>
          {de.overlay}
          <RichToolbar wrapper={wrapper} pages={linkPages} notice={ops.notify} />
        </div>
        )}
        <p className="mt-3 text-center text-[12px] text-subtle">文字はクリックすると、その場で書き換えられます。変更は自動で下書きに保存されます。</p>
      </div>
    </div>
  );
}

function SectionFrame({
  section: s,
  index,
  count,
  selected,
  ops,
  full,
  samples,
  card,
  onDragHandle,
  children,
}: {
  section: LpSection;
  index: number;
  count: number;
  selected: boolean;
  ops: EditorOps;
  full: boolean;
  /** サンプルのまま残っている文章の数 */
  samples: number;
  /** パララックスのとき: first = 背景を見せる窓 / rest = カード */
  card?: "first" | "rest";
  /** 操作の帯の持ち手の pointerdown(ドラッグで並べ替える) */
  onDragHandle: (e: PointerEvent<HTMLElement>, sectionId: string) => void;
  children: React.ReactNode;
}) {
  const def = LP_SECTIONS[s.type];
  const variant = def.variants.find((v) => v.id === s.variant)?.label;
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  return (
    <div
      id={`lp-sec-${s.id}`}
      data-section-id={s.id}
      data-selected={selected || undefined}
      data-lp-card={card}
      data-lp-hidden={s.hidden ? "" : undefined}
      className="group/sec relative scroll-mt-4"
      onClick={(e) => {
        e.stopPropagation();
        if (!selected) ops.select(s.id);
      }}
    >
      <div className={s.hidden ? "opacity-35 saturate-50" : ""}>{children}</div>
      {/* 選択中・マウスを乗せたときの枠 */}
      {/* 白い線は、地が暗いセクションでも紺の枠が見えるように、すぐ内側に引く */}
      <div className={`ab-mark pointer-events-none absolute inset-0 z-20 ring-inset outline-white/90 ${selected ? "ring-2 ring-primary outline-1 -outline-offset-3" : "ring-primary/50 group-hover/sec:ring-1 group-hover/sec:outline-1 group-hover/sec:-outline-offset-2"}`} />
      <span
        className={`ab-mark pointer-events-none absolute top-2 left-2 z-20 items-center gap-1 rounded-full px-2.5 py-1 font-sans text-[11px] leading-none font-medium text-primary-foreground ring-1 ring-white/80 ${selected ? "flex bg-primary" : "hidden bg-primary/80 group-hover/sec:flex"}`}
      >
        {def.label}
        <span className="opacity-75">・{variant}</span>
        {s.hidden && <span className="ml-1 rounded-full bg-white/25 px-1.5">非表示</span>}
        {samples > 0 && (
          <span className="ml-1 rounded-full border border-[var(--tag-blue-border)] bg-[var(--tag-blue-bg)] px-1.5 py-0.5 text-[var(--tag-blue-text)]" data-testid="sample-tag">
            見本の文 {samples}
          </span>
        )}
      </span>
      {selected && (
        // 操作の帯: 背の高いセクションでも画面の上に見えているよう、枠の中で sticky にする(外の層は押せない・中の帯だけが押せる)。タッチ・狭い画面では 44px
        <div className="pointer-events-none absolute inset-y-0 right-2 z-30">
          <div
            className="pointer-events-auto sticky top-[calc(var(--lp-sticky-top,0px)+8px)] mt-2 ml-auto flex w-max items-center gap-0.5 rounded-full bg-card p-1 font-sans text-foreground shadow-overlay"
            onClick={(e) => e.stopPropagation()}
            data-lp-opsbar
          >
            <button
              type="button"
              className="inline-flex h-8 shrink-0 cursor-grab touch-none items-center gap-1 rounded-full px-2.5 text-[12px] text-soft transition-colors hover:bg-hover-strong hover:text-icon active:cursor-grabbing touch:h-11! touch:min-w-11!"
              title="ドラッグして動かす（キーボードは Enter で並べ替えモード）"
              aria-label="移動（ドラッグ。キーボードでは Enter で並べ替えモード）"
              data-lp-section-handle
              onPointerDown={(e) => {
                e.stopPropagation();
                onDragHandle(e, s.id);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.detail === 0) ops.reorder(true); // キーボード(Enter・Space)
              }}
            >
              <GripIcon />
              <span>移動</span>
            </button>
            <button type="button" className="btn-icon-ghost touch:size-11!" title="上へ" aria-label="上へ" disabled={index === 0} onClick={stop(() => ops.move(s.id, -1))}>
              <ChevronUp />
            </button>
            <button type="button" className="btn-icon-ghost touch:size-11!" title="下へ" aria-label="下へ" disabled={index === count - 1} onClick={stop(() => ops.move(s.id, 1))}>
              <ChevronDown />
            </button>
            <button type="button" className="btn-icon-ghost touch:size-11!" title="複製" aria-label="複製" disabled={full} onClick={stop(() => ops.duplicate(s.id))}>
              <CopyIcon />
            </button>
            <button type="button" className="btn-icon-ghost touch:size-11!" title={s.hidden ? "表示する" : "非表示にする"} aria-label={s.hidden ? "表示する" : "非表示にする"} onClick={stop(() => ops.setHidden(s.id, !s.hidden))}>
              {s.hidden ? <EyeIcon /> : <EyeOffIcon />}
            </button>
            <button type="button" className="btn-icon-ghost text-danger hover:text-danger touch:size-11!" title="削除" aria-label="削除" onClick={stop(() => ops.remove(s.id))}>
              <TrashIcon />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** セクションの境目に出る「ここに追加」 */
function InsertSlot({ index, ops, persist = false }: { index: number; ops: EditorOps; persist?: boolean }) {
  return (
    <div className="group/slot relative z-30 h-0" onClick={(e) => e.stopPropagation()}>
      {/* ホバーのない端末(タッチ)では、選んでいるセクションの直下だけ、いつも出す */}
      <div className={`absolute inset-x-0 -top-3 flex h-6 items-center justify-center opacity-0 transition-opacity duration-150 group-hover/slot:opacity-100 focus-within:opacity-100 ${persist ? "[@media(hover:none)]:opacity-100" : ""}`}>
        <span className="ab-mark absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-primary/70 ring-1 ring-white/80" aria-hidden />
        <button type="button" className="ab-mark relative flex items-center gap-1 rounded-full bg-primary px-3 py-1 font-sans text-[12px] leading-none text-primary-foreground ring-1 ring-white/80 touch:min-h-11" onClick={() => ops.openAdd(index)}>
          <PlusIcon className="size-3" />
          ここに追加
        </button>
      </div>
    </div>
  );
}
