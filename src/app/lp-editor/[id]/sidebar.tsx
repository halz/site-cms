"use client";

import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronUp, PlusIcon, TrashIcon } from "@/components/icons";
import { CopyIcon, EyeIcon, EyeOffIcon } from "@/components/lp/editor-icons";
import {
  REVIEW_COUNTS,
  REVIEW_POOL,
  INSTAGRAM_COUNTS,
  LP_FONTS,
  LP_HEADER_SHOWS,
  LP_LIST_MAX,
  LP_MAX_SECTIONS,
  LP_LAYOUT_IDS,
  LP_LAYOUTS,
  LP_MOTION_IDS,
  LP_MOTIONS,
  LP_PALETTE_IDS,
  LP_PALETTES,
  LP_SECTION_TYPES,
  LP_SECTIONS,
  type LpData,
  type LpDoc,
  type LpFontId,
  type LpSection,
  type LpSectionOf,
  type LpSectionType,
  newSection,
  parallaxBackdrop,
  upsertMember,
} from "@/lib/domain/lp";
import { setSectionProp, setTheme, setVariant } from "@/lib/domain/lp-edit";
import { yen } from "@/lib/domain/report";
import { minToHm } from "@/lib/domain/time";
import { MENU_CATEGORIES, MENU_CATEGORY_LABELS } from "@/lib/labels";
import { type AiInfo, AiPanel } from "./ai-panel";
import { HeaderPanel } from "./header-panel";
import { HistoryPanel } from "./history-panel";
import { BackdropCropper, ParallaxSettings } from "./parallax-settings";
import { ButtonField, GalleryField, ImageField, InstagramPicker, ListEditor, TextField, Toggle } from "./fields";
import { type Device, SectionThumb } from "./thumb";

export type EditorOps = {
  apply: (fn: (d: LpDoc) => LpDoc, key?: string | null) => void;
  select: (id: string | null, opts?: { scroll?: boolean }) => void;
  openAdd: (index: number) => void;
  closeAdd: () => void;
  insert: (type: LpSectionType) => void;
  move: (id: string, delta: number) => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
  setHidden: (id: string, hidden: boolean) => void;
};

export type Tab = "design" | "content" | "ai";

/** 「選んでいるもの」がヘッダーのときの目印(セクションの ID とは重ならない) */
export const HEADER_ID = "__header";

type Common = { doc: LpDoc; data: LpData; device: Device; pageId: number; ops: EditorOps };
/** AI の情報(LP の AI 編集が使えないときは null)と、ページ上で最後にクリックした文章の場所 */
type AiProps = { ai: AiInfo | null; focusedPart: { sectionId: string; path: string } | null; onAiApply: (next: LpSection) => void };

const variantLabel = (s: LpSection) => LP_SECTIONS[s.type].variants.find((v) => v.id === s.variant)?.label ?? "";

export function Sidebar(
  props: Common &
    AiProps & {
      selected: LpSection | null;
      /** ヘッダーの設定を開いている */
      headerOpen?: boolean;
      adding: number | null;
      tab: Tab;
      onTab: (t: Tab) => void;
      publicUrl: string;
      isPublished: boolean;
      history: { onRestore: (doc: LpDoc, when: string) => void; onClose: () => void } | null;
    },
) {
  if (props.history) return <HistoryPanel pageId={props.pageId} doc={props.doc} onRestore={props.history.onRestore} onClose={props.history.onClose} />;
  if (props.adding !== null) return <AddPanel {...props} index={props.adding} />;
  if (props.selected) return <SectionPanel {...props} section={props.selected} />;
  if (props.headerOpen)
    return (
      <div>
        <PanelHeader title="ヘッダー" onBack={() => props.ops.select(null)} backLabel="ページ全体に戻る" />
        <HeaderPanel doc={props.doc} data={props.data} ops={props.ops} pageId={props.pageId} />
      </div>
    );
  return <PagePanel {...props} />;
}

