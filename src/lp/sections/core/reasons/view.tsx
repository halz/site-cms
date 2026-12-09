// 選ばれる理由
import { cardCols } from "@/lp/core/columns";
import { LeadHint, Headline, centeredCards, EmptyHint, h2, itemAttrs, LEGACY_LOOK, sectionPad, type SectionProps, shownItems, wrap, cardWidthN, colsAttr, shownCount } from "@/lp/ui/section-kit";

const pad2 = (n: number) => String(n).padStart(2, "0");

const itemTitle = "text-[17px] leading-snug font-semibold tracking-[0.02em]";

const itemBody = "text-[14px] leading-[1.9] text-(--lp-muted)";


export function Reasons({ section: s, text, editing, look: k = LEGACY_LOOK }: SectionProps<"reasons">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.title.trim() || x.body.trim()));
  if (!items.length && !editing) return null;
  // 列数を決める個数(nc): 新方式は「公開ページに出る個数」(core/rhythm.ts の counts。編集画面で打っている間は固定)
  const nc = shownCount(k, p.items.filter((x) => x.title.trim() || x.body.trim()).length, items.length);
  // 見出しのまとまりの寄せ・飾りはスタイルが決める(head)。左寄せの 2 段組(split)は、いまの左寄せのまま(印なし)
  const head = (align: string, centered = true) => (
    <div className={`flex flex-col gap-4 ${align}`} {...(centered ? k.at("head") : null)}>
      <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
      {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-2xl text-[15px] text-(--lp-muted)${k.cls("lp-lead")}` })}
      <LeadHint look={k} editing={editing} heading={p.heading} lead={p.lead} />
    </div>
  );
  const title = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.title`, value, as: "p", className: `${itemTitle}${k.cls("lp-h3")}` });
  const body = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.body`, value, as: "p", className: `${itemBody}${k.cls("lp-body")}` });
  const empty = !p.items.length && <EmptyHint list="items">理由はまだありません</EmptyHint>;

  if (s.variant === "numbered") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
          {head("items-center text-center")}
          {empty}
          <ol className="mx-auto flex w-full max-w-3xl flex-col">
            {items.map(({ item: it, i }, n) => (
              <li key={i} className="grid grid-cols-[3.2em_1fr] gap-4 border-b border-(--lp-line) py-6 first:border-t" {...k.at("row")} {...itemAttrs(editing, "items", i, "理由")}>
                <span className={`text-[28px] leading-none font-semibold text-(--lp-accent) tabular-nums${k.cls("lp-num")}`}>{pad2(n + 1)}</span>
                <div className="flex flex-col gap-2">
                  {title(i, it.title)}
                  {body(i, it.body)}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }
  if (s.variant === "split") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} grid gap-8 @3xl:grid-cols-[2fr_3fr] @3xl:gap-14`}>
          <div className="border-t-2 border-(--lp-accent) pt-5">{head("items-start text-left", false)}</div>
          <div className="flex flex-col gap-8 @3xl:pt-5" {...k.at("gap")} data-lpm-stagger>
            {empty}
            {items.map(({ item: it, i }, n) => (
              <div key={i} className="flex flex-col gap-2" {...itemAttrs(editing, "items", i, "理由")}>
                {k.styled ? (
                  // 番号の形(丸・漢数字の枠など)は「番号」だけに当てる(「POINT」まで丸に入れない)
                  <p className="flex items-center gap-2 text-[12px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent) lp-latin">
                    {k.web ? (
                      <>
                        <span className="lp-step">POINT</span>{" "}
                      </>
                    ) : (
                      "POINT "
                    )}
                    <span className="lp-num">{pad2(n + 1)}</span>
                  </p>
                ) : (
                  <p className="text-[12px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent)">POINT {pad2(n + 1)}</p>
                )}
                {title(i, it.title)}
                {body(i, it.body)}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {head("items-center text-center")}
        {empty}
        <ul className={centeredCards} {...k.at("gap")} {...colsAttr(k, cardCols(nc))}>
          {items.map(({ item: it, i }, n) => (
            <li key={i} className={`flex flex-col gap-3 rounded-2xl bg-(--lp-surface) p-6 @3xl:p-8 ${cardWidthN(k, nc)}`} {...k.at("card")} {...itemAttrs(editing, "items", i, "理由")}>
              <span className={`text-[13px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent) tabular-nums${k.cls("lp-num")}`}>{pad2(n + 1)}</span>
              {title(i, it.title)}
              {body(i, it.body)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

