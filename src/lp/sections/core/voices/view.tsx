// お客様の声(実際のご感想だけ。見本の声は入れない)
import { cardWidthOf, centeredCards, EmptyHint, h2, Initial, itemAttrs, LEGACY_LOOK, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";

export function Voices({ section: s, text, editing, look: k = LEGACY_LOOK }: SectionProps<"voices">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.text.trim()));
  if (!items.length && !editing) return null;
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
            {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
          </div>
        ) : (
          text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: `${h2} text-center` })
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
          <ul className={centeredCards} {...k.at("gap")}>
            {items.map(({ item: v, i }) => (
              <li key={i} className={`flex flex-col gap-4 rounded-2xl bg-(--lp-bg) p-6 ${cardWidthOf(k)}`} {...k.at("shape")} {...itemAttrs(editing, "items", i, "お客様の声")}>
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

