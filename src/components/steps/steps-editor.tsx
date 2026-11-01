"use client";

import { useRef } from "react";
import { TrashIcon } from "@/components/icons";
import { MAX_STEP_MINUTES, MAX_STEPS, moveBoundary, type ServiceStep, STEP_UNIT_MIN, stepsDuration } from "@/lib/domain/steps";

/**
 * 工程の編集。上のバーは工程を長さに比例して並べ、境界をドラッグすると隣り合う工程の分数が動く(全体の長さは変わらない)。
 * 下の行で名前・分数・「手が空く」を直接入力できる(分数を変えると全体の長さが変わる)。
 * メニュー設定(名前も編集)と予約のメニュー変更(その予約だけ)の両方で使う
 */
export function StepsEditor({
  steps,
  onChange,
  editNames = true,
  compact = false,
}: {
  steps: ServiceStep[];
  onChange: (next: ServiceStep[]) => void;
  editNames?: boolean;
  compact?: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const total = stepsDuration(steps);
  const update = (i: number, patch: Partial<ServiceStep>) => onChange(steps.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  // 境界のドラッグ: バーの幅 = 全体の分数 として、動かした px を分に換算
  const startDrag = (i: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = bar.current;
    if (!el || total <= 0) return;
    e.preventDefault();
    const pxPerMin = el.getBoundingClientRect().width / total;
    const originX = e.clientX;
    const base = steps;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) => onChange(moveBoundary(base, i, (ev.clientX - originX) / pxPerMin));
    const onUp = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onUp);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onUp);
  };

  return (
    <div className="space-y-2">
      {/* 比率バー(境界をドラッグ) */}
      {steps.length > 0 && total > 0 && (
        <div ref={bar} className="relative flex h-11 w-full touch-none overflow-visible rounded-lg border border-border bg-card select-none">
          {steps.map((s, i) => (
            <div
              key={i}
              className={`relative flex min-w-0 items-center justify-center overflow-hidden text-[11px] leading-tight ${s.free ? "step-free text-success" : "bg-accent-soft text-accent"} ${i > 0 ? "border-l border-border" : ""}`}
              style={{ width: `${(s.durationMin / total) * 100}%` }}
              title={`${s.name} ${s.durationMin}分`}
            >
              <span className="truncate px-1 text-center">
                {s.name}
                <span className="block tabular-nums">{s.durationMin}分</span>
              </span>
            </div>
          ))}
          {steps.slice(0, -1).map((_, i) => {
            const left = (steps.slice(0, i + 1).reduce((a, s) => a + s.durationMin, 0) / total) * 100;
            return (
              <button
                key={`h${i}`}
                type="button"
                aria-label={`${steps[i].name} と ${steps[i + 1].name} の境界を動かす`}
                onPointerDown={startDrag(i)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") onChange(moveBoundary(steps, i, -STEP_UNIT_MIN));
                  else if (e.key === "ArrowRight") onChange(moveBoundary(steps, i, STEP_UNIT_MIN));
                  else return;
                  e.preventDefault();
                }}
                className="absolute top-1/2 z-10 flex h-14 w-6 -translate-x-1/2 -translate-y-1/2 cursor-col-resize items-center justify-center outline-none"
                style={{ left: `${left}%` }}
              >
                <span className="h-7 w-1.5 rounded-full bg-foreground/70 shadow-raised" />
              </button>
            );
          })}
        </div>
      )}

      {/* 行ごとの入力 */}
      <ul className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i} className={`grid items-center gap-1.5 ${compact ? "grid-cols-[minmax(0,1fr)_72px_auto_auto]" : "grid-cols-[minmax(0,1fr)_84px_auto_auto]"}`}>
            {editNames ? (
              <input
                value={s.name}
                onChange={(e) => update(i, { name: e.target.value.slice(0, 20) })}
                className="field h-9"
                placeholder={`工程 ${i + 1}`}
                aria-label={`工程 ${i + 1} の名前`}
                maxLength={20}
              />
            ) : (
              <span className="truncate px-1 text-[13px]">{s.name}</span>
            )}
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={String(s.durationMin)}
              onChange={(e) => update(i, { durationMin: Math.min(MAX_STEP_MINUTES, Number(e.target.value.replace(/\D/g, "")) || 0) })}
              className="field h-9 tabular-nums"
              aria-label={`${s.name} の分数`}
            />
            <label className="flex items-center gap-1 text-[12px] whitespace-nowrap">
              <input type="checkbox" checked={s.free} onChange={(e) => update(i, { free: e.target.checked })} className="size-4 accent-[var(--accent)]" />
              手が空く
            </label>
            <button type="button" className="btn-icon-ghost" aria-label={`${s.name} を削除`} onClick={() => onChange(steps.filter((_, k) => k !== i))} disabled={steps.length <= 1}>
              <TrashIcon />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 text-[12px] text-subtle">
        <button
          type="button"
          className="btn-ghost"
          disabled={steps.length >= MAX_STEPS}
          onClick={() => onChange([...steps, { name: "", durationMin: 15, free: false }])}
        >
          ＋ 工程を追加
        </button>
        <span className="ml-auto tabular-nums">合計 {total} 分</span>
      </div>
    </div>
  );
}
