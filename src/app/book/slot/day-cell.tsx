import Link from "next/link";
import type { DayStatus } from "@/lib/domain/booking";

export type DayInfo = { date: string; starts: number[]; status: DayStatus };

/** 日のマス(月・週どちらのカレンダーでも同じ見た目のルール) */
export function DayCell({ d, href, selected, today, dim, tall, phone }: { d: DayInfo; href: string; selected: boolean; today: boolean; dim?: boolean; tall?: boolean; phone?: boolean }) {
  const n = d.starts.length;
  const clickable = d.status === "open";
  const rest = d.status === "closed" || d.status === "holiday";
  const day = Number(d.date.slice(8));
  const base = `relative flex flex-col items-center justify-start gap-1 rounded-xl border text-center transition-colors ${tall ? "min-h-[64px] py-1.5" : "py-2"}`;
  const tone = selected ? "border-primary bg-accent-soft" : rest ? "border-danger/40 bg-danger/10" : "border-border bg-card";
  const state = clickable ? "hover:bg-hover" : "pointer-events-none";
  const fade = dim || d.status === "past" || d.status === "beyond" ? "opacity-40" : "";
  const content = (
    <>
      <span className={`text-[15px] leading-none font-medium tabular-nums ${rest ? "text-danger" : ""} ${today ? "underline decoration-2 underline-offset-4" : ""}`}>{day}</span>
      {rest ? (
        <span className="rounded-full border-2 border-danger px-1 py-px text-[9px] leading-tight font-semibold whitespace-nowrap text-danger">{d.status === "closed" ? "定休日" : "休業"}</span>
      ) : d.status === "open" && phone ? (
        <span className="rounded-full border border-accent px-1 py-px text-[9px] leading-tight font-semibold whitespace-nowrap text-accent">要電話</span>
      ) : d.status === "open" ? (
        <span className="text-[13px] leading-none text-accent">{n >= 4 ? "◎" : "○"}</span>
      ) : d.status === "full" ? (
        <span className="text-[13px] leading-none text-subtle">×</span>
      ) : (
        <span className="text-[13px] leading-none text-transparent">·</span>
      )}
    </>
  );
  const cls = `${base} ${tone} ${state} ${fade}`;
  if (!clickable) {
    return (
      <div aria-disabled className={cls} aria-label={`${d.date} ${LABEL[d.status]}`}>
        {content}
      </div>
    );
  }
  return (
    <Link href={href} aria-current={selected ? "date" : undefined} className={cls}>
      {content}
    </Link>
  );
}

const LABEL: Record<DayStatus, string> = {
  closed: "定休日",
  holiday: "休業",
  past: "受付終了",
  beyond: "受付期間外",
  full: "空きなし",
  open: "空きあり",
};

export function Legend() {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-subtle">
      <span>
        <span className="text-accent">◎</span> 空きあり
      </span>
      <span>
        <span className="text-accent">○</span> 残りわずか
      </span>
      <span>× 空きなし</span>
      <span className="inline-flex items-center gap-1">
        <span className="rounded-full border-2 border-danger px-1 text-[9px] font-semibold text-danger">定休日</span>
        定休日・休業
      </span>
    </p>
  );
}
