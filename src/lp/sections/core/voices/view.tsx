// お客様の声(実際のご感想だけ。見本の声は入れない)
import { cardCols } from "@/lp/core/columns";
import { GoogleReviewsSection } from "@/lp/ui/google-reviews";
import { Headline, centeredCards, EmptyHint, h2, Initial, itemAttrs, LEGACY_LOOK, sectionPad, type SectionProps, shownItems, wrap, cardWidthN, colsAttr, shownCount } from "@/lp/ui/section-kit";

// 引用のセクション: 本文のある口コミが 0 件(places-reviews.tsx の empty)なら丸ごと隠す。
// パララックスはカード(セクション)が面の色なので、中のカードは地の色にする(指定が無いと --lp-card-bg = 面の色で背景に溶ける)
const QUOTE_CLASS = `${sectionPad} bg-(--lp-surface) has-data-[lp-places=empty]:hidden in-data-[lp-layout=parallax]:*:[--lp-card-bg:var(--lp-bg)]`;

export function Voices({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"voices">) {
  const p = s.props;
  // Google の口コミを引用: カードと必ず出す表示は「Google の口コミ」の初めの設定と同じ。手で入れた声と注記は出さない(使えないときも、代わりに出さない)
  if (p.source === "google") {
    const label = "Google で口コミを見る";
    return <GoogleReviewsSection section={s} data={data} text={text} editing={editing} look={k} count={p.googleCount ?? 3} sort="rating" showSummary showNames linkLabel={label} linkNode={label} className={QUOTE_CLASS} cardBg="bg-(--lp-bg)" />;
  }
  const items = shownItems(p.items, editing, (x) => Boolean(x.text.trim()));
  if (!items.length && !editing) return null;
  // 列数を決める個数(nc): 新方式は「公開ページに出る個数」(core/rhythm.ts の counts。編集画面で打っている間は固定)
  const nc = shownCount(k, p.items.filter((x) => x.text.trim()).length, items.length);
  const quote = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.text`, value, as: "p", className: `text-[15px] leading-[1.9]${k.cls("lp-body")}` });
  const who = (i: number, name: string, attribute: string) => (
    <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
      {text({ sectionId: s.id, path: `items.${i}.name`, value: name, as: "span", className: `font-semibold${k.cls("lp-strong")}` })}
      {text({ sectionId: s.id, path: `items.${i}.attribute`, value: attribute, as: "span", className: "text-(--lp-muted)" })}
    </p>
  );
  // ふきだし: 新方式は角丸をトークン(--lp-r-card)に、しっぽ側の角だけ直角にする
  const bubble = (i: number) =>
    k.styled
      ? `rounded-(--lp-r-card) bg-(--lp-bg) px-5 py-4 text-left ${i % 2 ? "rounded-br-none" : "rounded-bl-none"}`
      : `rounded-3xl bg-(--lp-bg) px-5 py-4 text-left ${i % 2 ? "rounded-br-md" : "rounded-bl-md"}`;
  return (
    <section className={`${sectionPad} bg-(--lp-surface)`} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {k.styled ? (
          // 見出しだけのまとまり(寄せ・下の飾りはスタイルが決める)
          <div className="flex flex-col items-center" {...k.at("head")}>
            <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
          </div>
        ) : (
          <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: `${h2} text-center` })}</Headline>
        )}
        {!p.items.length && <EmptyHint list="items">実際にいただいたご感想を、ご本人の了承を得て、追加してください</EmptyHint>}
        {s.variant === "bubbles" ? (
          <ul className="mx-auto flex w-full max-w-3xl flex-col gap-8">
            {items.map(({ item: v, i }) => (
              <li key={i} className={`flex items-end gap-3 ${i % 2 ? "flex-row-reverse text-right" : ""}`} {...itemAttrs(editing, "items", i, "お客様の声")}>
                <Initial name={v.name} className="size-11 shrink-0 rounded-full bg-(--lp-bg) text-[16px]" />
                <div className="flex max-w-[85%] flex-col gap-2">
                  <div className={bubble(i)}>{quote(i, v.text)}</div>
                  <div className={i % 2 ? "self-end" : ""}>{who(i, v.name, v.attribute)}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className={centeredCards} {...k.at("gap")} {...colsAttr(k, cardCols(nc))}>
            {items.map(({ item: v, i }) => (
              <li key={i} className={`flex flex-col gap-4 rounded-2xl bg-(--lp-bg) p-6 ${cardWidthN(k, nc)}`} {...k.at("shape")} {...itemAttrs(editing, "items", i, "お客様の声")}>
                <span className="text-[40px] leading-[0.6] text-(--lp-accent)" aria-hidden>
                  “
                </span>
                {quote(i, v.text)}
                <div className="mt-auto border-t border-(--lp-line) pt-3">{who(i, v.name, v.attribute)}</div>
              </li>
            ))}
          </ul>
        )}
        {text({ sectionId: s.id, path: "note", value: p.note, as: "p", className: `text-center text-[12px] text-(--lp-muted)${k.cls("lp-aligned")}` })}
      </div>
    </section>
  );
}

