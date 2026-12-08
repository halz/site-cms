"use client";

// セクションの並べ替えモード(デザイン仕様 3.5.3): ページ本体を、セクション 1 行ずつの一覧に畳んで、まとめて動かす。
// 行は LpSectionView を描かない(40 セクションでも軽い)。動かし方: 持ち手のドラッグ(Pointer Events)/ ↑↓ のボタン / キーボード(行で Space = 持ち上げる・置く、↑↓ = 動かす、Esc = やめる)。
// 1 回動かす = 履歴の 1 手(ドラッグの途中・キーボードで持ち上げている間の位置は、離す・置くまで履歴に入れない)

import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "@/lp/host/ui";
import { LP_SECTIONS, type LpDoc, type LpSection } from "@/lp/core/doc";
import { finalIndex, nearestBoundary, rectOf } from "./direct-geometry";
import { GripIcon } from "./direct-overlay";
import type { SectionGrab } from "./direct-edit";
import { runPointerDrag } from "./pointer-drag";
import type { EditorOps } from "./sidebar";

const variantLabel = (s: LpSection) => LP_SECTIONS[s.type].variants.find((v) => v.id === s.variant)?.label ?? "";
/** 行に出す見出しの抜粋(見出し・キャッチコピー・小見出しのうち、最初に入っているもの) */
export function sectionExcerpt(s: LpSection): string {
  const p = s.props as unknown as Record<string, unknown>;
  const v = [p.heading, p.title, p.eyebrow].find((x): x is string => typeof x === "string" && x.trim() !== "");
  return v?.replace(/\s+/g, " ").trim() ?? "";
}

type Lift = { id: string; from: number; to: number };

