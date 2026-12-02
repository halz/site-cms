"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { moveReservationBoundary } from "@/app/admin/(app)/reservations/actions";
import { STEP_UNIT_MIN } from "@/lib/domain/steps";

export type Segment = { name: string; startMin: number; endMin: number; free: boolean };

/** i 番目の境界を delta 分(5 分刻み)動かした区間。隣り合う 2 区間だけ変わり、全体の長さは変わらない */
export function shiftBoundary(segs: Segment[], i: number, delta: number): Segment[] {
  const a = segs[i];
  const b = segs[i + 1];
  if (!a || !b) return segs;
  const d = Math.round(delta / STEP_UNIT_MIN) * STEP_UNIT_MIN;
  const moved = Math.max(-(a.endMin - a.startMin), Math.min(b.endMin - b.startMin, d));
  if (moved === 0) return segs;
  return segs.map((s, k) => (k === i ? { ...s, endMin: s.endMin + moved } : k === i + 1 ? { ...s, startMin: s.startMin + moved } : s));
}

type Drag = { id: number; i: number; origin: number; base: Segment[]; moved: number };

/**
 * タイムライン上で工程の境界をドラッグして調整する。ドラッグ中はその予約の区間を手元で差し替えて見せ、
 * 離したらサーバーに保存して画面を更新する(保存が終わるまで手元の値を出し続ける)
 */
export function useBoundaryDrag(pxPerMin: number, axis: "x" | "y") {
  const router = useRouter();
  const [override, setOverride] = useState<{ id: number; segs: Segment[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [active, setActive] = useState(false); // ドラッグ中(描画で ref を読まないよう state で持つ)
  const drag = useRef<Drag | null>(null);

  const live = active || pending;
  const segmentsFor = (id: number, segs: Segment[]): Segment[] => (override && override.id === id && live ? override.segs : segs);

  const pos = (e: React.PointerEvent) => (axis === "x" ? e.clientX : e.clientY);
  const stop = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  /** 境界のつまみに付けるイベント。i は segs の中で「i 番目と i+1 番目の間」 */
  const handle = (id: number, segs: Segment[], i: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      stop(e);
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id, i, origin: pos(e), base: segs, moved: 0 };
      setError(null);
      setActive(true);
      setOverride({ id, segs });
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d) return;
      stop(e);
      const next = shiftBoundary(d.base, d.i, (pos(e) - d.origin) / pxPerMin);
      d.moved = next[d.i].endMin - d.base[d.i].endMin;
      setOverride({ id: d.id, segs: next });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      stop(e);
      const d = drag.current;
      drag.current = null;
      setActive(false);
      if (!d) return;
      if (d.moved === 0) {
        setOverride(null);
        return;
      }
      start(async () => {
        const res = await moveReservationBoundary(d.id, d.i, d.moved);
        if (res.error) {
          setError(res.error);
          setOverride(null);
          return;
        }
        router.refresh();
      });
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      stop(e);
      drag.current = null;
      setActive(false);
      setOverride(null);
    },
    // ブロック(リンク)への遷移や、縦表示の日送りスワイプを起こさない
    onClick: stop,
    onTouchStart: (e: React.TouchEvent) => e.stopPropagation(),
    onTouchEnd: (e: React.TouchEvent) => e.stopPropagation(),
  });

  return { segmentsFor, handle, error, clearError: () => setError(null), dragging: (id: number) => override?.id === id && live };
}
