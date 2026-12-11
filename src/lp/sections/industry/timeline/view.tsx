// 年表(P7b)。年・題名・本文(・写真)で、創業からの歩みを年ごとに並べる。意味のある順序なので、順序つきの一覧(ol)で出す。order = desc は、DOM も逆順(表示だけでなく読み上げの順も逆)。
// 縦の年表: 左に縦線・点・年(PC は年が左・スマホは題名の上)。9 件以上は 2 列(前半・後半の 2 つの ol)/ 文章: 年の列と文章の連なり(6 件以上かつ 320 字以上は 2 段組)/ 写真つき: 5 件未満は写真(4:3)と文章を左右に割る・5 件以上は 3 列のカード。
// 列数は core/columns.ts(timelineVerticalCols・timelineStoryCols・timelinePhotoCols。新方式は、公開ページに出る件数・字数 = core/rhythm.ts の counts。編集画面で打っている間は固定)。
// 空の扱い: 題名も本文も空の項目は出さない(年だけの項目も出さない)。年が空で題名があるときは、年なしで点と題名だけ。写真つきで写真が無い項目は、写真の面に年を大きく置き、文章側の年は出さない(読み上げ用に見えない年を題名の前に入れる)。
import type { ReactNode } from "react";
import { timelinePhotoCols, timelineStoryCols, timelineVerticalCols } from "@/lp/core/columns";
import { initialOf } from "@/lp/core/industry";
import { altFor } from "@/lp/core/seo-alt";
import { IndSection } from "@/lp/ui/industry-kit";
import { EmptyHint, itemAttrs, type LpLook, LEGACY_LOOK, photoAttrs, SectionHead, type SectionProps, shownCount, shownItems } from "@/lp/ui/section-kit";
import { timeline as def, timelineChars, type TimelineItem, timelineFilled } from "./def";

type Row = { item: TimelineItem; i: number };