export function ReorderMode({ doc, ops, grab, onDone }: { doc: LpDoc; ops: EditorOps; grab: SectionGrab | null; onDone: (lastMoved: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const [dragView, setDragView] = useState<{ id: string; lineY: number | null; ghost: { x: number; y: number; text: string } } | null>(null);
  const [lift, setLift] = useState<Lift | null>(null);
  const [announce, setAnnounce] = useState("");
  const last = useRef<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const latest = useRef({ doc, ops });
  useLayoutEffect(() => {
    latest.current = { doc, ops };
  });
  useEffect(() => () => stop.current?.(), []);

  const say = (t: string) => setAnnounce((v) => (v === t ? `${t}​` : t));
  const nameOf = (s: LpSection) => LP_SECTIONS[s.type].label;
  const scroller = () => box.current?.closest<HTMLElement>("[data-lp-canvas]") ?? null;

  /** ドラッグ。rows の位置から、挿入する境目を決める。離したとき 1 回だけ内容を変える */
  const startDrag = (start: { pointerId: number; x: number; y: number; touch: boolean }, id: string, handle: Element | null, handoff = false) => {
    const sc = scroller();
    const el = box.current;
    if (!sc || !el) return;
    const from = latest.current.doc.sections.findIndex((s) => s.id === id);
    if (from < 0) return;
    const sec = latest.current.doc.sections[from];
    let target: { index: number; y: number } | null = null;
    stop.current?.();
    stop.current = runPointerDrag({
      start,
      handle,
      scroller: sc,
      edge: 64,
      maxSpeed: 24,
      started: handoff,
      onStart: () => undefined,
      onMove: (x, y) => {
        const cr = el.getBoundingClientRect();
        const rects = latest.current.doc.sections.map((s) => rows.current.get(s.id)).map((r) => (r ? rectOf(r.getBoundingClientRect()) : null));
        if (rects.some((r) => r === null)) return;
        target = nearestBoundary(rects as NonNullable<(typeof rects)[number]>[], y, [from, from + 1]);
        setDragView({ id, lineY: target ? target.y - cr.top : null, ghost: { x: x - cr.left + 14, y: y - cr.top + 14, text: `${nameOf(sec)}・${variantLabel(sec)}` } });
      },
      onDrop: () => {
        if (!target) return;
        const to = finalIndex(from, target.index);
        if (to === from || !latest.current.ops.moveTo(id, to)) return;
        last.current = id;
        latest.current.ops.notify(`「${nameOf(sec)}」を ${to + 1} 番目へ移しました`, { undo: true });
        say(`${nameOf(sec)}を ${to + 1} 番目へ移しました`);
      },
      onCancel: () => undefined,
      onEnd: () => {
        stop.current = null;
        setDragView(null);
      },
    });
  };

  // 9 個以上のページで、操作の帯の持ち手を掴んで入ってきたとき: 掴んだ行が、ポインタの下に来るように合わせて、ドラッグを引き継ぐ
  const grabbed = useRef(false);
  useLayoutEffect(() => {
    if (!grab || grabbed.current) return;
    grabbed.current = true;
    const row = rows.current.get(grab.id);
    const sc = scroller();
    if (!row || !sc) return;
    const r = row.getBoundingClientRect();
    sc.scrollTop += r.top + r.height / 2 - grab.y;
    startDrag({ pointerId: grab.pointerId, x: grab.x, y: grab.y, touch: grab.touch }, grab.id, null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 入ったとき 1 回だけ
  }, []);

  // 並べ替えモードを出る: Esc(持ち上げている・ドラッグしているときは、まずそれをやめる)
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && !lift && !stop.current) {
      e.preventDefault();
      e.stopPropagation();
      onDone(last.current);
    }
  };

  const order = lift
    ? (() => {
        const a = doc.sections.filter((s) => s.id !== lift.id);
        const me = doc.sections.find((s) => s.id === lift.id);
        if (me) a.splice(lift.to, 0, me);
        return a;
      })()
    : doc.sections;

  const onRowKey = (e: KeyboardEvent<HTMLElement>, s: LpSection, i: number) => {
    if (e.target !== e.currentTarget || e.nativeEvent.isComposing) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!lift) {
        setLift({ id: s.id, from: i, to: i });
        say(`${nameOf(s)}を持ち上げました。上下の矢印で動かし、スペースで置きます`);
      } else if (lift.id === s.id) {
        setLift(null);
        if (lift.to !== lift.from && ops.moveTo(s.id, lift.to)) {
          last.current = s.id;
          ops.notify(`「${nameOf(s)}」を ${lift.to + 1} 番目へ移しました`, { undo: true });
          say(`${nameOf(s)}を ${lift.to + 1} 番目に置きました`);
        }
      }
    } else if (lift?.id === s.id && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      const to = Math.max(0, Math.min(doc.sections.length - 1, lift.to + (e.key === "ArrowUp" ? -1 : 1)));
      setLift({ ...lift, to });
      say(`${nameOf(s)}を ${to + 1} 番目へ`);
    } else if (e.key === "Escape" && lift) {
      e.preventDefault();
      e.stopPropagation();
      setLift(null);
      say("もとの位置に戻しました");
    }
  };

  // 持ち上げた行が、動かしても見えるところにあるように
  useEffect(() => {
    if (lift) rows.current.get(lift.id)?.scrollIntoView({ block: "nearest" });
  }, [lift]);

  return (
    <div ref={box} className="relative mx-auto w-full max-w-[720px] font-sans text-foreground" data-lp-reorder onKeyDown={onKeyDown}>
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
      <div className="sticky top-0 z-20 flex h-12 items-center gap-3 rounded-t-xl border-b border-border bg-card px-4">
        <p className="flex-1 text-[14px] font-medium">並べ替え中</p>
        <p className="hidden text-[12px] text-soft sm:block">持ち手をドラッグ、または行で Space を押して上下の矢印</p>
        <button
          type="button"
          className="btn-primary min-h-9"
          onClick={(e) => {
            e.stopPropagation(); // キャンバスの「選択を外す」へ伝えない(出たあとに、選んでいたセクションを選んだ状態にするため)
            onDone(last.current);
          }}
          data-reorder-done
          autoFocus
        >
          完了
        </button>
      </div>
      <div className="bg-card">
        <p className="border-b border-border px-4 py-2 text-[12px] text-soft">ヘッダー（固定）</p>
        <ol>
          {order.map((s, i) => {
            const lifted = lift?.id === s.id;
            const dim = dragView?.id === s.id;
            return (
              <li
                key={s.id}
                ref={(el) => {
                  if (el) rows.current.set(s.id, el);
                  else rows.current.delete(s.id);
                }}
                tabIndex={0}
                aria-roledescription="並べ替えできる行"
                aria-label={`${i + 1} 番目 ${nameOf(s)}・${variantLabel(s)}${s.hidden ? "（非表示）" : ""}`}
                data-reorder-row={s.id}
                onKeyDown={(e) => onRowKey(e, s, i)}
                className={`flex min-h-12 items-center gap-1 border-b border-border bg-card pr-1 outline-none focus-visible:ring-2 focus-visible:ring-primary touch:min-h-14 ${lifted ? "relative z-10 shadow-overlay ring-2 ring-primary" : ""} ${dim ? "opacity-40" : ""}`}
              >
                <span
                  aria-hidden
                  title="ドラッグして並べ替え"
                  className="lp-tool-btn size-11 cursor-grab hover:bg-hover-strong touch-none select-none text-soft active:cursor-grabbing"
                  onPointerDown={(e: PointerEvent<HTMLElement>) => {
                    if (e.button !== 0) return;
                    startDrag({ pointerId: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" }, s.id, e.currentTarget);
                  }}
                >
                  <GripIcon />
                </span>
                <span className="w-6 text-right text-[13px] text-soft tabular-nums">{i + 1}</span>
                <span className="ml-2 flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span className={`truncate text-[14px] font-medium ${s.hidden ? "text-soft line-through" : ""}`}>{nameOf(s)}</span>
                    <span className="shrink-0 text-[12px] text-soft">・{variantLabel(s)}</span>
                    {s.hidden && <span className="shrink-0 rounded-full bg-muted px-1.5 text-[11px] text-soft">非表示</span>}
                  </span>
                  <span className="truncate text-[12px] text-soft">{sectionExcerpt(s)}</span>
                </span>
                <button type="button" className="lp-tool-btn text-foreground hover:bg-hover-strong" aria-label={`${nameOf(s)}を上へ`} title="上へ" disabled={i === 0} onClick={() => ops.move(s.id, -1)}>
                  <ChevronUp className="size-4" />
                </button>
                <button type="button" className="lp-tool-btn text-foreground hover:bg-hover-strong" aria-label={`${nameOf(s)}を下へ`} title="下へ" disabled={i === order.length - 1} onClick={() => ops.move(s.id, 1)}>
                  <ChevronDown className="size-4" />
                </button>
              </li>
            );
          })}
        </ol>
        <p className="rounded-b-xl px-4 py-2 text-[12px] text-soft">フッター（固定）</p>
      </div>
      {dragView && (
        <div className="pointer-events-none absolute inset-0 z-30">
          {dragView.lineY !== null && (
            <>
              <div className="absolute inset-x-0 h-[3px] -translate-y-1/2 bg-primary" style={{ top: dragView.lineY, boxShadow: "0 0 0 1px #fff" }} />
              {[0, 1].map((side) => (
                <span key={side} className="absolute size-2 -translate-y-1/2 rounded-full bg-primary" style={{ top: dragView.lineY!, [side ? "right" : "left"]: 0, boxShadow: "0 0 0 1px #fff" }} />
              ))}
            </>
          )}
          <div className="absolute flex h-11 w-60 items-center gap-2 rounded-lg bg-white px-3 text-[14px] shadow-overlay" style={{ left: dragView.ghost.x, top: dragView.ghost.y }}>
            <GripIcon className="size-4 shrink-0 text-soft" />
            <span className="truncate">{dragView.ghost.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}
