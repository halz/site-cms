"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReservationStatus } from "@/db/schema";
import { freeRanges, layoutLanes, peakConcurrency } from "@/lib/domain/schedule";
import { jstDate, jstMinutes, minToHm } from "@/lib/domain/time";
import {
  type CategoryColors,
  categoryColor,
  DEFAULT_CATEGORY_COLORS,
  isInactiveStatus,
  MENU_CATEGORIES,
  MENU_CATEGORY_LABELS,
  normalizeColor,
  STATUS_LABELS,
} from "@/lib/labels";
import { useBoundaryDrag } from "./use-boundary-drag";

export type TimelineItem = {
  id: number;
  startMin: number;
  endMin: number;
  status: ReservationStatus;
  customerName: string;
  menu: string;
  /** 先頭メニューのカテゴリ(ブロックの色に使う) */
  category?: string | null;
  /** この予約だけの色(設定済みならカテゴリ色より優先) */
  color?: string | null;
  note?: string | null;
  firstVisit?: boolean;
  staffId?: number | null;
  staffName?: string | null;
  /** 工程(手が空く区間は斜線で表示) */
  segments?: { name: string; startMin: number; endMin: number; free: boolean }[];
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
  /** 2 人以上いるときは担当ごとの列に分ける */
  staff?: { id: number; name: string }[];
  /** カテゴリごとの色(設定 > メニュー) */
  categoryColors?: CategoryColors;
};

const PX_PER_MIN = 1.15;
const MIN_GAP_TO_SHOW = 30;

/** 承認待ち・日時提案中は未確定: 点線 + 淡い黄色〜オレンジで控えめに */
export const isPendingLook = (s: ReservationStatus) => s === "requested" || s === "proposed";

/**
 * 予約ブロックの色。未確定は淡いオレンジ、それ以外は予約ごとの色(あれば) > 先頭メニューのカテゴリ色。
 * 任意の色コードから .tint(globals.css)が淡い背景・枠・文字色を作る。左の太線はその色そのもの
 */
export function blockStyle(item: Pick<TimelineItem, "status" | "category" | "color">, colors: CategoryColors): { className: string; style: React.CSSProperties } {
  if (isPendingLook(item.status)) {
    return { className: "", style: { color: "var(--tag-orange-text)", background: "var(--tag-amber-bg)", borderColor: "var(--tag-orange-border)", borderLeftColor: "var(--tag-orange-text)" } };
  }
  const hex = normalizeColor(item.color) ?? categoryColor(item.category, colors);
  return { className: "tint", style: { ["--c" as string]: hex, borderLeftColor: hex } };
}

/** ヘッダーに出す状態。通常の「予約」は出さず、来店済・施術中・会計済だけ小さく示す */
export function statusBadge(status: ReservationStatus): string | null {
  return status === "booked" || isPendingLook(status) ? null : STATUS_LABELS[status];
}

