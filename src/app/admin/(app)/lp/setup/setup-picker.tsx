"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import type { LpData } from "@/lp/core/doc";
import { LP_TEMPLATE_INDUSTRIES, type LpTemplate } from "@/lp/templates";
import { FOCUS_RING } from "@/lp/editor/modal";
import { PaletteDots, TemplateCard } from "../new/template-card";
import { PreviewDialog } from "../new/preview-dialog";
import { reselectSetup, startSetup, type SetupFormState } from "./actions";

type Filter = string;

/** 通信が切れたとき(作られていないとき)は、画面の中にエラーを出して、そのまま押し直せるようにする(createLp と同じ) */
function withRetry(action: (prev: SetupFormState, fd: FormData) => Promise<SetupFormState>) {
  return async (prev: SetupFormState, fd: FormData): Promise<SetupFormState> => {
    try {
      return await action(prev, fd);
    } catch (e) {
      // 成功すると、サーバーの redirect が画面の移動として扱われる。それは止めない
      if ((e as { digest?: string } | null)?.digest?.startsWith("NEXT_REDIRECT")) throw e;
      return { error: "ページを作れませんでした。もう一度試してください" };
    }
  };
}
const startAction = withRetry(startSetup);
const reselectAction = withRetry(reselectSetup);

/**
 * かんたん開設の手順 1「種類と雰囲気」。見本の選択は /admin/lp/new と同じ部品(TemplateCard・PreviewDialog)。選んでも何も作られない。
 * 「次へ(材料を集める)」で、下書きを 1 ページ作って(page が無いとき)手順 2 へ進む。
 * page があるとき(手順 2 から戻ったとき)は、そのページの見本を選んだ状態で開く。同じ見本なら何も変えず、別の見本なら中身を作り直す
 */
