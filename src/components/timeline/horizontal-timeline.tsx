"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { freeRanges, layoutLanes, peakConcurrency } from "@/lib/domain/schedule";
import { jstDate, jstMinutes, minToHm } from "@/lib/domain/time";
import { type CategoryColors, DEFAULT_CATEGORY_COLORS, isInactiveStatus } from "@/lib/labels";
import { blockStyle, isPendingLook, statusBadge, TimelineLegend, type TimelineItem } from "./day-timeline";
import { useBoundaryDrag } from "./use-boundary-drag";

type Props = {
  date: string;
  items: TimelineItem[];
  openMin: number;
  closeMin: number;
  slotStepMin: number;
  closedDay?: boolean;
  maxParallel?: number;
  staff?: { id: number; name: string; role?: string | null }[];
  /** 画面に収める時間(h)。0 = 1 日を全部 */
  spanHours?: number;
  /** カテゴリごとの色(設定 > メニュー) */
  categoryColors?: CategoryColors;
};

const LANE_H = 64; // 1 レーンの高さ
const ROW_PAD = 8;
const RULER_H = 28;
const MIN_GAP_TO_SHOW = 30;

/**
 * 横軸 = 時間、縦軸 = スタッフ(担当未定の行つき)のタイムライン。左右にスクロールして時間を移動する。
 * 時刻の目盛りは上に、スタッフ名は左に固定。予約ブロックの下段に工程を区切って表示し、手が空く工程は斜線。
 * 同じ行で重なる予約は上下のサブレーンに分ける
 */
