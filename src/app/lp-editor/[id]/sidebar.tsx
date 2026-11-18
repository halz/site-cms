"use client";

import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronUp, PlusIcon, TrashIcon } from "@/components/icons";
import { CopyIcon, EyeIcon, EyeOffIcon } from "@/components/lp/editor-icons";
import {
  LP_FONTS,
  LP_MAX_SECTIONS,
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
} from "@/lib/domain/lp";
import { setSectionProp, setTheme, setVariant } from "@/lib/domain/lp-edit";
import { yen } from "@/lib/domain/report";
import { minToHm } from "@/lib/domain/time";
import { MENU_CATEGORIES, MENU_CATEGORY_LABELS } from "@/lib/labels";
import { type AiInfo, AiPanel } from "./ai-panel";
import { ButtonField, ImageField, TextField, Toggle } from "./fields";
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

type Common = { doc: LpDoc; data: LpData; device: Device; pageId: number; ops: EditorOps };
/** AI の情報(LP の AI 編集が使えないときは null)と、ページ上で最後にクリックした文章の場所 */
type AiProps = { ai: AiInfo | null; focusedPart: { sectionId: string; path: string } | null; onAiApply: (next: LpSection) => void };

const variantLabel = (s: LpSection) => LP_SECTIONS[s.type].variants.find((v) => v.id === s.variant)?.label ?? "";

export function Sidebar(props: Common & AiProps & { selected: LpSection | null; adding: number | null; tab: Tab; onTab: (t: Tab) => void; publicUrl: string; isPublished: boolean }) {
  if (props.adding !== null) return <AddPanel {...props} index={props.adding} />;
  if (props.selected) return <SectionPanel {...props} section={props.selected} />;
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
          <h3 className="section-title">ページの構成</h3>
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
          <ContentFields section={s} data={data} ops={ops} pageId={pageId} />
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
function ContentFields({ section, data, ops, pageId }: { section: LpSection; data: LpData; ops: EditorOps; pageId: number }) {
  // 文字の入力は、続けて打った分を「元に戻す」1 回にまとめる(key)。切り替え・選択は毎回 1 回
  const set = (path: string, v: unknown, typing = true) => ops.apply((d) => setSectionProp(d, section.id, path, v), typing ? `${section.id}:${path}` : null);
  const image = (hint: string) => {
    const s = section as LpSectionOf<"hero"> | LpSectionOf<"concept">;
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
              の内容がそのまま出ます。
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
  }
}

// ---- セクションを追加 ----

function AddPanel({ doc, data, device, ops, index }: Common & { index: number }) {
  const full = doc.sections.length >= LP_MAX_SECTIONS;
  const where = index >= doc.sections.length ? "ページの最後" : index === 0 ? "ページの最初" : `${index} 番目と ${index + 1} 番目の間`;
  return (
    <div>
      <PanelHeader title="セクションを追加" onBack={ops.closeAdd} backLabel="追加をやめる" />
      <div className="space-y-4 p-4">
        <p className="text-[12px] leading-relaxed text-soft">{full ? `セクションは ${LP_MAX_SECTIONS} 個までです。` : `選んだものを${where}に入れます。デザインはあとから変えられます。`}</p>
        {LP_SECTION_TYPES.map((t) => (
          <div key={t} className={full ? "pointer-events-none opacity-50" : ""}>
            <SectionThumb section={newSection(t, `add-${t}`) as LpSection} data={data} theme={doc.theme} device={device} label={LP_SECTIONS[t].label} onClick={() => ops.insert(t)} />
            <p className="mt-0.5 text-[12px] leading-relaxed text-subtle">{LP_SECTIONS[t].description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