/** 凡例: カテゴリの色 + 放置・空き・承認待ち */
export function TimelineLegend({ colors, cancelledCount, children }: { colors: CategoryColors; cancelledCount: number; children?: React.ReactNode }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-subtle">
      {MENU_CATEGORIES.map((c) => (
        <span key={c} className="inline-flex items-center gap-1">
          <span className={`inline-block h-3 w-5 rounded-sm border border-l-[3px] ${blockStyle({ status: "booked", category: c }, colors).className}`} style={blockStyle({ status: "booked", category: c }, colors).style} /> {MENU_CATEGORY_LABELS[c]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <span className="step-free inline-block h-3 w-5 rounded-sm border border-border" /> 手が空く
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-3 w-5 rounded-sm border border-dashed border-success/60" /> 空き（タップで予約）
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-3 w-5 rounded-sm border border-dashed" style={{ borderColor: "var(--tag-orange-border)", background: "var(--tag-amber-bg)" }} /> 承認待ち
      </span>
      {children}
      {cancelledCount > 0 && <span className="ml-auto">キャンセル・無断 {cancelledCount}件</span>}
    </div>
  );
}

export function DayTimeline({ date, items, openMin, closeMin, slotStepMin, prevHref, nextHref, closedDay, maxParallel = 2, staff = [], categoryColors = DEFAULT_CATEGORY_COLORS }: Props) {
  const router = useRouter();
  const [now, setNow] = useState<{ date: string; min: number } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  // 工程の境界を上下にドラッグして調整(離したら保存)
  const bd = useBoundaryDrag(PX_PER_MIN, "y");

  // 現在時刻ライン(1分ごとに更新)。SSR とのずれを避けるためマウント後に計算
  useEffect(() => {
    const tick = () => setNow({ date: jstDate(), min: jstMinutes() });
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  const active = items.filter((i) => !isInactiveStatus(i.status));
  const cancelledCount = items.length - active.length;

  const start = Math.floor(Math.min(openMin, ...active.map((i) => i.startMin)) / 60) * 60;
  const end = Math.ceil(Math.max(closeMin, ...active.map((i) => i.endMin)) / 60) * 60;
  const height = (end - start) * PX_PER_MIN;
  const y = (min: number) => (min - start) * PX_PER_MIN;

  // 担当ごとの列(2 人以上のとき)。各列の中で重なった予約をさらに細い列に分ける。担当未定は「未定」列
  const byStaff = staff.length >= 2;
  const columns = byStaff
    ? [...staff.map((s) => ({ id: s.id as number | null, name: s.name })), ...(active.some((i) => i.staffId == null || !staff.some((s) => s.id === i.staffId)) ? [{ id: null, name: "担当未定" }] : [])]
    : [{ id: null, name: "" }];
  const laid = columns.flatMap((col, ci) => {
    const mine = byStaff ? active.filter((i) => (col.id == null ? i.staffId == null || !staff.some((s) => s.id === i.staffId) : i.staffId === col.id)) : active;
    return layoutLanes(mine).map((r) => ({ ...r, col: ci }));
  });
  const colWidth = 100 / columns.length;
  const gaps = closedDay ? [] : freeRanges(active, openMin, closeMin).filter((g) => g.endMin - g.startMin >= MIN_GAP_TO_SHOW);
  const hours: number[] = [];
  for (let m = start; m <= end; m += 60) hours.push(m);

  // 現在時刻: 今日なら常に出す(営業時間の外なら上下の端に寄せる)
  const showNow = now && now.date === date;
  const nowMin = now ? Math.max(start, Math.min(end, now.min)) : start;

  const newHref = (min: number) => {
    const snapped = Math.max(openMin, Math.round(min / slotStepMin) * slotStepMin);
    return `/admin/reservations/new?date=${date}&start=${minToHm(snapped)}`;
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
        <p className="mb-3 rounded-lg border border-border bg-hover px-3 py-2 text-center text-[12px] text-subtle">定休日です</p>
      )}
      {/* 担当ごとの列の見出し(2 人以上のとき) */}
      {byStaff && (
        <div className="mb-1 flex pl-11">
          {columns.map((c, i) => (
            <span key={i} className="truncate px-1 text-center text-[12px] font-medium text-soft" style={{ width: `${colWidth}%` }}>
              {c.name}
            </span>
          ))}
        </div>
      )}
      <div className="relative flex" style={{ height }}>
        {/* 時刻の目盛り */}
        <div className="relative w-11 shrink-0">
          {hours.map((m) => (
            <span key={m} className="absolute -translate-y-1/2 text-[11px] tabular-nums text-muted-foreground" style={{ top: y(m) }}>
              {minToHm(m)}
            </span>
          ))}
        </div>

        <div className="relative flex-1">
          {hours.map((m) => (
            <div key={m} className="absolute inset-x-0 border-t border-line" style={{ top: y(m) }} />
          ))}
          {/* 担当ごとの列の区切り(見出しは上の行) */}
          {byStaff &&
            columns.map((c, i) => (
              <div key={`col-${i}`} className="pointer-events-none absolute inset-y-0 border-l border-dashed border-line first:border-l-0" style={{ left: `${i * colWidth}%`, width: `${colWidth}%` }} />
            ))}
          {/* 営業時間外を薄く */}
          <div className="absolute inset-x-0 bg-hover" style={{ top: 0, height: y(openMin) }} />
          <div className="absolute inset-x-0 bottom-0 bg-hover" style={{ top: y(closeMin) }} />

          {/* 空き時間(タップで予約追加) */}
          {gaps.map((g) => (
            <Link
              key={`gap-${g.startMin}`}
              href={newHref(g.startMin)}
              className="absolute inset-x-1 flex items-center justify-center rounded-lg border border-dashed border-border text-[12px] text-subtle transition-colors hover:border-line-strong hover:bg-hover hover:text-foreground"
              style={{ top: y(g.startMin) + 2, height: Math.max(y(g.endMin) - y(g.startMin) - 4, 18) }}
            >
              空き {minToHm(g.startMin)}–{minToHm(g.endMin)}（{g.endMin - g.startMin}分）＋
            </Link>
          ))}

          {/* 予約ブロック */}
          {laid.map((r) => {
            const top = y(r.startMin);
            const h = Math.max(y(r.endMin) - top, 26);
            const width = colWidth / r.lanes;
            const compact = h < 48;
            const oneLine = h < 40;
            // 横に並んで幅が狭いときは、状態ラベルやメニュー名を省いて名前を優先する(上限超過は赤枠で分かる)
            const narrow = r.lanes > 1;
            // その予約の時間内で、同時進行が上限を超える瞬間があるか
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
                className={`absolute overflow-hidden rounded-md border border-l-[3px] px-2 ${look.className} ${pendingLook ? "border-dashed" : ""} ${r.status === "done" ? "opacity-70" : ""} ${oneLine ? "py-0" : "py-1"} text-left ${over ? "ring-2 ring-danger" : ""}`}
                style={{
                  ...look.style,
                  top: top + 1,
                  height: h - 2,
                  left: `calc(${r.col * colWidth + r.lane * width}% + 2px)`,
                  width: `calc(${width}% - 4px)`,
                }}
                title={`${minToHm(r.startMin)}–${minToHm(r.endMin)} ${r.customerName} 様 ${r.menu}`}
              >
                {/* 工程: 区間ごとに横線で区切り、名前と分数を右端に。手が空く区間は斜線(文字は上に出す) */}
                {segs.map((s, i) => {
                  const sh = y(s.endMin) - y(s.startMin);
                  return (
                    <span
                      key={i}
                      className={`pointer-events-none absolute inset-x-0 flex items-end justify-end pr-1 pb-0.5 text-[10px] ${s.free ? "step-free text-success" : "opacity-80"} ${i > 0 ? "border-t border-current/30" : ""}`}
                      style={{ top: y(s.startMin) - top, height: sh }}
                      title={`${s.name} ${s.endMin - s.startMin}分${s.free ? "（手が空く）" : ""}`}
                    >
                      {sh >= 16 && !narrow && `${s.name} ${s.endMin - s.startMin}分`}
                    </span>
                  );
                })}
                {/* 境界のつまみ(上下にドラッグ。5 分刻み) */}
                {editable &&
                  segs.slice(1).map((s, i) => (
                    <span
                      key={`h${i}`}
                      role="slider"
                      aria-label={`${segs[i].name} と ${s.name} の境界`}
                      aria-valuenow={s.startMin - r.startMin}
                      className="absolute inset-x-0 z-10 h-3 -translate-y-1/2 cursor-row-resize touch-none after:absolute after:inset-x-1/2 after:top-1/2 after:h-0.5 after:w-8 after:-translate-x-1/2 after:-translate-y-1/2 after:rounded-full after:bg-current/60"
                      style={{ top: y(s.startMin) - top }}
                      {...bd.handle(r.id, segs, i)}
                    />
                  ))}
                {/* ヘッダーは顧客名だけ。状態は来店済・施術中・会計済のときだけ小さく */}
                {oneLine ? (
                  <div className="relative flex items-center gap-1.5 truncate text-[12px] leading-5">
                    <span className="truncate font-semibold text-foreground">{r.customerName} 様</span>
                    {r.firstVisit && <span className="shrink-0 text-[10px] text-accent">新規</span>}
                    {badge && !narrow && <span className={`ml-auto shrink-0 text-[10px] ${over ? "font-semibold text-danger" : "opacity-80"}`}>{badge}</span>}
                  </div>
                ) : (
                  <div className="relative">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-sm font-semibold text-foreground">{r.customerName} 様</span>
                      {r.firstVisit && <span className="shrink-0 text-[10px] text-accent">新規</span>}
                      {badge && !(narrow && r.lanes > 2) && (
                        <span className={`ml-auto shrink-0 text-[10px] ${over ? "font-semibold text-danger" : "opacity-80"}`}>{badge}</span>
                      )}
                    </div>
                    {!compact && (
                      <div className="truncate text-[11px] tabular-nums opacity-80">
                        {minToHm(r.startMin)}–{minToHm(r.endMin)}
                      </div>
                    )}
                  </div>
                )}
              </Link>
            );
          })}

          {showNow && (
            <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: y(nowMin) }}>
              <span className="-ml-1 size-2 rounded-full bg-now ring-2 ring-[var(--card)]" />
              <span className="h-px flex-1 bg-now" />
              <span className="rounded-md bg-now px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white">現在 {minToHm(now.min)}</span>
            </div>
          )}
        </div>
      </div>
      {bd.error && (
        <p className="mt-2 flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/5 px-3 py-1.5 text-[12px] text-danger">
          {bd.error}
          <button type="button" className="ml-auto underline" onClick={bd.clearError}>閉じる</button>
        </p>
      )}
      <TimelineLegend colors={categoryColors} cancelledCount={cancelledCount}>
        <span>— 工程の境界（ドラッグで分数を調整）</span>
      </TimelineLegend>
    </div>
  );
}
