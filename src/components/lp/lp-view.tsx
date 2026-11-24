// LP の表示。公開ページ・プレビュー・編集画面で同じ部品を使う(フックを使わないので、サーバーでもブラウザでも描ける)。
// 幅の切り替えはコンテナクエリ(@3xl: など)で行う。編集画面の「スマホ表示」でも、画面幅ではなく枠の幅で切り替わる。
import type { CSSProperties, ReactNode } from "react";
import { LP_FONTS, LP_PALETTES, type LpData, type LpDoc, type LpLayoutId, type LpMotionId, type LpTheme, parallaxBackdrop } from "@/lib/domain/lp";
import { parallaxVars } from "@/lib/domain/lp-parallax";
import { LpMotion } from "./lp-motion";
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

/**
 * LP の外枠(配色・書体・コンテナクエリの基準)。
 * motion を渡すと動きを付ける(lp-motion.css)。編集画面・デザイン案の縮小表示では渡さない。
 * layout = "parallax" のときは、背景(backdrop = メインビジュアルの写真。無ければ配色の色)を先頭に敷き、セクションをカードにする(lp-parallax.css)。
 * 写真の位置・大きさ、カードの透過度は theme.parallax(CSS 変数と data-lp-card-clear / data-lp-card-glass)。
 * デザイン案の縮小表示(セクション 1 つだけ)では渡さない
 */
export function LpRoot({
  theme,
  className = "",
  motion,
  layout,
  backdrop = null,
  children,
}: {
  theme: LpTheme;
  className?: string;
  motion?: LpMotionId;
  layout?: LpLayoutId;
  backdrop?: string | null;
  children: ReactNode;
}) {
  const parallax = layout === "parallax";
  const clear = parallax && theme.parallax.cardClear > 0;
  return (
    <div
      className={`@container bg-(--lp-bg) text-[16px] leading-[1.8] text-(--lp-fg) antialiased ${className}`}
      style={parallax ? { ...lpThemeStyle(theme), ...parallaxVars(theme.parallax) } : lpThemeStyle(theme)}
      data-lp-root
      data-lp-motion={motion && motion !== "none" ? motion : undefined}
      data-lp-layout={parallax ? "parallax" : undefined}
      data-lp-backdrop={parallax ? (backdrop ? "photo" : "color") : undefined}
      data-lp-card-clear={clear ? "" : undefined}
      data-lp-card-glass={clear && theme.parallax.cardBlur ? "" : undefined}
      // パララックスの背景の動き(奥行き)。カードの動きと違い、編集画面でも出す(lp-parallax.css)
      data-lpp-depth={parallax && theme.motion !== "none" ? theme.motion : undefined}
    >
      {parallax && <LpBackdrop src={backdrop} />}
      {children}
    </div>
  );
}

/** パララックスの背景(画面に固定。写真が無ければ配色の色) */
function LpBackdrop({ src }: { src: string | null }) {
  return (
    <div className="lp-backdrop" aria-hidden>
      <div className="lp-backdrop-layer">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- お店がアップロードした写真(ページの最初に見える大きな写真なので、先に読み込む)
          <img src={src} alt="" className="lp-backdrop-img" fetchPriority="high" />
        ) : (
          <div className="lp-backdrop-fill" />
        )}
      </div>
      <div className="lp-backdrop-shade" />
    </div>
  );
}

/** motion = 設定の動きを付ける(公開ページ・プレビュー) */
export function LpView({ doc, data, text = plainText, className = "", motion = false }: { doc: LpDoc; data: LpData; text?: LpTextRender; className?: string; motion?: boolean }) {
  const moving = motion && doc.theme.motion !== "none";
  return (
    <>
      <LpRoot
        theme={doc.theme}
        className={className}
        motion={moving ? doc.theme.motion : undefined}
        layout={doc.theme.layout}
        backdrop={parallaxBackdrop(doc.sections)}
      >
        {doc.sections
          .filter((s) => !s.hidden)
          .map((s) => (
            <LpSectionView key={s.id} section={s} data={data} text={text} />
          ))}
        <LpFooter data={data} />
      </LpRoot>
      {moving && <LpMotion />}
    </>
  );
}