function PanelHeader({ title, onBack, backLabel, children }: { title: string; onBack?: () => void; backLabel?: string; children?: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex min-h-12 items-center gap-2 border-b border-border bg-card/95 px-3 py-2 backdrop-blur">
      {onBack && (
        <button type="button" className="btn-icon-ghost" onClick={onBack} aria-label={backLabel ?? "戻る"}>
          <ChevronLeft />
        </button>
      )}
      <h2 className="min-w-0 flex-1 truncate text-[14px] font-medium">{title}</h2>
      {children}
    </div>
  );
}

// ---- ページ全体(何も選んでいないとき) ----

function PagePanel({ doc, data, device, ops, pageId, publicUrl, isPublished }: Common & { publicUrl: string; isPublished: boolean }) {
  return (
    <div>
      <PanelHeader title="ページ全体" />
      <div className="space-y-6 p-4">
        <p className="text-[12px] leading-relaxed text-soft">左のページの部分（セクション）をクリックすると、その部分のデザインと内容を変えられます。文字はクリックすると、その場で書き換えられます。</p>

        <section className="space-y-2">
          <h3 className="section-title">配色</h3>
          <div className="grid grid-cols-1 gap-1.5">
            {LP_PALETTE_IDS.map((id) => {
              const p = LP_PALETTES[id];
              const active = doc.theme.palette === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => ops.apply((d) => setTheme(d, { palette: id }))}
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors ${active ? "border-primary bg-accent-soft ring-1 ring-primary" : "border-border hover:bg-hover"}`}
                >
                  <span className="flex -space-x-1.5">
                    {[p.bg, p.surface, p.accent].map((c, i) => (
                      <span key={i} className="size-5 rounded-full border border-black/10" style={{ background: c }} />
                    ))}
                  </span>
                  <span className="flex-1">{p.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="section-title">書体</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(LP_FONTS) as LpFontId[]).map((id) => {
              const active = doc.theme.font === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => ops.apply((d) => setTheme(d, { font: id }))}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${active ? "border-primary bg-accent-soft ring-1 ring-primary" : "border-border hover:bg-hover"}`}
                >
                  <span className="block text-[18px] leading-tight" style={{ fontFamily: LP_FONTS[id].stack }}>
                    髪から、毎日を
                  </span>
                  <span className="mt-1 block text-[12px] text-soft">{LP_FONTS[id].label}</span>
                </button>
              );
            })}
          </div>
        </section>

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
            <span className="text-[12px] text-subtle">{doc.header.enabled ? LP_HEADER_SHOWS[doc.header.show].label : "出さない"}</span>
          </button>
          <ol className="list">
            {doc.sections.map((s, i) => (
              <li key={s.id} className="flex items-center gap-1 py-1 pr-1 pl-3">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-[13px]" onClick={() => ops.select(s.id, { scroll: true })}>
                  <span className="w-4 text-right text-[11px] text-subtle tabular-nums">{i + 1}</span>
                  <span className={`truncate ${s.hidden ? "text-subtle line-through" : "font-medium"}`}>{LP_SECTIONS[s.type].label}</span>
                  <span className="truncate text-[12px] text-subtle">{variantLabel(s)}</span>
                </button>
                <button type="button" className="btn-icon-ghost" aria-label={`${LP_SECTIONS[s.type].label}を上へ`} disabled={i === 0} onClick={() => ops.move(s.id, -1)}>
                  <ChevronUp />
                </button>
                <button type="button" className="btn-icon-ghost" aria-label={`${LP_SECTIONS[s.type].label}を下へ`} disabled={i === doc.sections.length - 1} onClick={() => ops.move(s.id, 1)}>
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
            <Link href={`/lp/${pageId}`} className="text-foreground underline">
              LP の基本の設定
            </Link>{" "}
            で変えられます。
          </p>
          <p>
            メニュー・料金、住所・電話・営業時間は「設定」の内容が自動で入ります（{data.menus.length} 件のメニュー）。表示は{device === "sp" ? "スマホ" : "PC"}の幅です。
          </p>
        </section>
      </div>
    </div>
  );
}

// ---- セクションを選んでいるとき ----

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
        <button type="button" className="btn-icon-ghost" aria-label="上へ" title="上へ" disabled={i <= 0} onClick={() => ops.move(s.id, -1)}>
          <ChevronUp />
        </button>
        <button type="button" className="btn-icon-ghost" aria-label="下へ" title="下へ" disabled={i >= doc.sections.length - 1} onClick={() => ops.move(s.id, 1)}>
          <ChevronDown />
        </button>
        <button type="button" className="btn-ghost" disabled={doc.sections.length >= LP_MAX_SECTIONS} onClick={() => ops.duplicate(s.id)}>
          <CopyIcon />
          複製
        </button>
        <button type="button" className="btn-ghost" onClick={() => ops.setHidden(s.id, !s.hidden)}>
          {s.hidden ? <EyeIcon /> : <EyeOffIcon />}
          {s.hidden ? "表示する" : "非表示"}
        </button>
        <button type="button" className="btn-ghost ml-auto text-danger hover:text-danger" onClick={() => ops.remove(s.id)}>
          <TrashIcon />
          削除
        </button>
      </div>
    </div>
  );
}

