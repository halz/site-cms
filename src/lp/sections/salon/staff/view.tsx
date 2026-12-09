// スタッフ紹介(名前・役職は「設定 → スタッフ」から)
import { cardCols } from "@/lp/core/columns";
import { staffForLp } from "@/lp/core/doc";
import { instagramProfileUrl } from "@/lp/host/format";
import { LeadHint, Headline, centeredCards, EmptyHint, h2, Initial, LEGACY_LOOK, Photo, sectionPad, type SectionProps, wrap, cardWidthN, colsAttr } from "@/lp/ui/section-kit";

export function Staff({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"staff">) {
  const p = s.props;
  const people = staffForLp(p, data.staff);
  if (!people.length && !editing) return null;
  const cards = s.variant === "cards";
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        <div className="flex flex-col items-center gap-4 text-center" {...k.at("head")}>
          <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-2xl text-[15px] text-(--lp-muted)${k.cls("lp-lead")}` })}
          <LeadHint look={k} editing={editing} heading={p.heading} lead={p.lead} />
        </div>
        {!people.length && <EmptyHint>スタッフは「設定 → スタッフ」で登録すると表示されます</EmptyHint>}
        <ul className={cards ? centeredCards : "flex flex-wrap justify-center gap-x-6 gap-y-10"} {...k.at(cards ? "gap" : "gapy")} {...(cards ? colsAttr(k, cardCols(people.length)) : null)}>
          {people.map((m) => (
            <li
              key={m.id}
              className={cards ? `flex flex-col overflow-hidden rounded-2xl bg-(--lp-surface) ${cardWidthN(k, people.length)}` : (k.styled ? "flex w-[calc((100%_-_var(--lp-gap-sp))_/_2)] flex-col items-center gap-3 text-center @3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)] @5xl:w-[calc((100%_-_3_*_var(--lp-gap-pc))_/_4)]" : "flex w-[calc(50%-12px)] flex-col items-center gap-3 text-center @3xl:w-[calc(33.333%-16px)] @5xl:w-[calc(25%-18px)]")}
              {...(cards ? k.at("flush") : null)}
            >
              {cards ? (
                <div className="aspect-[4/5]">{m.photo ? <Photo src={m.photo} /> : <Initial name={m.name} className="size-full text-[48px]" />}</div>
              ) : (
                <div className="size-28 overflow-hidden rounded-full @3xl:size-36">{m.photo ? <Photo src={m.photo} /> : <Initial name={m.name} className="size-full" />}</div>
              )}
              <div className={cards ? "flex flex-col gap-1.5 p-5" : "flex flex-col gap-1"}>
                <p className={`text-[17px] leading-snug font-semibold${k.cls("lp-h3")}`}>{m.name}</p>
                {m.role && <p className="text-[12px] tracking-[0.12em] text-(--lp-muted)">{m.role}</p>}
                {m.instagram && (
                  <a
                    href={instagramProfileUrl(m.instagram)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12px] text-(--lp-accent) underline decoration-(--lp-line) underline-offset-4"
                    aria-label={`${m.name}の Instagram（@${m.instagram}）`}
                  >
                    @{m.instagram}
                  </a>
                )}
                {m.bio && <p className={`mt-1 text-[13px] leading-[1.8] whitespace-pre-line text-(--lp-muted) ${cards ? "" : "max-w-[18em]"}`}>{m.bio}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

