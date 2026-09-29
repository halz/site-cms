"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReservationStatus } from "@/db/schema";
import { freeRanges, layoutLanes, peakConcurrency } from "@/lib/domain/schedule";
import { jstDate, jstMinutes, minToHm } from "@/lib/domain/time";
import { STATUS_LABELS, statusStyle } from "@/lib/labels";

export type TimelineItem = {
  id: number;
  startMin: number;
  endMin: number;
  status: ReservationStatus;
  customerName: string;
  menu: string;
  note?: string | null;
  firstVisit?: boolean;
};

type Props = {
  date: string;
  items: TimelineItem[];
  openMin: number;
  closeMin: number;
  slotStepMin: number;
  /** 前日/翌日へのスワイプ移動先 */
  prevHref?: string;
  nextHref?: string;
  closedDay?: boolean;
  /** 同時施術の上限。超えた予約は赤枠で警告 */
  maxParallel?: number;
};

const PX_PER_MIN = 1.15;
const MIN_GAP_TO_SHOW = 30;

export function DayTimeline({ date, items, openMin, closeMin, slotStepMin, prevHref, nextHref, closedDay, maxParallel = 2 }: Props) {
  const router = useRouter();
  const [now, setNow] = useState<{ date: string; min: number } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // 現在時刻ライン(1分ごとに更新)。SSR とのずれを避けるためマウント後に計算
  useEffect(() => {
    const tick = () => setNow({ date: jstDate(), min: jstMinutes() });
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  const active = items.filter((i) => i.status !== "cancelled" && i.status !== "no_show");
  const cancelledCount = items.length - active.length;

  const start = Math.floor(Math.min(openMin, ...active.map((i) => i.startMin)) / 60) * 60;
  const end = Math.ceil(Math.max(closeMin, ...active.map((i) => i.endMin)) / 60) * 60;
  const height = (end - start) * PX_PER_MIN;
  const y = (min: number) => (min - start) * PX_PER_MIN;

  const laid = layoutLanes(active);
  const gaps = closedDay ? [] : freeRanges(active, openMin, closeMin).filter((g) => g.endMin - g.startMin >= MIN_GAP_TO_SHOW);
  const hours: number[] = [];
  for (let m = start; m <= end; m += 60) hours.push(m);

  const showNow = now && now.date === date && now.min >= start && now.min <= end;

  const newHref = (min: number) => {
    const snapped = Math.max(openMin, Math.round(min / slotStepMin) * slotStepMin);
    return `/reservations/new?date=${date}&start=${minToHm(snapped)}`;
  };

  return (
    <div
      className="relative select-none"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          const href = dx < 0 ? nextHref : prevHref;
          if (href) router.push(href);
        }
      }}
    >
      {closedDay && (
        <p className="mb-2 rounded-xl bg-surface-2 px-3 py-2 text-center text-sm text-muted">定休日です</p>
      )}
      <div className="relative flex" style={{ height }}>
        {/* 時刻の目盛り */}
        <div className="relative w-11 shrink-0">
          {hours.map((m) => (
            <span key={m} className="absolute -translate-y-1/2 text-[11px] tabular-nums text-muted" style={{ top: y(m) }}>
              {minToHm(m)}
            </span>
          ))}
        </div>

        <div className="relative flex-1">
          {hours.map((m) => (
            <div key={m} className="absolute inset-x-0 border-t border-line" style={{ top: y(m) }} />
          ))}
          {/* 営業時間外を薄く */}
          <div className="absolute inset-x-0 bg-surface-2/70" style={{ top: 0, height: y(openMin) }} />
          <div className="absolute inset-x-0 bottom-0 bg-surface-2/70" style={{ top: y(closeMin) }} />

          {/* 空き時間(タップで予約追加) */}
          {gaps.map((g) => (
            <Link
              key={`gap-${g.startMin}`}
              href={newHref(g.startMin)}
              className="absolute inset-x-1 flex items-center justify-center rounded-lg border border-dashed border-line text-xs text-muted hover:border-accent hover:text-accent"
              style={{ top: y(g.startMin) + 2, height: Math.max(y(g.endMin) - y(g.startMin) - 4, 18) }}
            >
              空き {minToHm(g.startMin)}–{minToHm(g.endMin)}（{g.endMin - g.startMin}分）＋
            </Link>
          ))}

          {/* 予約ブロック */}
          {laid.map((r) => {
            const top = y(r.startMin);
            const h = Math.max(y(r.endMin) - top, 26);
            const width = 100 / r.lanes;
            const compact = h < 48;
            const oneLine = h < 40;
            // 横に並んで幅が狭いときは、状態ラベルやメニュー名を省いて名前を優先する(上限超過は赤枠で分かる)
            const narrow = r.lanes > 1;
            // その予約の時間内で、同時進行が上限を超える瞬間があるか
            const over = r.lanes > maxParallel && peakConcurrency(active, r, r.id) > maxParallel;
            return (
              <Link
                key={r.id}
                href={`/reservations/${r.id}`}
                className={`absolute overflow-hidden rounded-lg border-l-4 px-2 ${oneLine ? "py-0" : "py-1"} text-left shadow-sm ${over ? "ring-2 ring-danger" : ""}`}
                style={{
                  ...statusStyle(r.status),
                  top: top + 1,
                  height: h - 2,
                  left: `calc(${r.lane * width}% + 2px)`,
                  width: `calc(${width}% - 4px)`,
                }}
              >
                {oneLine ? (
                  <div className="flex items-center gap-1.5 truncate text-[11px] leading-5">
                    <span className="font-semibold tabular-nums">{minToHm(r.startMin)}</span>
                    <span className="truncate font-bold text-ink">{r.customerName} 様</span>
                    {!narrow && <span className="truncate text-muted">{r.menu}</span>}
                    {over && !narrow && <span className="ml-auto shrink-0 font-semibold text-danger">上限超過</span>}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1 text-[11px] font-semibold tabular-nums">
                      <span>
                        {minToHm(r.startMin)}–{minToHm(r.endMin)}
                      </span>
                      {!(narrow && r.lanes > 2) && (
                        <span className={`ml-auto shrink-0 ${over ? "text-danger" : "opacity-80"}`}>{over ? "上限超過" : STATUS_LABELS[r.status]}</span>
                      )}
                    </div>
                    <div className={`truncate text-sm font-bold text-ink ${compact ? "-mt-0.5" : ""}`}>
                      {r.customerName} 様{r.firstVisit && <span className="ml-1 text-[10px] text-accent">新規</span>}
                    </div>
                    {!compact && <div className="truncate text-xs text-muted">{r.menu}</div>}
                  </>
                )}
              </Link>
            );
          })}

          {showNow && (
            <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: y(now.min) }}>
              <span className="-ml-1.5 size-3 rounded-full bg-danger" />
              <span className="h-0.5 flex-1 bg-danger" />
            </div>
          )}
        </div>
      </div>
      {cancelledCount > 0 && <p className="mt-2 text-right text-xs text-muted">キャンセル・無断 {cancelledCount}件（予約一覧で確認）</p>}
    </div>
  );
}