/** セクションの種類ごとの「内容」 */
function ContentFields({ doc, section, data, ops, pageId }: { doc: LpDoc; section: LpSection; data: LpData; ops: EditorOps; pageId: number }) {
  // 文字の入力は、続けて打った分を「元に戻す」1 回にまとめる(key)。切り替え・選択は毎回 1 回
  const set = (path: string, v: unknown, typing = true) => ops.apply((d) => setSectionProp(d, section.id, path, v), typing ? `${section.id}:${path}` : null);
  const image = (hint: string) => {
    const s = section as LpSectionOf<"hero"> | LpSectionOf<"concept"> | LpSectionOf<"campaign">;
    return <ImageField pageId={pageId} value={s.props.image} onChange={(url) => set("image", url, false)} hint={hint} />;
  };

  switch (section.type) {
    case "hero": {
      const p = section.props;
      const imageHint = { center: "写真は文字の後ろに薄く敷かれます。", split: "写真は右側（スマホでは下）に出ます。", photo: "写真を画面いっぱいに出し、白い文字を重ねます。明るすぎない写真がおすすめです。" }[section.variant] ?? "";
      return (
        <div className="space-y-4">
          <TextField label="小見出し" value={p.eyebrow} maxLength={60} onChange={(v) => set("eyebrow", v)} placeholder="例: HAIR SALON" />
          <TextField label="キャッチコピー" value={p.title} multiline rows={2} maxLength={120} onChange={(v) => set("title", v)} />
          <TextField label="説明文" value={p.lead} multiline rows={4} maxLength={400} onChange={(v) => set("lead", v)} />
          <ButtonField value={p.button} data={data} onChange={(k, v) => set(`button.${k}`, v, k !== "kind")} />
          {image(imageHint)}
          {/* パララックスで、この写真がページの背景になっているとき: 背景としての位置・大きさ(ページ全体の「レイアウト」と同じ) */}
          {doc.theme.layout === "parallax" && p.image && parallaxBackdrop(doc.sections) === p.image && doc.sections.find((x) => !x.hidden)?.id === section.id && (
            <div className="space-y-2 rounded-lg border border-border p-3" data-hero-backdrop>
              <h4 className="text-[13px] font-medium">パララックスの背景としての位置と大きさ</h4>
              <BackdropCropper src={p.image} value={doc.theme.parallax} ops={ops} />
              <p className="text-[12px] leading-relaxed text-soft">カードの透過度は、ページ全体の「レイアウト」で変えられます。</p>
            </div>
          )}
        </div>
      );
    }
    case "concept": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="本文" value={p.body} multiline rows={7} maxLength={2000} onChange={(v) => set("body", v)} />
          {section.variant === "photo" ? (
            image("写真は文章の横（スマホでは上）に出ます。")
          ) : (
            <div className="rounded-lg border border-dashed border-border p-3 text-[12px] leading-relaxed text-soft">
              写真を載せるには、デザインを「写真付き」にしてください。
              <button type="button" className="btn-secondary mt-2" onClick={() => ops.apply((d) => setVariant(d, section.id, "photo"))}>
                「写真付き」にする
              </button>
            </div>
          )}
        </div>
      );
    }
    case "menu": {
      const p = section.props;
      const groups = MENU_CATEGORIES.map((c) => ({ c, items: data.menus.filter((m) => m.category === c) })).concat([
        { c: "other" as const, items: data.menus.filter((m) => !(MENU_CATEGORIES as readonly string[]).includes(m.category)) },
      ]);
      const toggleMenu = (id: number, show: boolean) => set("hiddenMenuIds", show ? p.hiddenMenuIds.filter((x) => x !== id) : [...p.hiddenMenuIds, id], false);
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
          <TextField label="注記（任意）" value={p.note} multiline rows={2} maxLength={400} onChange={(v) => set("note", v)} />
          <Toggle label="所要時間を表示する" checked={p.showDuration} onChange={(v) => set("showDuration", v, false)} />
          <fieldset className="space-y-2 rounded-lg border border-border p-3">
            <legend className="px-1 text-[12px] text-soft">載せるメニュー</legend>
            {data.menus.length === 0 && <p className="text-[12px] text-subtle">メニューがありません。</p>}
            {groups
              .filter((g) => g.items.length)
              .map((g, gi) => (
                <div key={`${g.c}-${gi}`} className="space-y-1">
                  <p className="text-[11px] font-medium tracking-wide text-subtle">{MENU_CATEGORY_LABELS[g.c] ?? g.c}</p>
                  {g.items.map((m) => (
                    <label key={m.id} className="flex items-center gap-2 text-[13px]">
                      <input type="checkbox" checked={!p.hiddenMenuIds.includes(m.id)} onChange={(e) => toggleMenu(m.id, e.target.checked)} className="size-4 accent-[var(--accent)]" />
                      <span className="min-w-0 flex-1 truncate">{m.name}</span>
                      <span className="text-[12px] text-subtle tabular-nums">{yen(m.price)}</span>
                    </label>
                  ))}
                </div>
              ))}
            <p className="pt-1 text-[12px] leading-relaxed text-soft">
              名前・料金・説明は{" "}
              <Link href="/settings/menus" target="_blank" className="text-foreground underline">
                設定 → メニュー・料金
              </Link>{" "}
              の内容がそのまま出ます（変えると LP にも反映されます）。
            </p>
          </fieldset>
        </div>
      );
    }
    case "access": {
      const p = section.props;
      const { shop } = data;
      const rows = [
        ["住所", shop.address.trim() || "（未設定）"],
        ["電話", shop.phone.trim() || "（未設定）"],
        ["営業時間", `${minToHm(shop.openMin)}〜${minToHm(shop.closeMin)}`],
      ];
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="補足（任意）" value={p.note} multiline rows={3} maxLength={400} onChange={(v) => set("note", v)} placeholder="例: 駅から徒歩 3 分。駐車場はありません。" />
          <Toggle label="営業時間・定休日を表示する" checked={p.showHours} onChange={(v) => set("showHours", v, false)} />
          <Toggle
            label="Google マップの地図を表示する"
            checked={p.showMap}
            onChange={(v) => set("showMap", v, false)}
            hint={
              !data.map.embedUrl && !data.map.directionsUrl
                ? "住所を設定すると、地図と「経路を見る」が出ます。"
                : !data.map.embedUrl
                  ? "地図の埋め込みは提供側の設定がまだのため、「経路を見る」のリンクだけが出ます。"
                  : "編集画面では地図の代わりに目印を出します。プレビュー・公開ページで本物の地図が出ます。"
            }
          />
          <div className="space-y-1.5 rounded-lg border border-border p-3 text-[12px]">
            {rows.map(([k, v]) => (
              <p key={k} className="flex gap-3">
                <span className="w-14 shrink-0 text-subtle">{k}</span>
                <span className="min-w-0 break-words">{v}</span>
              </p>
            ))}
            <p className="pt-1 leading-relaxed text-soft">
              <Link href="/settings" target="_blank" className="text-foreground underline">
                設定 → 店舗・営業時間
              </Link>{" "}
              の内容がそのまま出ます。地図の場所は{" "}
              <Link href="/settings/google" target="_blank" className="text-foreground underline">
                設定 → Google 連携
              </Link>{" "}
              で選べます。
            </p>
          </div>
        </div>
      );
    }
    case "cta": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} multiline rows={2} maxLength={120} onChange={(v) => set("heading", v)} />
          <TextField label="説明文" value={p.body} multiline rows={3} maxLength={400} onChange={(v) => set("body", v)} />
          <ButtonField value={p.button} data={data} onChange={(k, v) => set(`button.${k}`, v, k !== "kind")} />
        </div>
      );
    }
    case "reasons": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
          <ListEditor
            items={p.items}
            max={LP_LIST_MAX.reasons}
            itemLabel={(i) => `理由 ${i + 1}`}
            addLabel="理由を追加"
            fields={[
              { key: "title", label: "見出し", maxLength: 60 },
              { key: "body", label: "説明", multiline: true, rows: 3, maxLength: 400 },
            ]}
            newItem={() => ({ title: "", body: "" })}
            onText={(i, k, v) => set(`items.${i}.${k}`, v)}
            onItems={(items) => set("items", items, false)}
          />
        </div>
      );
    }
    case "staff": {
      const p = section.props;
      const member = (id: number) => p.members.find((m) => m.staffId === id);
      const patch = (id: number, x: Parameters<typeof upsertMember>[2], typing = false) =>
        ops.apply((d) => setSectionProp(d, section.id, "members", upsertMember(p, id, x)), typing ? `${section.id}:members.${id}` : null);
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
          {data.staff.length === 0 && <p className="text-[12px] text-subtle">スタッフが登録されていません。</p>}
          {data.staff.map((st) => {
            const m = member(st.id);
            return (
              <fieldset key={st.id} className="space-y-2.5 rounded-lg border border-border p-3">
                <div className="flex items-center gap-2">
                  <legend className="flex-1 text-[13px] font-medium">
                    {st.name}
                    {st.role && <span className="ml-2 text-[12px] font-normal text-subtle">{st.role}</span>}
                  </legend>
                  <Toggle label="表示する" checked={!m?.hidden} onChange={(v) => patch(st.id, { hidden: !v })} />
                </div>
                {!m?.hidden && (
                  <>
                    {st.instagram && <p className="text-[12px] text-soft">Instagram: @{st.instagram}</p>}
                    <ImageField compact pageId={pageId} value={m?.photo ?? null} onChange={(url) => patch(st.id, { photo: url })} />
                    <TextField label="紹介文（任意）" value={m?.bio ?? ""} multiline rows={3} maxLength={400} onChange={(v) => patch(st.id, { bio: v }, true)} />
                  </>
                )}
              </fieldset>
            );
          })}
          <p className="text-[12px] leading-relaxed text-soft">
            名前・役職・並び順は{" "}
            <Link href="/settings/staff" target="_blank" className="text-foreground underline">
              設定 → スタッフ
            </Link>{" "}
            の内容がそのまま出ます。スタッフの Instagram は{" "}
            <Link href="/settings/instagram" target="_blank" className="text-foreground underline">
              設定 → Instagram 連携
            </Link>{" "}
            で入れられます。
          </p>
        </div>
      );
    }
    case "gallery": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
          <GalleryField pageId={pageId} images={p.images} max={LP_LIST_MAX.gallery} onCaption={(i, v) => set(`images.${i}.caption`, v)} onImages={(images) => set("images", images, false)} />
          <InstagramPicker
            posts={data.instagram?.posts ?? []}
            current={p.images.map((im) => im.src)}
            room={LP_LIST_MAX.gallery - p.images.length}
            onAdd={(items) => set("images", [...p.images, ...items], false)}
          />
        </div>
      );
    }
    case "reviews": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <SocialStatus kind="reviews" data={data} />
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-[12px] text-soft">並べる数</legend>
            <div className="flex gap-1.5">
              {REVIEW_COUNTS.map((n) => (
                <button key={n} type="button" aria-pressed={p.count === n} onClick={() => set("count", n, false)} className={`h-9 flex-1 rounded-lg border text-[13px] ${p.count === n ? "border-primary bg-primary/10 font-medium" : "border-border"}`}>
                  {n} 件
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-[12px] text-soft">並べ方</legend>
            {(
              [
                ["rating", "評価の高い順", `新しい口コミ ${REVIEW_POOL} 件の中から、星の多い順に並べます。`],
                ["recent", "新しい順", "届いた順に並べます。"],
              ] as const
            ).map(([v, label, hint]) => (
              <label key={v} className="flex items-start gap-2 text-[13px]">
                <input type="radio" name={`sort-${section.id}`} checked={p.sort === v} onChange={() => set("sort", v, false)} className="mt-0.5 size-4 accent-[var(--accent)]" />
                <span>
                  {label}
                  <span className="block text-[12px] text-soft">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Toggle label="平均の評価と件数を出す" checked={p.showSummary} onChange={(v) => set("showSummary", v, false)} hint="評価の高い順に並べるときは、全体の評価も一緒に出すと、見る人に公平です。" />
          <Toggle label="投稿者の名前を出す" checked={p.showNames} onChange={(v) => set("showNames", v, false)} hint="出さないときは「Google のユーザー」と表示します。" />
          <TextField label="Google へのリンクの文字" value={p.linkLabel} maxLength={40} onChange={(v) => set("linkLabel", v)} hint="空にするとリンクを出しません。" />
          <p className="text-[12px] leading-relaxed text-soft">口コミの本文はそのまま出します（AI でも書き換えません）。新しい口コミは毎朝取り込まれます。</p>
        </div>
      );
    }
    case "map": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <SocialStatus kind="map" data={data} />
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="補足（任意）" value={p.note} multiline rows={3} maxLength={400} onChange={(v) => set("note", v)} placeholder="例: 渋谷駅から徒歩 5 分。1 階にカフェがあるビルの 2 階です。" />
          <Toggle label="住所を表示する" checked={p.showAddress} onChange={(v) => set("showAddress", v, false)} />
          <TextField label="経路のボタンの文字" value={p.directionsLabel} maxLength={40} onChange={(v) => set("directionsLabel", v)} hint="空にすると経路のボタンを出しません。" />
        </div>
      );
    }
    case "instagram": {
      const p = section.props;
      const ig = data.instagram;
      return (
        <div className="space-y-4">
          <div className={`rounded-lg border p-3 text-[12px] leading-relaxed ${ig ? "border-border text-soft" : "border-[var(--tag-orange-border)] bg-[var(--tag-orange-bg)] text-[var(--tag-orange-text)]"}`}>
            {ig?.connected ? (
              <>
                @{ig.username} の新しい投稿を {Math.min(p.count, ig.posts.length)} 件表示しています。新しく投稿すると、1 時間ほどで自動で入れ替わります。
              </>
            ) : ig ? (
              <>@{ig.username} へのフォローのボタンだけを出しています。投稿を並べるには Instagram を接続してください。</>
            ) : (
              <>Instagram のアカウントが未設定です。アカウント名を入れるか接続するまで、公開ページにはこのセクションは出ません。</>
            )}{" "}
            <Link href="/settings/instagram" target="_blank" className="text-foreground underline">
              設定 → Instagram 連携
            </Link>
          </div>
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <TextField label="説明文（任意）" value={p.lead} multiline rows={2} maxLength={400} onChange={(v) => set("lead", v)} />
          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-[12px] text-soft">並べる数</legend>
            <div className="flex gap-1.5">
              {INSTAGRAM_COUNTS.map((n) => (
                <button key={n} type="button" aria-pressed={p.count === n} onClick={() => set("count", n, false)} className={`h-9 flex-1 rounded-lg border text-[13px] ${p.count === n ? "border-primary bg-primary/10 font-medium" : "border-border"}`}>
                  {n} 件
                </button>
              ))}
            </div>
          </fieldset>
          <Toggle label="Instagram へのボタンを出す" checked={p.showButton} onChange={(v) => set("showButton", v, false)} />
          {p.showButton && <TextField label="ボタンの文字" value={p.buttonLabel} maxLength={40} onChange={(v) => set("buttonLabel", v)} />}
        </div>
      );
    }
    case "voices": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <p className="banner-warning text-[12px]">実際にいただいたご感想を、ご本人の了承を得て載せてください。作った声や、内容を変えた声は載せないでください。</p>
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <ListEditor
            items={p.items}
            max={LP_LIST_MAX.voices}
            itemLabel={(i) => `お客様の声 ${i + 1}`}
            addLabel="お客様の声を追加"
            fields={[
              { key: "text", label: "ご感想", multiline: true, rows: 4, maxLength: 600 },
              { key: "name", label: "お名前（例: K 様）", maxLength: 40 },
              { key: "attribute", label: "年代・メニュー（任意。例: 30代・カラー）", maxLength: 40 },
            ]}
            newItem={() => ({ text: "", name: "", attribute: "" })}
            onText={(i, k, v) => set(`items.${i}.${k}`, v)}
            onItems={(items) => set("items", items, false)}
          />
          <TextField label="注記" value={p.note} maxLength={200} onChange={(v) => set("note", v)} />
        </div>
      );
    }
    case "campaign": {
      const p = section.props;
      const togglePromo = (id: number, show: boolean) => set("hiddenPromotionIds", show ? p.hiddenPromotionIds.filter((x) => x !== id) : [...p.hiddenPromotionIds, id], false);
      return (
        <div className="space-y-4">
          <TextField label="小見出し" value={p.eyebrow} maxLength={60} onChange={(v) => set("eyebrow", v)} placeholder="例: CAMPAIGN" />
          <TextField label="タイトル" value={p.title} multiline rows={2} maxLength={120} onChange={(v) => set("title", v)} />
          <TextField label="期間（任意）" value={p.period} maxLength={80} onChange={(v) => set("period", v)} placeholder="例: 3月31日（火）まで" />
          <TextField label="説明文（任意）" value={p.body} multiline rows={4} maxLength={600} onChange={(v) => set("body", v)} />
          <ButtonField value={p.button} data={data} onChange={(k, v) => set(`button.${k}`, v, k !== "kind")} />
          {section.variant === "image" ? (
            image("写真は文章の横（スマホでは上）に出ます。")
          ) : (
            <p className="text-[12px] text-soft">写真を載せるには、デザインを「写真と並べる」にしてください。</p>
          )}
          <fieldset className="space-y-2 rounded-lg border border-border p-3">
            <legend className="px-1 text-[12px] text-soft">プロモーション（セット価格）</legend>
            <Toggle label="いま使えるプロモーションを自動で表示する" checked={p.showPromotions} onChange={(v) => set("showPromotions", v, false)} />
            {p.showPromotions &&
              data.promotions.map((x) => (
                <label key={x.id} className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={!p.hiddenPromotionIds.includes(x.id)} onChange={(e) => togglePromo(x.id, e.target.checked)} className="size-4 accent-[var(--accent)]" />
                  <span className="min-w-0 flex-1 truncate">{x.name}</span>
                  <span className="text-[12px] text-subtle tabular-nums">{yen(x.setPrice)}</span>
                </label>
              ))}
            {p.showPromotions && !data.promotions.length && <p className="text-[12px] text-subtle">いま使えるプロモーションはありません。</p>}
            <p className="pt-1 text-[12px] leading-relaxed text-soft">
              停止中・期間外のものは出ません。内容は{" "}
              <Link href="/promotions" target="_blank" className="text-foreground underline">
                プロモーション
              </Link>{" "}
              で変えられます。
            </p>
          </fieldset>
        </div>
      );
    }
    case "faq": {
      const p = section.props;
      return (
        <div className="space-y-4">
          <TextField label="見出し" value={p.heading} maxLength={80} onChange={(v) => set("heading", v)} />
          <ListEditor
            items={p.items}
            max={LP_LIST_MAX.faq}
            itemLabel={(i) => `質問 ${i + 1}`}
            addLabel="質問を追加"
            fields={[
              { key: "q", label: "質問", maxLength: 200 },
              { key: "a", label: "答え", multiline: true, rows: 3, maxLength: 1000 },
            ]}
            newItem={() => ({ q: "", a: "" })}
            onText={(i, k, v) => set(`items.${i}.${k}`, v)}
            onItems={(items) => set("items", items, false)}
          />
        </div>
      );
    }
  }
}

