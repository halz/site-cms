"use client";

import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { LpData, LpTheme } from "@/lp/core/doc";
import { lpUsesWebFont } from "@/lp/core/fonts";
import { LpSectionView } from "@/lp/sections/views";
import { LpRoot } from "@/lp/ui/lp-view";
import { plainText } from "@/lp/ui/section-kit";
import { buildTemplateDoc, type LpTemplate } from "@/lp/templates";

/** 縮小表示の元の大きさ(PC の幅 1200px で描いて、上から 900px = 4:3 を切り出す) */
const BASE_W = 1200;
const BASE_H = 900;

/** この部品の中で描画に失敗しても、カードだけが骨組みになる(ほかのカード・選ぶ操作には影響しない) */
class ThumbBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const idCounter = () => {
  let n = 0;
  return () => `p${++n}`;
};

/** 先頭の 2 セクションを、実物の部品で描く(ヘッダーは出さない)。見本の文章・配色のまま */
function ThumbBody({ template, data, width }: { template: LpTemplate; data: LpData; width: number }) {
  const doc = useMemo(() => buildTemplateDoc(template, idCounter()), [template]);
  const sections = doc.sections.slice(0, 2);
  const theme: LpTheme = doc.theme;
  const scale = width / BASE_W;
  return (
    <div inert aria-hidden className="pointer-events-none absolute top-0 left-0 origin-top-left select-none" style={{ width: BASE_W, height: BASE_H, transform: `scale(${scale})` }}>
      <LpRoot theme={theme} className="h-full overflow-hidden">
        {sections.map((s) => (
          <LpSectionView key={s.id} section={s} data={data} text={plainText} styled={theme.style !== undefined} webfont={lpUsesWebFont(theme)} />
        ))}
      </LpRoot>
    </div>
  );
}

/**
 * 見本のカードの縮小表示(4:3)。画面の端から 200px 以内に入ったときだけ描く(それまでは骨組み)。
 * 描けなかったときは、骨組みに見本の名前を出す
 */
export function TemplateThumb({ template, data }: { template: LpTemplate; data: LpData }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);
  const skeleton = (
    <div className="flex size-full items-center justify-center bg-muted text-[12px] text-soft" data-thumb-skeleton>
      {template.label}
    </div>
  );
  return (
    <div ref={ref} className="relative aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted" data-thumb={near ? "ready" : "waiting"}>
      {near && width > 0 ? (
        <ThumbBoundary fallback={skeleton}>
          <ThumbBody template={template} data={data} width={width} />
        </ThumbBoundary>
      ) : (
        <div className="size-full bg-muted" aria-hidden />
      )}
    </div>
  );
}
