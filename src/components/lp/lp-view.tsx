// LP の表示。公開ページ・プレビュー・編集画面で同じ部品を使う(フックを使わないので、サーバーでもブラウザでも描ける)。
// 幅の切り替えはコンテナクエリ(@3xl: など)で行う。編集画面の「スマホ表示」でも、画面幅ではなく枠の幅で切り替わる。
import type { CSSProperties } from "react";
import { LP_FONTS, LP_PALETTES, type LpData, type LpDoc } from "@/lib/domain/lp";
import { LpFooter, LpSectionView, plainText, type LpTextRender } from "./sections";

export function LpView({ doc, data, text = plainText, className = "" }: { doc: LpDoc; data: LpData; text?: LpTextRender; className?: string }) {
  const p = LP_PALETTES[doc.theme.palette];
  const vars = {
    "--lp-bg": p.bg,
    "--lp-surface": p.surface,
    "--lp-fg": p.fg,
    "--lp-muted": p.muted,
    "--lp-line": p.line,
    "--lp-accent": p.accent,
    "--lp-accent-fg": p.accentFg,
    fontFamily: LP_FONTS[doc.theme.font].stack,
    colorScheme: "light",
  } as CSSProperties;
  return (
    <div className={`@container bg-(--lp-bg) text-[16px] leading-[1.8] text-(--lp-fg) antialiased ${className}`} style={vars} data-lp-root>
      {doc.sections
        .filter((s) => !s.hidden)
        .map((s) => (
          <LpSectionView key={s.id} section={s} data={data} text={text} />
        ))}
      <LpFooter data={data} />
    </div>
  );
}