// ---- セクションを追加 ----

/** 追加パネルの並び: Instagram・Google の情報を先にまとめて出す */
const SOCIAL_TYPES: LpSectionType[] = ["instagram", "reviews", "map"];
const ADD_GROUPS: { title: string; note?: string; types: LpSectionType[] }[] = [
  { title: "Instagram・Google の情報", note: "Instagram の新しい投稿、Google の口コミ、Google マップの地図が自動で入ります。ボタンの行き先にも選べます。", types: SOCIAL_TYPES },
  { title: "そのほかのセクション", types: LP_SECTION_TYPES.filter((t) => !SOCIAL_TYPES.includes(t)) },
];

/** Instagram・Google の接続の状態(セクションの追加・内容の欄に出す) */
function SocialStatus({ kind, data, compact = false }: { kind: "instagram" | "map" | "reviews"; data: LpData; compact?: boolean }) {
  const ig = data.instagram;
  const g = data.googleReviews;
  const ok = kind === "instagram" ? Boolean(ig) : kind === "reviews" ? Boolean(g?.items.length) : Boolean(data.map.embedUrl || data.map.directionsUrl);
  const text =
    kind === "reviews"
      ? g
        ? g.items.length
          ? `本文のある口コミ ${g.items.length} 件から並べます${g.average != null ? `（平均 ★${g.average.toFixed(1)}）` : ""}`
          : "本文のある口コミがまだありません"
        : "Google ビジネスプロフィールが未接続です（提供側の Google の承認が必要）"
      : kind === "instagram"
      ? ig?.connected
        ? `@${ig.username} の投稿 ${ig.posts.length} 件を使えます`
        : ig
          ? `@${ig.username} へのリンク・フォローのボタンを使えます（投稿を並べるには接続が必要）`
          : "Instagram が未設定です。アカウント名を入れるか接続すると使えます"
      : data.map.embedUrl
        ? "お店の地図と経路のボタンを使えます"
        : data.map.directionsUrl
          ? "経路のボタンを使えます（地図の埋め込みは提供側の設定がまだです）"
          : "住所が未設定です（設定 → 店舗・営業時間）";
  return (
    <p className={`flex items-start gap-1.5 text-[12px] leading-relaxed ${ok ? "text-success" : "text-warning"} ${compact ? "mt-0.5" : ""}`}>
      <span aria-hidden>{ok ? "●" : "○"}</span>
      <span>
        {text}
        {!ok && kind !== "map" && (
          <>
            {" "}
            <Link href={kind === "instagram" ? "/settings/instagram" : "/settings/google"} target="_blank" className="text-foreground underline">
              {kind === "instagram" ? "設定 → Instagram 連携" : "設定 → Google 連携"}
            </Link>
          </>
        )}
      </span>
    </p>
  );
}

