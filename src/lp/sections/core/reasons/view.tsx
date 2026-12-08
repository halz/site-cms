// 選ばれる理由
import { cardWidth, centeredCards, EmptyHint, h2, itemAttrs, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";

const pad2 = (n: number) => String(n).padStart(2, "0");

const itemTitle = "text-[17px] leading-snug font-semibold tracking-[0.02em]";

const itemBody = "text-[14px] leading-[1.9] text-(--lp-muted)";


export function Reasons({ section: s, text, editing }: SectionProps<"reasons">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.title.trim() || x.body.trim()));
  if (!items.length && !editing) return null;
  const head = (align: string) => (
    <div className={`flex flex-col gap-4 ${align}`}>
      {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
      {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: "max-w-2xl text-[15px] text-(--lp-muted)" })}
    </div>
  );
  const title = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.title`, value, as: "p", className: itemTitle });
  const body = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.body`, value, as: "p", className: itemBody });
  const empty = !p.items.length && <EmptyHint list="items">理由はサイドバーの「内容」で追加できます</EmptyHint>;

  if (s.variant === "numbered") {
    return (
      <section className={sectionPad}>
        <div className={`${wrap} flex flex-col gap-10`}>
          {head("items-center text-center")}
          {empty}
          <ol className="mx-auto flex w-full max-w-3xl flex-col">
            {items.map(({ item: it, i }, n) => (
              <li key={i} className="grid grid-cols-[3.2em_1fr] gap-4 border-b border-(--lp-line) py-6 first:border-t" {...itemAttrs(editing, "items", i, "理由")}>
                <span className="text-[28px] leading-none font-semibold text-(--lp-accent) tabular-nums">{pad2(n + 1)}</span>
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
      <section className={sectionPad}>
        <div className={`${wrap} grid gap-8 @3xl:grid-cols-[2fr_3fr] @3xl:gap-14`}>
          <div className="border-t-2 border-(--lp-accent) pt-5">{head("items-start text-left")}</div>
          <div className="flex flex-col gap-8 @3xl:pt-5" data-lpm-stagger>
            {empty}
            {items.map(({ item: it, i }, n) => (
              <div key={i} className="flex flex-col gap-2" {...itemAttrs(editing, "items", i, "理由")}>
                <p className="text-[12px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent)">POINT {pad2(n + 1)}</p>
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
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col gap-10`}>
        {head("items-center text-center")}
        {empty}
        <ul className={centeredCards}>
          {items.map(({ item: it, i }, n) => (
            <li key={i} className={`flex flex-col gap-3 rounded-2xl bg-(--lp-surface) p-6 @3xl:p-8 ${cardWidth}`} {...itemAttrs(editing, "items", i, "理由")}>
              <span className="text-[13px] leading-none font-semibold tracking-[0.2em] text-(--lp-accent) tabular-nums">{pad2(n + 1)}</span>
              {title(i, it.title)}
              {body(i, it.body)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

