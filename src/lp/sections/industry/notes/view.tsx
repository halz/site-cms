// 注意事項(P7a)。キャンセル・お支払い・条件など、先にお伝えしたいことを並べる。
// 枠: 1 つの枠に全部を入れ、各項目の頭に「※」(6 件以上は枠の中を 2 列)/ カード: 1 件ずつのカード(重要は左の太い線 + 「重要」の札)/ 開いて読む: HTML の details・summary(重要はあらかじめ開く。1 件だけのときは開閉にせず枠と同じ)
// 重要は、色だけに頼らず「重要」の札の文字でも示す(見出しが空で本文だけの項目も、札を本文の上に出す)。summary は 48px 以上・キーボードで開閉でき、フォーカスの輪郭が見える(lp-industry.css)
// 見出しも本文も空の項目は公開ページでは出さない。見出しだけ・本文だけの項目は、あるものだけ出す(開閉にしない)。重要の印だけが残った空の項目は出さない
import { notesBoxCols, notesCardCols } from "@/lp/core/columns";
import { Disclosure, IndSection, Tag } from "@/lp/ui/industry-kit";
import { EmptyHint, itemAttrs, LEGACY_LOOK, SectionHead, type SectionProps, shownCount, shownItems } from "@/lp/ui/section-kit";
import { type NotesItem, notesFilled } from "./def";

export function Notes({ section: s, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"notes">) {
  const p = s.props;
  const shown = shownItems(p.items, editing, notesFilled);
  if (!shown.length && !editing) return null;
  const n = shownCount(k, p.items.filter(notesFilled).length, shown.length);
  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="NOTICE" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const empty = !p.items.length && <EmptyHint list="items">キャンセルや条件など、先にお伝えしたいことを書きます</EmptyHint>;

  const title = (i: number, it: NotesItem) => {
    if (editing || it.title.trim())
      return (
        <h3 className={`lp-ind-ntitle text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]${k.cls("lp-strong")}`}>
          {text({ sectionId: s.id, path: `items.${i}.title`, value: it.title, as: "span" })}
          {it.important && <Tag k={k} important>重要</Tag>}
        </h3>
      );
    // 見出しが空で本文だけの重要の項目: 見出しにはせず、札だけを本文の上・左端に出す(完全に空の項目は、そもそも出ない)
    return it.important && it.body.trim() ? (
      <div className="lp-ind-ntitle">
        <Tag k={k} important>
          重要
        </Tag>
      </div>
    ) : null;
  };
  const body = (i: number, v: string) => text({ sectionId: s.id, path: `items.${i}.body`, value: v, as: "p", className: `text-[14px] leading-[1.9] text-(--lp-muted) [overflow-wrap:anywhere]${k.cls("lp-body")}` });
  const inner = (i: number, it: NotesItem) => (
    <>
      {title(i, it)}
      {body(i, it.body)}
    </>
  );

  const asBox = s.variant === "box" || (s.variant === "accordion" && n <= 1);
  let content;
  if (asBox) {
    const cols = notesBoxCols(n);
    content = (
      <div className={`lp-ind-nbox rounded-2xl bg-(--lp-surface) p-6${cols === 2 ? " lp-ind-nbox-wide" : ""}`} {...k.at("card")}>
        <ul className="lp-ind-nlist" data-lp-cols={cols}>
          {shown.map(({ item: it, i }) => (
            <li key={i} className="lp-ind-nitem" {...itemAttrs(editing, "items", i, "注意事項")}>
              <span className="lp-ind-nstar" aria-hidden>
                ※
              </span>
              <div className="lp-ind-nitem-body">{inner(i, it)}</div>
            </li>
          ))}
        </ul>
      </div>
    );
  } else if (s.variant === "cards") {
    content = (
      <ul className="lp-ind-flex" data-lp-cols={notesCardCols(n)} {...k.at("gap")}>
        {shown.map(({ item: it, i }) => (
          <li key={i} className="lp-ind-ncard rounded-2xl bg-(--lp-surface) p-6" data-important={it.important ? "" : undefined} {...k.at("card")} {...itemAttrs(editing, "items", i, "注意事項")}>
            <div className="lp-ind-nitem-body">{inner(i, it)}</div>
          </li>
        ))}
      </ul>
    );
  } else {
    content = (
      <div className="lp-ind-acc">
        {shown.map(({ item: it, i }) => {
          const attrs = itemAttrs(editing, "items", i, "注意事項");
          // 見出しと本文の両方があるときだけ開閉にする(片方だけなら、あるものを出す)
          if (!editing && !(it.title.trim() && it.body.trim())) {
            return (
              <div key={i} className="lp-ind-nd lp-ind-nplain" {...attrs}>
                {inner(i, it)}
              </div>
            );
          }
          return (
            <Disclosure key={i} open={it.important} editing={editing} attrs={attrs} summary={title(i, it) ?? <span />}>
              {body(i, it.body)}
            </Disclosure>
          );
        })}
      </div>
    );
  }

  return (
    <IndSection type="notes" k={k}>
      {head}
      {empty}
      {shown.length > 0 && content}
    </IndSection>
  );
}
