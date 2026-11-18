// LP の表示。公開ページ・プレビュー・編集画面で同じ部品を使う(フックを使わないので、サーバーでもブラウザでも描ける)。
// 幅の切り替えはコンテナクエリ(@3xl: など)で行う。編集画面の「スマホ表示」でも、画面幅ではなく枠の幅で切り替わる。
import type { CSSProperties, ReactNode } from "react";
import { LP_FONTS, LP_PALETTES, type LpData, type LpDoc, type LpTheme } from "@/lib/domain/lp";
import { LpFooter, LpSectionView, plainText, type LpTextRender } from "./sections";

/** 配色・書体を CSS 変数にする(セクションはこの変数で色を付ける) */
export function lpThemeStyle(theme: LpTheme): CSSProperties {
  const p = LP_PALETTES[theme.palette];
  return {
    "--lp-bg": p.bg,
    "--lp-surface": p.surface,
    "--lp-fg": p.fg,
    "--lp-muted": p.muted,
    "--lp-line": p.line,
    "--lp-accent": p.accent,
    "--lp-accent-fg": p.accentFg,
    fontFamily: LP_FONTS[theme.font].stack,
    colorScheme: "light",
  } as CSSProperties;
}

/** LP の外枠(配色・書体・コンテナクエリの基準) */
export function LpRoot({ theme, className = "", children }: { theme: LpTheme; className?: string; children: ReactNode }) {
  return (
    <div className={`@container bg-(--lp-bg) text-[16px] leading-[1.8] text-(--lp-fg) antialiased ${className}`} style={lpThemeStyle(theme)} data-lp-root>
      {children}
    </div>
  );
}

export function LpView({ doc, data, text = plainText, className = "" }: { doc: LpDoc; data: LpData; text?: LpTextRender; className?: string }) {
  return (
    <LpRoot theme={doc.theme} className={className}>
      {doc.sections
        .filter((s) => !s.hidden)
        .map((s) => (
          <LpSectionView key={s.id} section={s} data={data} text={text} />
        ))}
      <LpFooter data={data} />
    </LpRoot>
  );
}
