// ギャラリー
import { EmptyHint, h2, itemAttrs, LEGACY_LOOK, Photo, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";

export function Gallery({ section: s, text, editing, look: k = LEGACY_LOOK }: SectionProps<"gallery">) {
  const p = s.props;
  if (!p.images.length && !editing) return null;
  const caption = (i: number, value: string) => text({ sectionId: s.id, path: `images.${i}.caption`, value, as: "p", className: "mt-2 text-[12px] leading-snug text-(--lp-muted)" });
  const scroll = s.variant === "scroll";
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${scroll ? "w-full" : wrap} flex flex-col gap-10`} {...k.at("stack")}>
        <div className={`${scroll ? wrap : ""} flex flex-col items-center gap-4 text-center`} {...k.at("head")}>
          {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-2xl text-[15px] text-(--lp-muted)${k.cls("lp-lead")}` })}
        </div>
        {!p.images.length && (
          <div className={scroll ? wrap : ""}>
            <EmptyHint list="images">写真はまだありません</EmptyHint>
          </div>
        )}
        {scroll ? (
          <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 @3xl:px-10" {...k.at("gap")} data-lpm-row>
            {p.images.map((im, i) => (
              <li key={i} className="w-[72%] shrink-0 snap-start @3xl:w-[340px]" {...itemAttrs(editing, "images", i, "写真")}>
                <div className="aspect-[4/5] overflow-hidden rounded-2xl" {...k.at("img")}>
                  <Photo src={im.src} editing={editing} path={`images.${i}.src`} label={`${i + 1} 枚目`} />
                </div>
                {caption(i, im.caption)}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="flex flex-wrap justify-center gap-2 @3xl:gap-3" {...k.at("gap")}>
            {p.images.map((im, i) => (
              <li key={i} className={k.styled ? "w-[calc((100%_-_var(--lp-gap-sp))_/_2)] @3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]" : "w-[calc(50%-4px)] @3xl:w-[calc(33.333%-8px)]"} {...itemAttrs(editing, "images", i, "写真")}>
                <div className="aspect-square overflow-hidden rounded-xl" {...k.at("img")}>
                  <Photo src={im.src} editing={editing} path={`images.${i}.src`} label={`${i + 1} 枚目`} />
                </div>
                {caption(i, im.caption)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

