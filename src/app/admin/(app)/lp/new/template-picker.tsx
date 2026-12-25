"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { PageHeader } from "@/lp/host/ui";
import type { LpData } from "@/lp/core/doc";
import { LP_TEMPLATE_INDUSTRIES, type LpTemplate } from "@/lp/templates";
import { CreateDialog, type CreateContext } from "./create-dialog";
import { FOCUS_RING } from "@/lp/editor/modal";
import { PaletteDots, TemplateCard } from "./template-card";
import { PreviewDialog } from "./preview-dialog";

type Filter = string;
type IndustryDef = { id: string; label: string };
type Open = { kind: "preview"; id: string } | { kind: "create"; id: string | null; from: "preview" | "page" } | null;

/**
 * A. 見本を選ぶ画面。業種のチップで絞り込み、カードを選ぶ(選んでも何も作られない)。
 * 「これで作る」で名前と URL 名のダイアログへ。選択は URL(?industry=&template=)に残す
 */
export function TemplatePicker({
  templates,
  data,
  initialIndustry,
  initialTemplate,
  priorityIndustry,
  notice,
  ctx,
  pageKindsHref = null,
  industries: industryDefs = LP_TEMPLATE_INDUSTRIES,
}: {
  templates: readonly LpTemplate[];
  data: LpData;
  initialIndustry: Filter;
  initialTemplate: string | null;
  /** サイトの業種に合う業種(「すべて」のとき先頭に出す) */
  priorityIndustry: string | null;
  /** URL の見本が無くなっていた */
  notice: boolean;
  ctx: CreateContext;
  /** ページがすでにあるとき: ページの種類を選ぶ画面へのリンク(右上に出す) */
  pageKindsHref?: string | null;
  /** 業種の一覧(既定は製品の業種。見本の件数を変えて確かめるテストが差し替える) */
  industries?: readonly IndustryDef[];
}) {
  const [filter, setFilter] = useState<Filter>(initialIndustry);
  const [selected, setSelected] = useState<string | null>(initialTemplate);
  const [open, setOpen] = useState<Open>(null);
  const trigger = useRef<HTMLElement | null>(null);

  // 見本のある業種(定義の順。サイトの業種に合うものを先頭へ)
  const industries = useMemo(() => {
    const present = industryDefs.filter((i) => templates.some((t) => t.industry === i.id));
    return [...present].sort((a, b) => Number(b.id === priorityIndustry) - Number(a.id === priorityIndustry));
  }, [templates, priorityIndustry, industryDefs]);
  const activeFilter: Filter = filter === "all" || industries.some((i) => i.id === filter) ? filter : "all";
  const visible = useMemo(() => (activeFilter === "all" ? industries.flatMap((i) => templates.filter((t) => t.industry === i.id)) : templates.filter((t) => t.industry === activeFilter)), [activeFilter, industries, templates]);
  const current = templates.find((t) => t.id === selected) ?? null;

  const sync = (nextFilter: Filter, nextTemplate: string | null) => {
    const q = new URLSearchParams();
    // ページがすでにあるときは、見本の選択にいることを URL に残す(再読み込みで、ページの種類の画面へ戻らないように)
    if (pageKindsHref) q.set("mode", "template");
    // 「すべて」も残す(無いと、再読み込みでサイトの業種の絞り込みへ戻る)
    q.set("industry", nextFilter);
    if (nextTemplate) q.set("template", nextTemplate);
    window.history.replaceState(null, "", `?${q}`);
  };
  const choose = (id: string | null) => {
    setSelected(id);
    sync(activeFilter, id);
  };
  const pickFilter = (f: Filter) => {
    setFilter(f);
    // 絞り込みから外れた見本の選択は外す(見えないものを選んだままにしない)
    const keep = selected && (f === "all" || templates.find((t) => t.id === selected)?.industry === f) ? selected : null;
    setSelected(keep);
    sync(f, keep);
  };
  const openFrom = (el: HTMLElement | null, o: Open) => {
    trigger.current = el;
    setOpen(o);
  };

  const previewIndex = open?.kind === "preview" ? visible.findIndex((t) => t.id === open.id) : -1;
  const createTemplate = open?.kind === "create" && open.id ? (templates.find((t) => t.id === open.id) ?? null) : null;

  const card = (t: LpTemplate) => (
    <TemplateCard key={t.id} template={t} data={data} selected={selected === t.id} onSelect={() => choose(t.id)} onPreview={(el) => (choose(t.id), openFrom(el, { kind: "preview", id: t.id }))} />
  );
  const grid = (list: readonly LpTemplate[], labelledBy?: string) => (
    <ul aria-labelledby={labelledBy} className="grid grid-cols-1 items-stretch gap-3 @min-[600px]:grid-cols-2 @min-[600px]:gap-4 @min-[960px]:grid-cols-3 @min-[960px]:gap-5">
      {list.map(card)}
    </ul>
  );

  return (
    <div className="mx-auto max-w-[1120px] @container">
      <PageHeader
        title="ページを作成"
        back="/admin/lp"
        action={
          pageKindsHref && (
            <Link href={pageKindsHref} className={`inline-flex min-h-11 items-center text-[13px] text-soft underline hover:text-foreground ${FOCUS_RING}`}>
              ページの種類から作る
            </Link>
          )
        }
      />
      <p className="mb-4 text-[14px] text-soft">お店に近いものを選んでください。文章・色・並びが入った状態から始められます。あとから全部書き換えられます。</p>

      {notice && (
        <p role="status" className="banner-warning mb-4">
          その見本は使えなくなりました。ほかのものを選んでください
        </p>
      )}

      {industries.length > 1 && (
        <div className="mb-5">
          <p className="mb-1.5 text-[12px] text-soft" id="industry-label">
            業種
          </p>
          <div role="radiogroup" aria-labelledby="industry-label" aria-label="業種で絞り込む" className="flex flex-wrap gap-2">
            {([{ id: "all", label: "すべて", n: templates.length }, ...industries.map((i) => ({ id: i.id, label: i.label, n: templates.filter((t) => t.industry === i.id).length }))] as { id: Filter; label: string; n: number }[]).map((c) => {
              const on = activeFilter === c.id;
              return (
                <label key={c.id} className="cursor-pointer">
                  <input type="radio" name="industry" value={c.id} checked={on} onChange={() => pickFilter(c.id)} className="peer sr-only" />
                  <span
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[14px] font-medium peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid ${
                      on ? "border-primary bg-accent-soft text-accent shadow-[inset_0_0_0_1px_var(--primary)]" : "border-line-strong bg-secondary text-foreground hover:bg-hover"
                    }`}
                  >
                    {c.label}
                    <span className="text-[12px] font-normal text-soft tabular-nums">{c.n}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-6" data-testid="template-list" data-count={visible.length}>
        {activeFilter === "all" && industries.length > 1
          ? industries.map((i) => {
              const list = templates.filter((t) => t.industry === i.id);
              return (
                <section key={i.id} aria-labelledby={`h-${i.id}`}>
                  <h3 id={`h-${i.id}`} className="mb-2 text-[14px] font-semibold">
                    {i.label} <span className="font-normal text-soft tabular-nums">{list.length}</span>
                  </h3>
                  {grid(list, `h-${i.id}`)}
                </section>
              );
            })
          : grid(visible)}

        <button
          type="button"
          onClick={(e) => openFrom(e.currentTarget, { kind: "create", id: null, from: "page" })}
          className={`flex h-[72px] w-full items-center justify-center rounded-xl border border-dashed border-line-strong text-[14px] font-medium text-soft hover:border-primary hover:text-foreground ${FOCUS_RING}`}
        >
          見本を使わず、基本の形から始める
        </button>
      </div>

      {/* 操作バー: 画面の下に貼りつく */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-card px-4 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] lg:-mx-6 lg:px-6">
        <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2">
          <p className="flex min-w-[8rem] flex-1 basis-40 items-center gap-2 text-[14px]" aria-live="polite">
            {current ? (
              <>
                <PaletteDots template={current} />
                <span className="truncate font-medium">{current.label}</span>
              </>
            ) : (
              <span id="bar-hint" className="text-soft">
                見本を選んでください
              </span>
            )}
          </p>
          <button
            type="button"
            disabled={!current}
            aria-disabled={!current}
            aria-describedby={current ? undefined : "bar-hint"}
            onClick={(e) => current && openFrom(e.currentTarget, { kind: "preview", id: current.id })}
            className={`btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`}
          >
            大きく見る
          </button>
          <button
            type="button"
            disabled={!current}
            aria-disabled={!current}
            aria-describedby={current ? undefined : "bar-hint"}
            onClick={(e) => current && openFrom(e.currentTarget, { kind: "create", id: current.id, from: "page" })}
            className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`}
          >
            これで作る
          </button>
        </div>
      </div>

      {open?.kind === "preview" && previewIndex >= 0 && (
        <PreviewDialog
          templates={visible}
          index={previewIndex}
          data={data}
          returnFocusRef={trigger}
          onIndex={(i) => {
            setOpen({ kind: "preview", id: visible[i].id });
            choose(visible[i].id);
          }}
          onClose={() => setOpen(null)}
          onCreate={(t) => setOpen({ kind: "create", id: t.id, from: "preview" })}
        />
      )}
      {open?.kind === "create" && (createTemplate || open.id === null) && (
        <CreateDialog template={createTemplate} ctx={ctx} returnFocusRef={trigger} onBack={() => setOpen(open.from === "preview" && open.id ? { kind: "preview", id: open.id } : null)} />
      )}
    </div>
  );
}