export function HorizontalTimeline({ date, items, openMin, closeMin, slotStepMin, closedDay, maxParallel = 2, staff = [], spanHours = 3, categoryColors = DEFAULT_CATEGORY_COLORS }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [now, setNow] = useState<{ date: string; min: number } | null>(null);

  useEffect(() => {
    const tick = () => setNow({ date: jstDate(), min: jstMinutes() });
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const active = items.filter((i) => !isInactiveStatus(i.status));
  const cancelledCount = items.length - active.length;
  const start = Math.floor(Math.min(openMin, ...active.map((i) => i.startMin)) / 60) * 60;
  const end = Math.ceil(Math.max(closeMin, ...active.map((i) => i.endMin)) / 60) * 60;
  const gutter = staff.length >= 2 ? 72 : 0;
  const inner = Math.max(1, width - gutter);
  const ppm = spanHours > 0 ? inner / (spanHours * 60) : inner / Math.max(60, end - start);
  const x = (min: number) => (min - start) * ppm;
  const totalWidth = (end - start) * ppm;
  // 工程の境界をドラッグで調整(離したら保存)
  const bd = useBoundaryDrag(ppm, "x");

  // 行: 2 人以上なら担当ごと(+ 担当未定)、それ以外は 1 行
  const byStaff = staff.length >= 2;
  const rows = byStaff
    ? [
        ...staff.map((s) => ({ key: `s${s.id}`, id: s.id as number | null, name: s.name, role: s.role ?? null })),
        ...(active.some((i) => i.staffId == null || !staff.some((s) => s.id === i.staffId)) ? [{ key: "none", id: null, name: "担当未定", role: null }] : []),
      ]
    : [{ key: "all", id: null, name: "", role: null }];
  const laidRows = rows.map((row) => {
    const mine = byStaff ? active.filter((i) => (row.id == null ? i.staffId == null || !staff.some((s) => s.id === i.staffId) : i.staffId === row.id)) : active;
    const laid = layoutLanes(mine);
    const lanes = Math.max(1, ...laid.map((l) => l.lanes));
    const gaps = closedDay ? [] : freeRanges(mine, openMin, closeMin).filter((g) => g.endMin - g.startMin >= MIN_GAP_TO_SHOW);
    return { ...row, laid, lanes, gaps, height: lanes * LANE_H + ROW_PAD * 2 };
  });

  // 最初の表示位置: 今日なら現在時刻の少し前、それ以外は開店時刻
  const scrolledOnce = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !width || scrolledOnce.current || now == null) return;
    scrolledOnce.current = true;
    const focus = now.date === date && now.min > openMin ? now.min - 30 : openMin;
    el.scrollLeft = Math.max(0, x(focus));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 初回だけ
  }, [width, now?.date]);

  const ticks: number[] = [];
  for (let m = start; m <= end; m += 30) ticks.push(m);
  // 現在時刻: 今日なら常に出す(営業時間の外なら端に寄せる)
  const showNow = now && now.date === date;
  const nowMin = now ? Math.max(start, Math.min(end, now.min)) : start;
  const newHref = (min: number, staffId: number | null) => {
    const snapped = Math.max(openMin, Math.round(min / slotStepMin) * slotStepMin);
    return `/admin/reservations/new?date=${date}&start=${minToHm(snapped)}${staffId ? `&staff=${staffId}` : ""}`;
  };

  return (
    <div className="relative min-w-0 max-w-full">
      {closedDay && <p className="mb-3 rounded-lg border border-border bg-hover px-3 py-2 text-center text-[12px] text-subtle">定休日です</p>}
      <div ref={scroller} className="relative w-full max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border bg-card select-none" style={{ scrollbarWidth: "thin" }}>
        <div className="relative" style={{ width: gutter + totalWidth, minWidth: "100%" }}>
          {/* 時刻の目盛り(上に固定) */}
          <div className="sticky top-0 z-20 flex bg-card/95 backdrop-blur" style={{ height: RULER_H }}>
            {gutter > 0 && <div className="sticky left-0 z-30 shrink-0 border-r border-border bg-card" style={{ width: gutter }} />}
            <div className="relative flex-1 border-b border-border">
              {ticks.filter((m) => m < end).map((m) => (
                <span
                  key={m}
                  className={`absolute top-1 text-[11px] tabular-nums ${m % 60 === 0 ? "text-soft" : "text-subtle/70"}`}
                  style={{ left: x(m) + 3 }}
                >
                  {m % 60 === 0 ? minToHm(m) : width > 700 ? minToHm(m) : ""}
                </span>
              ))}
              {showNow && (
                <span className="absolute top-0.5 z-30 -translate-x-1/2 rounded-md bg-now px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white" style={{ left: Math.max(28, Math.min(totalWidth - 28, x(nowMin))) }}>
                  現在 {minToHm(now.min)}
                </span>
              )}
            </div>
          </div>

          {/* 行 */}
          {laidRows.map((row) => (
            <div key={row.key} className="relative flex border-b border-border last:border-b-0" style={{ height: row.height }}>
              {gutter > 0 && (
                <div className="sticky left-0 z-10 flex shrink-0 flex-col justify-center border-r border-border bg-card px-2" style={{ width: gutter }}>
                  <span className="truncate text-[13px] font-medium">{row.name}</span>
                  {row.role && <span className="truncate text-[10px] text-subtle">{row.role}</span>}
                </div>
              )}
              <div className="relative flex-1">
                {/* 目盛り線・営業時間外 */}
                {ticks.map((m) => (
                  <div key={m} className={`absolute inset-y-0 border-l ${m % 60 === 0 ? "border-line" : "border-line/50"}`} style={{ left: x(m) }} />
                ))}
                <div className="absolute inset-y-0 bg-hover" style={{ left: 0, width: x(openMin) }} />
                <div className="absolute inset-y-0 bg-hover" style={{ left: x(closeMin), right: 0 }} />

                {/* 空き(タップで予約追加) */}
                {row.gaps.map((g) => (
                  <Link
                    key={`gap-${g.startMin}`}
                    href={newHref(g.startMin, row.id)}
                    className="absolute flex items-center justify-center rounded-lg border border-dashed border-success/60 bg-success/5 text-[11px] text-success transition-colors hover:bg-success/10"
                    style={{ left: x(g.startMin) + 2, width: Math.max(x(g.endMin) - x(g.startMin) - 4, 24), top: ROW_PAD, height: row.height - ROW_PAD * 2 }}
                  >
                    <span className="truncate px-1">
                      空き {g.endMin - g.startMin}分{x(g.endMin) - x(g.startMin) > 120 ? ` ${minToHm(g.startMin)}–${minToHm(g.endMin)}` : ""} ＋
                    </span>
                  </Link>
                ))}

                {/* 予約ブロック */}
                {row.laid.map((r) => {
                  const left = x(r.startMin);
                  const w = Math.max(x(r.endMin) - left, 40);
                  const over = r.lanes > maxParallel && peakConcurrency(active, r, r.id) > maxParallel;
                  const pendingLook = isPendingLook(r.status);
                  const badge = over ? "上限超過" : statusBadge(r.status);
                  const segs = bd.segmentsFor(r.id, r.segments ?? []);
                  const editable = r.status !== "done" && !isInactiveStatus(r.status);
                  const look = blockStyle(r, categoryColors);
                  return (
                    <Link
                      key={r.id}
                      href={`/admin/reservations/${r.id}`}
                      className={`absolute flex flex-col overflow-hidden rounded-lg border border-l-4 ${look.className} ${pendingLook ? "border-dashed" : ""} ${r.status === "done" ? "opacity-70" : ""} ${over ? "ring-2 ring-danger" : ""}`}
                      style={{
                        ...look.style,
                        left: left + 1,
                        width: w - 2,
                        top: ROW_PAD + r.lane * LANE_H + 1,
                        height: LANE_H - 2,
                      }}
                      title={`${minToHm(r.startMin)}–${minToHm(r.endMin)} ${r.customerName} 様 ${r.menu}`}
                    >
                      {/* ヘッダーは顧客名だけ(時刻は上の目盛り、メニューは色とツールチップ)。状態は来店済・施術中・会計済のときだけ小さく */}
                      <div className="flex min-h-0 flex-1 items-center gap-1.5 px-2 text-[11px] leading-tight">
                        <span className="truncate text-[13px] font-semibold text-foreground">{r.customerName} 様</span>
                        {r.firstVisit && <span className="shrink-0 text-[10px] text-accent">新規</span>}
                        {badge && <span className={`ml-auto shrink-0 text-[10px] ${over ? "font-semibold text-danger" : "opacity-80"}`}>{badge}</span>}
                      </div>
                      {/* 工程(縦の境界線で区切る。手が空く工程は斜線) */}
                      {segs.length > 0 && (
                        <div className="relative flex h-6 shrink-0 border-t border-current/20 text-[10px] leading-6">
                          {segs.map((s, i) => {
                            const sw = (s.endMin - s.startMin) * ppm;
                            return (
                              <span
                                key={i}
                                className={`flex items-center justify-center truncate px-0.5 ${s.free ? "step-free text-success" : "bg-black/5"} ${i > 0 ? "border-l border-current/30" : ""}`}
                                style={{ width: sw }}
                                title={`${s.name} ${s.endMin - s.startMin}分${s.free ? "（手が空く）" : ""}`}
                              >
                                {sw >= 56 ? `${s.name} ${s.endMin - s.startMin}分` : sw >= 28 ? s.name : ""}
                              </span>
                            );
                          })}
                          {/* 境界のつまみ(左右にドラッグ。5 分刻み) */}
                          {editable &&
                            segs.slice(1).map((s, i) => (
                              <span
                                key={`h${i}`}
                                role="slider"
                                aria-label={`${segs[i].name} と ${s.name} の境界`}
                                aria-valuenow={s.startMin - r.startMin}
                                className="absolute inset-y-0 z-10 w-3 -translate-x-1/2 cursor-col-resize touch-none after:absolute after:inset-y-1 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:rounded-full after:bg-current/60"
                                style={{ left: (s.startMin - r.startMin) * ppm }}
                                {...bd.handle(r.id, segs, i)}
                              />
                            ))}
                        </div>
                      )}
                    </Link>
                  );
                })}

                {showNow && <div className="pointer-events-none absolute inset-y-0 z-10 w-px bg-now" style={{ left: x(nowMin) }} />}
              </div>
            </div>
          ))}
        </div>
      </div>
      {bd.error && (
        <p className="mt-2 flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/5 px-3 py-1.5 text-[12px] text-danger">
          {bd.error}
          <button type="button" className="ml-auto underline" onClick={bd.clearError}>閉じる</button>
        </p>
      )}
      <TimelineLegend colors={categoryColors} cancelledCount={cancelledCount}>
        <span>｜ 工程の境界（ドラッグで分数を調整）</span>
      </TimelineLegend>
    </div>
  );
}
