import { tagStyle, type TagTone } from "@/lib/labels";
import { AvatarImage } from "./avatar-image";

export function Tag({ tone = "neutral", children, className = "" }: { tone?: TagTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={`chip border ${className}`} style={tagStyle(tone)}>
      {children}
    </span>
  );
}

/** 小さな数値タイル(枠線のみ) */
export function Stat({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="stat">
      <p className="flex items-center gap-1.5 text-[12px] leading-none text-soft">
        {icon}
        {label}
      </p>
      <p className={`text-[18px] leading-none font-medium tabular-nums ${accent ? "text-accent" : ""}`}>{value}</p>
    </div>
  );
}

/** eyebrow 見出し付きのブロック */
export function Section({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <div className="mb-2.5 flex min-h-[22px] items-center justify-between gap-2">
        <h3 className="section-title mb-0">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** 参考 UI のセグメントメーター(細かい区切りの棒) */
export function SegmentBar({ value, segments = 17, className = "" }: { value: number; segments?: number; className?: string }) {
  const filled = Math.round(Math.max(0, Math.min(1, value)) * segments);
  return (
    <span className={`flex h-[14px] items-center gap-[2px] rounded-[3px] bg-hover-strong px-[2px] ${className}`} aria-hidden>
      {Array.from({ length: segments }, (_, i) => (
        <span key={i} className={`h-[10px] flex-1 rounded-[1px] ${i < filled ? "bg-primary" : "bg-track"}`} />
      ))}
    </span>
  );
}

/** 詳細パネル: 枠線の箱を 1px 線で区切ったセクションで構成する */
export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-xl border border-border bg-card ${className}`}>{children}</div>;
}

export function PanelSection({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`border-b border-border p-4 last:border-b-0 sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-3.5 flex min-h-[22px] flex-wrap items-center justify-between gap-2">
          {title && <h3 className="section-title mb-0 shrink-0">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** 名前の頭文字タイル(ロゴ代わり) */
/** 頭文字のアイコン。src(LINE のアイコンなど)があれば画像にする */
export function Monogram({ name, size = "md", src }: { name: string; size?: "sm" | "md" | "lg"; src?: string | null }) {
  const cls = {
    sm: "size-6 rounded-md text-[11px]",
    md: "size-8 rounded-lg text-[13px]",
    lg: "size-[50px] rounded-[12px] text-[18px]",
  }[size];
  return (
    <AvatarImage name={name} src={src} className={cls} />
  );
}

/** ラベルと値の行(詳細パネル内) */
export function InfoRow({ icon, label, children }: { icon?: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-1.5 text-[14px] leading-snug">
      <span className="flex w-24 shrink-0 items-center gap-1.5 text-[12px] leading-[20px] text-subtle">
        {icon}
        {label}
      </span>
      <span className="min-w-0 flex-1 whitespace-pre-wrap">{children}</span>
    </div>
  );
}
