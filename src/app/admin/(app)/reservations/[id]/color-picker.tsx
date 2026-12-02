"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ColorChip } from "@/components/color-chip";
import { setReservationColor } from "../actions";

/** この予約だけタイムラインの色を変える。未設定なら先頭メニューのカテゴリ色 */
export function ColorPicker({ reservationId, color, categoryColor }: { reservationId: number; color: string | null; categoryColor: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // 色ダイアログはドラッグ中に連続して値が来るので、少し待ってから保存する
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const save = (hex: string | null) =>
    start(async () => {
      const res = await setReservationColor(reservationId, hex);
      if (res.error) setError(res.error);
      else {
        setError(null);
        router.refresh();
      }
    });
  const pick = (hex: string) => {
    setDraft(hex);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(hex), 400);
  };
  const shown = draft ?? color ?? categoryColor;
  const custom = draft != null || color != null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-3">
        <ColorChip value={shown} onChange={pick} label="予約の色" disabled={pending} />
        <button
          type="button"
          disabled={pending || !custom}
          onClick={() => {
            setDraft(null);
            save(null);
          }}
          className="btn-ghost h-8 text-[12px]"
        >
          <span className="mr-1 inline-block size-3 rounded-sm border border-black/10 align-[-1px]" style={{ background: categoryColor }} />
          カテゴリの色に戻す
        </button>
      </div>
      <p className="text-[12px] text-subtle">{custom ? "この予約だけこの色で表示します" : "先頭メニューのカテゴリの色で表示しています"}</p>
      {error && <p className="text-[12px] text-danger">{error}</p>}
    </div>
  );
}
