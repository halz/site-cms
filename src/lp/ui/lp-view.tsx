// LP の表示。公開ページ・プレビュー・編集画面で同じ部品を使う(フックを使わないので、サーバーでもブラウザでも描ける)。
// 幅の切り替えはコンテナクエリ(@3xl: など)で行う。編集画面の「スマホ表示」でも、画面幅ではなく枠の幅で切り替わる。
import { type CSSProperties, Fragment, type ReactNode } from "react";
import { docHasRichLink, fixedCtaLinks, headerLinks, headerView, type LpData, type LpDoc, type LpLayoutId, type LpMotionId, type LpTheme, lpSectionAnchor, parallaxBackdrop } from "@/lp/core/doc";
import { parallaxVars } from "@/lp/core/parallax";
import { planRhythm } from "@/lp/core/rhythm";
import { lpUsesWebFont } from "@/lp/core/fonts";
import { legacyLinkVars, resolveTheme } from "@/lp/core/style";
import { headerFor, isMultiPage, type LpSiteView, resolveFooter } from "@/lp/core/site";
import { LpFixedCta } from "./lp-fixed-cta";
import { LpHeader } from "./lp-header";
import { LpMotion } from "./lp-motion";
import { LpSectionView } from "@/lp/sections/views";
import { LpSiteFooter } from "./lp-footer";
import { LpFooter, plainText, plainTextWith, type LpTextRender } from "./section-kit";

/**
 * 配色・書体を CSS 変数にする(セクションはこの変数で色を付ける)。
 * スタイルがあるページ(新方式)は、トークン(core/style.ts)の全部。従来方式は、これまでの 7 つの色と書体だけ。
 * links = このページはリンクを使っている。従来方式で、リンクの文字色が地・面に対して 4.5:1 に足りない配色(ローズ)だけ、その色を足す(リンクの無いページの HTML は変えない)
 */