export function SetupPicker({
  templates,
  data,
  initialIndustry,
  initialTemplate,
  priorityIndustry,
  galleryIds,
  page = null,
  industries: industryDefs = LP_TEMPLATE_INDUSTRIES,
}: {
  templates: readonly LpTemplate[];
  data: LpData;
  initialIndustry: Filter;
  initialTemplate: string | null;
  priorityIndustry: string | null;
  /** 写真を並べる場所(ギャラリー)がある見本の ID */
  galleryIds: readonly string[];
  /** 手順 2 から戻ってきたページ(目印つき)。updatedAt = 画面が読んだ時点の値(作り直しの条件) */
  page?: { id: number; updatedAt: string; template: string | null; photos: number } | null;
  industries?: readonly { id: string; label: string }[];
}) {
  const [filter, setFilter] = useState<Filter>(initialIndustry);
  const [selected, setSelected] = useState<string | null>(initialTemplate);
  const [preview, setPreview] = useState<string | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [state, action, pending] = useActionState(page ? reselectAction : startAction, null);

  const industries = useMemo(() => {
    const present = industryDefs.filter((i) => templates.some((t) => t.industry === i.id));
    return [...present].sort((a, b) => Number(b.id === priorityIndustry) - Number(a.id === priorityIndustry));
  }, [templates, priorityIndustry, industryDefs]);
  const activeFilter: Filter = filter === "all" || industries.some((i) => i.id === filter) ? filter : "all";
  const visible = useMemo(() => (activeFilter === "all" ? industries.flatMap((i) => templates.filter((t) => t.industry === i.id)) : templates.filter((t) => t.industry === activeFilter)), [activeFilter, industries, templates]);
  const current = templates.find((t) => t.id === selected) ?? null;
  // 写真を足してあるのに、並べる場所の無い見本へ替えるとき
  const losesPhotos = Boolean(page && page.photos > 0 && current && current.id !== page.template && !galleryIds.includes(current.id));

  const sync = (nextFilter: Filter, nextTemplate: string | null) => {
    const q = new URLSearchParams();
    if (page) q.set("page", String(page.id));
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
    const keep = selected && (f === "all" || templates.find((t) => t.id === selected)?.industry === f) ? selected : null;
    setSelected(keep);
    sync(f, keep);
  };

  const previewIndex = preview ? visible.findIndex((t) => t.id === preview) : -1;
  const card = (t: LpTemplate) => (
    <TemplateCard
      key={t.id}
      template={t}
      data={data}
      selected={selected === t.id}
      onSelect={() => choose(t.id)}
      onPreview={(el) => {
        choose(t.id);
        trigger.current = el;
        setPreview(t.id);
      }}
    />
  );
  const grid = (list: readonly LpTemplate[], labelledBy?: string) => (
    <ul aria-labelledby={labelledBy} className="grid grid-cols-1 items-stretch gap-3 @min-[600px]:grid-cols-2 @min-[600px]:gap-4 @min-[960px]:grid-cols-3 @min-[960px]:gap-5">
      {list.map(card)}
    </ul>
  );

  return (
    <form action={action} className="mx-auto max-w-[1120px] @container" data-testid="setup-picker">
      {page && <input type="hidden" name="page" value={page.id} />}
      {page && <input type="hidden" name="base" value={page.updatedAt} />}
      <p className="mb-4 text-[14px] text-soft">お店に近い種類と雰囲気を選んでください。文章・色・並びが入った状態から始められます。あとから全部書き換えられます。</p>

      {industries.length > 1 && (
        <div className="mb-5">
          <p className="mb-1.5 text-[12px] text-soft" id="setup-industry-label">
            お店の種類
          </p>
          <div role="radiogroup" aria-labelledby="setup-industry-label" className="flex flex-wrap gap-2">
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
                <section key={i.id} aria-labelledby={`setup-h-${i.id}`}>
                  <h3 id={`setup-h-${i.id}`} className="mb-2 text-[14px] font-semibold">
                    {i.label} <span className="font-normal text-soft tabular-nums">{list.length}</span>
                  </h3>
                  {grid(list, `setup-h-${i.id}`)}
                </section>
              );
            })
          : grid(visible)}
      </div>

      {/* 操作バー: 画面の下に貼りつく(sticky) */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-card px-4 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] lg:-mx-6 lg:px-6">
        {state?.error && (
          <p role="alert" className="banner-warning mt-2" data-testid="setup-error">
            {state.error}
          </p>
        )}
        {losesPhotos && (
          <p role="status" className="banner-warning mt-2" data-testid="setup-photo-warning">
            この見本には写真を並べる場所がないため、追加した写真は並びません
          </p>
        )}
        <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2 max-sm:min-h-0 max-sm:gap-x-2 max-sm:gap-y-1 max-sm:py-1.5">
          <p className="flex min-w-[8rem] flex-1 basis-40 items-center gap-2 text-[14px] max-sm:h-6 max-sm:basis-full" aria-live="polite">
            {current ? (
              <>
                <PaletteDots template={current} />
                <span className="truncate font-medium">{current.label}</span>
              </>
            ) : (
              <span id="setup-bar-hint" className="text-soft">
                見本を選んでください
              </span>
            )}
          </p>
          <button
            type="button"
            disabled={!current}
            aria-describedby={current ? undefined : "setup-bar-hint"}
            onClick={(e) => {
              if (!current) return;
              trigger.current = e.currentTarget;
              setPreview(current.id);
            }}
            className={`btn-secondary h-11! px-4! text-[14px]! max-sm:bg-transparent max-sm:px-1! max-sm:shadow-none max-sm:underline max-sm:hover:bg-transparent ${FOCUS_RING}`}
          >
            大きく見る
          </button>
          {/* 選ぶ(ラジオ)は、このフォームの template として送られる。送信中は押せない(二重に作らない) */}
          <button type="submit" disabled={!current || pending} aria-describedby={current ? undefined : "setup-bar-hint"} className={`btn-primary h-11! px-5! text-[14px]! max-sm:flex-1 ${FOCUS_RING}`}>
            {pending ? (
              "作っています…"
            ) : (
              <>
                {/* 幅 640 未満は短く(帯を低くするため) */}
                <span className="sm:hidden">これで作る</span>
                <span className="max-sm:hidden">次へ(材料を集める)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {preview && previewIndex >= 0 && (
        <PreviewDialog
          templates={visible}
          index={previewIndex}
          data={data}
          returnFocusRef={trigger}
          createLabel="この見本にする"
          onIndex={(i) => {
            setPreview(visible[i].id);
            choose(visible[i].id);
          }}
          onClose={() => setPreview(null)}
          onCreate={(t) => {
            choose(t.id);
            setPreview(null);
          }}
        />
      )}
    </form>
  );
}
