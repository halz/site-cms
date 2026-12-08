"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "@/lp/host/ui";
import { LpRoot } from "@/lp/ui/lp-view";
import { LpSectionView } from "@/lp/sections/views";
import { plainText } from "@/lp/ui/section-kit";
import type { LpData, LpSection, LpTheme } from "@/lp/core/doc";
import { lpUsesWebFont } from "@/lp/core/fonts";

export type Device = "pc" | "sp";

/** 要素の幅(px)。縮小表示の倍率を決めるのに使う */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/**
 * セクションの縮小表示。いまの文章・写真・配色のまま、実物と同じ部品で描いて縮める。
 * device = PC の幅(1200px)かスマホの幅(390px)で描く
 */
export function SectionThumb({
  section,
  data,
  theme,
  device,
  label,
  active = false,
  onClick,
}: {
  section: LpSection;
  data: LpData;
  theme: LpTheme;
  device: Device;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  const [ref, measured] = useWidth<HTMLDivElement>();
  // 幅を測れるまでは、PC のサイドバーでのおおよその幅で描く(開いた瞬間に空白にならないように)
  const w = measured || 340;
  const base = device === "sp" ? 390 : 1200;
  const h = device === "sp" ? Math.round(w * 0.95) : Math.round(w * 0.56);
  return (
    <button type="button" onClick={onClick} aria-pressed={active} aria-label={label} className="group block w-full text-left">
      <div
        ref={ref}
        className={`relative overflow-hidden rounded-lg border bg-white transition-shadow ${active ? "border-primary ring-2 ring-primary" : "border-border group-hover:border-line-strong group-hover:shadow-card"}`}
        style={{ height: h }}
      >
        {/* 枠より短いデザインでも、下に白い帯が出ないよう、枠の高さいっぱいまで地の色で埋める */}
        <div inert className="pointer-events-none absolute top-0 left-0 origin-top-left select-none" style={{ width: base, height: h / (w / base), transform: `scale(${w / base})` }}>
          <LpRoot theme={theme} className="min-h-full">
            <LpSectionView section={section} data={data} text={plainText} styled={theme.style !== undefined} webfont={lpUsesWebFont(theme)} />
          </LpRoot>
        </div>
        {active && (
          <span className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-primary">
            <CheckIcon className="size-3" />
          </span>
        )}
      </div>
      <span className={`mt-1.5 block text-[12px] leading-tight ${active ? "font-medium text-foreground" : "text-soft group-hover:text-foreground"}`}>{label}</span>
    </button>
  );
}