export function Timeline({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"timeline">) {
  const p = s.props;
  const spots = def.photos!(p, s.variant);
  const all = shownItems(p.items, editing, timelineFilled);
  if (!all.length && !editing) return null;
  // order = desc: 表示だけ逆順(入力した並びは変えない。編集の場所の番号 i は、入力した並びのまま)
  const shown = p.order === "desc" ? [...all].reverse() : all;
  const pub = p.items.filter(timelineFilled);
  // 列数を決める件数(n)・文章の字数: 新方式は公開ページに出る数(編集画面で打っている間は固定)。従来方式は、画面に並ぶ数
  const n = shownCount(k, pub.length, shown.length);
  const chars = k.styled ? (k.counts?.[1] ?? timelineChars(pub)) : timelineChars(shown.map((x) => x.item));
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="HISTORY" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const empty = !p.items.length && <EmptyHint list="items">年表に載せる出来事はまだありません（年・出来事を書きます）</EmptyHint>;

  const year = (i: number, v: string) => (editing || v.trim() ? text({ sectionId: s.id, path: `items.${i}.year`, value: v, as: "span", className: `lp-ind-tyr${k.cls("lp-latin")}` }) : null);
  const title = (i: number, v: string) =>
    editing || v.trim() ? (
      <h3 className={`text-[17px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-h3")}`}>{text({ sectionId: s.id, path: `items.${i}.title`, value: v, as: "span" })}</h3>
    ) : null;
  const body = (i: number, v: string) => text({ sectionId: s.id, path: `items.${i}.body`, value: v, as: "p", className: `text-[14px] leading-[1.9] text-(--lp-muted) [overflow-wrap:anywhere]${k.cls("lp-body")}` });
  const attrs = (i: number) => itemAttrs(editing, "items", i, "出来事");

  let main: ReactNode = null;
  if (shown.length) {
    if (s.variant === "story") {
      main = (
        <ol className="lp-ind-story" data-lp-cols={timelineStoryCols(n, chars)}>
          {shown.map(({ item: it, i }) => (
            <li key={i} className="lp-ind-sli" {...attrs(i)}>
              {year(i, it.year)}
              <div className="lp-ind-tc">
                {title(i, it.title)}
                {body(i, it.body)}
              </div>
            </li>
          ))}
        </ol>
      );
    } else if (s.variant === "photo") {
      const cols = timelinePhotoCols(n);
      const face = (it: TimelineItem, i: number, kk: number) => <YearFace src={it.image} year={it.year} title={it.title} editing={editing} path={`items.${i}.image`} label={`出来事 ${kk + 1} 番目`} alt={altFor(spots, `items.${i}.image`)} k={k} />;
      // 写真が無いときは、面に年があるので、文章側の年は出さない(読み上げ用に見えない年を、題名の前に入れる)
      const textSide = (it: TimelineItem, i: number) => (
        <div className="lp-ind-tc">
          {it.image ? year(i, it.year) : it.year.trim() && !editing ? <span className="sr-only">{it.year.trim()}</span> : null}
          {title(i, it.title)}
          {body(i, it.body)}
        </div>
      );
      main =
        cols === 1 ? (
          <ol className="lp-ind-tzl" data-lp-cols={1}>
            {shown.map(({ item: it, i }, kk) => (
              <li key={i} className="lp-ind-tz" {...attrs(i)}>
                {face(it, i, kk)}
                {textSide(it, i)}
              </li>
            ))}
          </ol>
        ) : (
          <ol className="lp-ind-flex" data-lp-cols={cols} {...k.at("gap")}>
            {shown.map(({ item: it, i }, kk) => (
              <li key={i} className="lp-ind-wcard lp-ind-pcard rounded-2xl bg-(--lp-surface)" {...k.at("flush")} {...attrs(i)}>
                {face(it, i, kk)}
                <div className="lp-ind-wbody">{textSide(it, i)}</div>
              </li>
            ))}
          </ol>
        );
    } else {
      const item = ({ item: it, i }: Row) => (
        <li key={i} className="lp-ind-tli" {...attrs(i)}>
          <span className="lp-ind-tdot" aria-hidden />
          {year(i, it.year)}
          <div className="lp-ind-tc">
            {title(i, it.title)}
            {body(i, it.body)}
          </div>
        </li>
      );
      const cols = timelineVerticalCols(n);
      if (cols === 2) {
        // 9 件以上: 前半・後半の 2 つの ol(2 つめは続きの番号から)。縦線は列ごとに引く
        const half = Math.ceil(shown.length / 2);
        main = (
          <div className="lp-ind-tl-wrap" data-lp-cols={2}>
            <ol className="lp-ind-tl">{shown.slice(0, half).map(item)}</ol>
            <ol className="lp-ind-tl" start={half + 1}>
              {shown.slice(half).map(item)}
            </ol>
          </div>
        );
      } else {
        main = (
          <div className="lp-ind-tl-wrap" data-lp-cols={1}>
            <ol className="lp-ind-tl" data-solo={shown.length === 1 ? "" : undefined}>
              {shown.map(item)}
            </ol>
          </div>
        );
      }
    }
  }

  return (
    <IndSection type="timeline" k={k}>
      {head}
      {empty}
      {main}
    </IndSection>
  );
}

/**
 * 写真つきの写真の枠(4:3)。写真が無ければ年を大きく置いた面(年も空なら題名の 1 文字目)。面の年は飾り(aria-hidden。読み上げは文章側)。
 * 年が長いとき(5 字以上)は小さめにして折り返す(48px 以上は保つ)
 */
function YearFace({ src, year, title, editing, path, label, alt, k }: { src: string | null; year: string; title: string; editing: boolean; path: string; label: string; alt: string; k: LpLook }) {
  const mark = editing ? photoAttrs(path, label, src === null) : null;
  const big = year.trim() || initialOf(title) || "・";
  return (
    <div className="lp-ind-face lp-ind-yface" {...k.at("img")}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- お客様がアップロードした画像。サイズが決まっていないので img で出す
        <img src={src} alt={alt} className="size-full object-cover" {...mark} />
      ) : (
        <span className={`lp-ind-yface-t${k.cls("lp-latin")}`} data-long={[...big].length > 4 ? "" : undefined} {...(mark ?? { "aria-hidden": true })}>
          {big}
        </span>
      )}
    </div>
  );
}