function AddPanel({ doc, data, device, ops, index }: Common & { index: number }) {
  const full = doc.sections.length >= LP_MAX_SECTIONS;
  const where = index >= doc.sections.length ? "ページの最後" : index === 0 ? "ページの最初" : `${index} 番目と ${index + 1} 番目の間`;
  return (
    <div>
      <PanelHeader title="セクションを追加" onBack={ops.closeAdd} backLabel="追加をやめる" />
      <div className="space-y-4 p-4">
        <p className="text-[12px] leading-relaxed text-soft">{full ? `セクションは ${LP_MAX_SECTIONS} 個までです。` : `選んだものを${where}に入れます。デザインはあとから変えられます。`}</p>
        {ADD_GROUPS.map((g) => (
          <section key={g.title} className="space-y-3" aria-label={g.title}>
            <h3 className="text-[12px] font-medium tracking-wide text-soft">{g.title}</h3>
            {g.note && <p className="-mt-1.5 text-[12px] leading-relaxed text-subtle">{g.note}</p>}
            {g.types.map((t) => (
              <div key={t} className={full ? "pointer-events-none opacity-50" : ""}>
                <SectionThumb section={newSection(t, `add-${t}`) as LpSection} data={data} theme={doc.theme} device={device} label={LP_SECTIONS[t].label} onClick={() => ops.insert(t)} />
                <p className="mt-0.5 text-[12px] leading-relaxed text-subtle">{LP_SECTIONS[t].description}</p>
                {(t === "instagram" || t === "map" || t === "reviews") && <SocialStatus kind={t} data={data} compact />}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
