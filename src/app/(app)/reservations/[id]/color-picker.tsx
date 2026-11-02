"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CATEGORY_TONE_OPTIONS, type TagTone, tagStyle } from "@/lib/labels";
import { setReservationColor } from "../actions";

/** この予約だけタイムラインの色を変える。未設定なら先頭メニューのカテゴリ色 */
export function ColorPicker({ reservationId, color, categoryTone }: { reservationId: number; color: string | null; categoryTone: TagTone }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const choose = (tone: TagTone | null) =>
    start(async () => {
      const res = await setReservationColor(reservationId, tone);
      if (res.error) setError(res.error);
      else {
        setError(null);
        router.refresh();
      }
    });
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="予約の色">
        {CATEGORY_TONE_OPTIONS.map((o) => {
          const selected = color === o.tone;
          return (
            <button
              key={o.tone}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={o.label}
              title={o.label}
              disabled={pending}
              onClick={() => choose(o.tone)}
              className={`inline-flex h-8 min-w-11 items-center justify-center rounded-md border px-2 text-[12px] transition ${selected ? "ring-2 ring-primary ring-offset-1" : "opacity-70 hover:opacity-100"}`}
              style={tagStyle(o.tone)}
            >
              {o.label}
            </button>
          );
        })}
        <button
          type="button"
          disabled={pending || color == null}
          onClick={() => choose(null)}
          className="btn-ghost h-8 text-[12px]"
        >
          <span className="mr-1 inline-block size-3 rounded-sm border align-[-1px]" style={tagStyle(categoryTone)} />
          カテゴリの色に戻す
        </button>
      </div>
      <p className="text-[12px] text-subtle">{color == null ? "先頭メニューのカテゴリの色で表示しています" : "この予約だけこの色で表示します"}</p>
      {error && <p className="text-[12px] text-danger">{error}</p>}
    </div>
  );
}
