// Google の口コミの出し方(カード・必ず出す表示)。セクション「Google の口コミ」と、引用を選んだ「お客様の声」で同じものを使う
import type { ReactNode } from "react";
import { cardCols } from "@/lp/core/columns";
import { type LpReview, type LpSectionOf, pickReviews, type ReviewsProps } from "@/lp/core/doc";
import type { LpSources } from "@/lp/core/sources";
import { PLACES_REVIEW_COUNT } from "@/lp/sections/social/reviews/def";
import { PlacesReviews } from "@/lp/ui/places-reviews";
import { Headline, centeredCards, EmptyHint, h2, type LpLook, type LpTextRender, wrap, cardWidthN, colsAttr } from "@/lp/ui/section-kit";

function Stars({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span className={`tracking-[0.12em] ${className}`} aria-label={`星 ${n} つ（5 段階）`}>
      <span className="text-[#e8a317]">{"★".repeat(n)}</span>
      <span className="text-(--lp-line)">{"★".repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}

const reviewMonth = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}年${d.getMonth() + 1}月`;
};

type Props = {
  section: LpSectionOf<"reviews"> | LpSectionOf<"voices">;
  data: Pick<LpSources, "googleReviews">;
  text: LpTextRender;
  editing?: boolean;
  look: LpLook;
  count: number;
  sort: ReviewsProps["sort"];
  showSummary: boolean;
  showNames: boolean;
  /** リンクの文字(空 = ビジネスプロフィールの道ではリンクを出さない)と、サーバー側・編集画面で描くときの中身 */
  linkLabel: string;
  linkNode: ReactNode;
  scroll?: boolean;
  /** セクションの class と、カードの地の色(セクションの地と反対の色) */
  className: string;
  cardBg?: string;
  /** 見出しのまとまりの最後に足すもの(説明文) */
  children?: ReactNode;
};

export function GoogleReviewsSection({ section: s, data, text, editing, look: k, count, sort, showSummary, showNames, linkLabel, linkNode, scroll = false, className, cardBg, children }: Props) {
  const p = s.props;
  const g = data.googleReviews;
  const places = g?.via === "places";
  const items = g && !places ? pickReviews(g.items, sort, count) : [];
  if (!items.length && !places && !editing) return null;
  const placesCount = Math.min(count, PLACES_REVIEW_COUNT);
  // Places の道で、ブラウザが口コミを取って描くのは公開ページだけ
  const live = places && g.load && !editing;
  const scrollList = "flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 @3xl:px-10";
  const scrollItem = "w-[80%] shrink-0 snap-start @3xl:w-[340px]";
  const card = (r: LpReview) => (
    <article className={`flex h-full flex-col gap-3 rounded-2xl ${cardBg ?? "bg-(--lp-surface)"} p-6`} {...k.at("card")}>
      <Stars n={r.stars} className="text-[15px]" />
      <p className={`line-clamp-[8] text-[14px] leading-[1.9] whitespace-pre-line${k.cls("lp-body")}`}>{r.text}</p>
      <p className="mt-auto flex items-center justify-between gap-3 pt-2 text-[12px] text-(--lp-muted)">
        <span className="truncate">{showNames && r.name ? r.name : "Google のユーザー"}</span>
        <span className={`shrink-0 tabular-nums${k.cls("lp-time")}`}>{reviewMonth(r.date)}</span>
      </p>
    </article>
  );
  return (
    <section className={className} {...k.at("sec")}>
      <div className={`${scroll ? "" : wrap} flex flex-col gap-8`} {...k.at("stack")}>
        <div className={`flex flex-col items-center gap-3 text-center ${scroll ? wrap : ""}`} {...k.at("head")}>
          <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
          {showSummary && g?.average != null && (
            <p className="flex items-center gap-2 text-[15px]">
              <Stars n={Math.round(g.average)} />
              <span className={`font-semibold tabular-nums${k.cls("lp-latin")}`}>{g.average.toFixed(1)}</span>
              {g.total != null && <span className="text-(--lp-muted)">（Google の口コミ {g.total.toLocaleString()} 件）</span>}
            </p>
          )}
          {children}
        </div>
        {!items.length && !places && (
          <EmptyHint>
            {g ? "本文のある Google の口コミがまだありません。口コミが届くと、ここに並びます" : "設定 → Google 連携 で、お店の場所を選ぶ（提供側の API キーと、この方式をオンにすることが必要）か、Google ビジネスプロフィールを接続すると、口コミが並びます"}
          </EmptyHint>
        )}
        {places &&
          (live ? (
            <PlacesReviews
              count={placesCount}
              showSummary={showSummary}
              wrapClass={scroll ? wrap : ""}
              listClass={scroll ? scrollList : centeredCards}
              listAttrs={{ ...k.at("gap"), ...(scroll ? { "data-lpm-row": true } : colsAttr(k, cardCols(placesCount))) }}
              itemClass={scroll ? scrollItem : cardWidthN(k, placesCount)}
              cardAttrs={k.at("card")}
              textClass={{ body: k.cls("lp-body"), time: k.cls("lp-time"), number: k.cls("lp-latin") }}
              url={g.url}
              linkLabel={linkLabel.trim() || "Google で口コミを見る"}
              // クライアントへ渡す値は HTML に入るので、「Google の口コミ」の HTML を変えないよう、色を変えるときだけ渡す
              {...(cardBg ? { cardBg } : {})}
            />
          ) : (
            <p className={`rounded-2xl border border-dashed border-(--lp-line) p-6 text-center text-[13px] text-(--lp-muted) ${scroll ? "mx-6" : ""}`}>
              {g.paused ? "公開ページには、Google へのリンクだけが出ます（口コミは出ません）" : `公開ページで、Google マップの口コミが最大 ${PLACES_REVIEW_COUNT} 件入ります`}
            </p>
          ))}
        {items.length > 0 &&
          (scroll ? (
            <ul className={scrollList} {...k.at("gap")} data-lpm-row>
              {items.map((r) => (
                <li key={r.id} className={scrollItem}>
                  {card(r)}
                </li>
              ))}
            </ul>
          ) : (
            <ul className={centeredCards} {...k.at("gap")} {...colsAttr(k, cardCols(items.length))}>
              {items.map((r) => (
                <li key={r.id} className={cardWidthN(k, items.length)}>
                  {card(r)}
                </li>
              ))}
            </ul>
          ))}
        {/* Places の道の公開ページでは、リンクと出どころは PlacesReviews が出す */}
        {!live && (
          <div className={`flex flex-col items-center gap-2 ${scroll ? wrap : ""}`}>
            {g?.url && (editing || places || linkLabel.trim()) && (
              <a href={g.url} target="_blank" rel="noopener noreferrer" className={`${s.type === "voices" ? "inline-flex min-h-11 items-center " : ""}text-[14px] font-semibold text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4`}>
                {/* Places の道は、空でも公開ページにリンクが出る。プレビューにも同じ文字を出す */}
                {places && !editing && !linkLabel.trim() ? "Google で口コミを見る" : linkNode}
              </a>
            )}
            {/* 出どころの表示(Google の口コミであること) */}
            {items.length > 0 && <p className="text-[11px] text-(--lp-muted)">口コミは Google より（{sort === "rating" ? "新しい口コミの中から評価の高い順" : "新しい順"}）</p>}
          </div>
        )}
      </div>
    </section>
  );
}