export function lpThemeStyle(theme: LpTheme, links = false): CSSProperties {
  const look = resolveTheme(theme);
  return {
    ...look.vars,
    ...(links ? legacyLinkVars(theme) : null),
    fontFamily: look.fontFamily,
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
  links = false,
  children,
}: {
  theme: LpTheme;
  className?: string;
  motion?: LpMotionId;
  layout?: LpLayoutId;
  backdrop?: string | null;
  /** このページは、文章の中にリンクを使っている(従来方式のリンクの文字色。lpThemeStyle) */
  links?: boolean;
  children: ReactNode;
}) {
  const parallax = layout === "parallax";
  const { attrs, webCss } = resolveTheme(theme);
  const clear = parallax && theme.parallax.cardClear > 0;
  return (
    <div
      className={`@container bg-(--lp-bg) text-[16px] leading-[1.8] text-(--lp-fg) antialiased ${className}`}
      style={parallax ? { ...lpThemeStyle(theme, links), ...parallaxVars(theme.parallax) } : lpThemeStyle(theme, links)}
      data-lp-root
      {...attrs}
      data-lp-motion={motion && motion !== "none" ? motion : undefined}
      data-lp-layout={parallax ? "parallax" : undefined}
      data-lp-backdrop={parallax ? (backdrop ? "photo" : "color") : undefined}
      data-lp-card-clear={clear ? "" : undefined}
      data-lp-card-glass={clear && theme.parallax.cardBlur ? "" : undefined}
      // パララックスの背景の動き(奥行き)。カードの動きと違い、編集画面でも出す(lp-parallax.css)
      data-lpp-depth={parallax && theme.motion !== "none" ? theme.motion : undefined}
    >
      {/* Web フォント(スタイルがあり、書体が「スタイルの書体」のページだけ)。スタイルごとに別の CSS。precedence は付けない(付けると <head> に残り続け、
          編集画面でスタイルを替えたあとも前のスタイルのフォントの宣言が残って、端末標準の並びの中の同じ名前(Noto Sans JP など)まで Web フォントになる)。
          ルートの先頭に置くので、表示をふさぐのは本文より前(スタイルの CSS は 1 年キャッシュ) */}
      {webCss && <link rel="stylesheet" href={webCss} />}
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

/**
 * motion = 設定の動きを付ける(公開ページ・プレビュー)。
 * ヘッダー(スクロールすると上に出る帯)があれば先頭に置き、ページ内のリンクの行き先のセクションの前に目印(lp-anchor)を置く。
 * site = サイト共通のナビとフッター。ページ間のナビ(site.nav.mode === "pages")のときだけ、ヘッダーのリンクをページどうしのリンクにし、
 * 「本文へ移動」・<main>・複数ページ用のフッターを足す。渡さない・ページ内のリンクのままのときは、これまでと同じ出力(1 バイトも変えない)
 */
export function LpView({ doc, data, text: textProp, className = "", motion = false, site }: { doc: LpDoc; data: LpData; text?: LpTextRender; className?: string; motion?: boolean; site?: LpSiteView }) {
  // 文章の描き方: 渡されなければ公開ページ・プレビューの描き方(文章の中のページへのリンクは、site の行き先で URL に直す)
  const text = textProp ?? (site?.pageLinks ? plainTextWith(site.pageLinks) : plainText);
  const moving = motion && doc.theme.motion !== "none";
  const styled = doc.theme.style !== undefined;
  const pagesMode = site?.nav.mode === "pages";
  // 共通設定を使うサイト(lp-site があり、公開ページが 2 つ以上)は、ヘッダーの見た目を全ページ共通の設定にする(ページごとの「ヘッダーを出さない」も効かせない)。ページ内のリンクだけはページごと
  const multi = site !== undefined && isMultiPage(site);
  const hd = headerFor(doc, site);
  const links = hd.enabled && !pagesMode ? headerLinks({ header: hd, sections: doc.sections }) : [];
  const anchored = new Set(links.map((l) => l.id));
  // ページ間のナビでは、「最初の画面を過ぎたら」を選べない(最初の画面にナビが出ず、行き先が分からないため)。保存済みの値が hero なら、描くときだけ always にする
  const header = pagesMode && hd.show === "hero" ? { ...hd, show: "always" as const } : hd;
  // 余白・帯(新方式だけ): ページの上から、内容の量で決める(core/rhythm.ts)
  const rhythm = styled ? planRhythm(doc.sections, data, { parallax: doc.theme.layout === "parallax" }) : null;
  const sections = doc.sections
    .filter((s) => !s.hidden)
    .map((s) => (
      <Fragment key={s.id}>
        {anchored.has(s.id) && <span id={lpSectionAnchor(s.id)} className="lp-anchor" aria-hidden />}
        <LpSectionView section={s} data={data} text={text} styled={styled} webfont={lpUsesWebFont(doc.theme)} rhythm={rhythm?.get(s.id)} />
      </Fragment>
    ));
  // 共通フッター(ひとこと・営業時間・SNS など)は共通設定を使うサイトなら、ナビが「ページの中のリンク」でも使う(ページの一覧だけは、ページ間のナビのときだけ)
  const footer = site && multi ? resolveFooter(site.footer, site.nav, data) : null;
  return (
    <>
      <LpRoot
        theme={doc.theme}
        className={className}
        motion={moving ? doc.theme.motion : undefined}
        layout={doc.theme.layout}
        backdrop={parallaxBackdrop(doc.sections)}
        links={docHasRichLink(doc)}
      >
        {hd.enabled && (
          <LpHeader header={header} view={headerView(hd, data)} links={links} motion={doc.theme.motion} pages={pagesMode && site ? { items: site.nav.items, fit: site.nav.fit } : undefined} />
        )}
        {pagesMode && hd.enabled && header.show === "always" && <div className="lp-header-spacer" data-style={hd.style} aria-hidden />}
        {pagesMode && doc.theme.layout !== "parallax" ? (
          // <main> は display: contents(箱を作らない)。動きの CSS とスクリプトは、<main> の直下のセクションも見る。
          // パララックスは、カード・背景の CSS とスクリプトが「ルートの直下のセクション」を前提にしているので、<main> で包まず、行き先の目印だけを置く
          <main className="contents">
            <span id="lp-main" tabIndex={-1} className="lp-anchor" />
            {sections}
          </main>
        ) : (
          <>
            {pagesMode && <span id="lp-main" tabIndex={-1} className="lp-anchor" />}
            {sections}
          </>
        )}
        {multi ? footer && <LpSiteFooter content={footer} /> : <LpFooter data={data} />}
        {/* 画面に固定する予約・連絡ボタン(スマホの下の帯・パソコンの右端のタブ)。保存済みのページは「出さない」なので、何も増えない */}
        <LpFixedCta mode={doc.fixedCta.mode} links={fixedCtaLinks(doc.fixedCta, data)} />
      </LpRoot>
      {moving && <LpMotion />}
    </>
  );
}
