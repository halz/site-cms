// ギャラリー
import { galleryCols } from "@/lp/core/columns";
import { altFor } from "@/lp/core/seo-alt";
import { colsAttr, LeadHint, Headline, EmptyHint, h2, itemAttrs, LEGACY_LOOK, Photo, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";
import { gallery } from "./def";

export function Gallery({ section: s, text, editing, look: k = LEGACY_LOOK }: SectionProps<"gallery">) {
  const p = s.props;
  if (!p.images.length && !editing) return null;
  const spots = gallery.photos!(p, s.variant);
  const caption = (i: number, value: string) => text({ sectionId: s.id, path: `images.${i}.caption`, value, as: "p", className: "mt-2 text-[12px] leading-snug text-(--lp-muted)" });
  const scroll = s.variant === "scroll";
  // 新方式の写真の幅(core/columns.ts の galleryCols): 1 枚は大きく 1 枚 / 2 枚は 2 列 / 3 枚は 3 列(スマホは 2 列) / 4 枚は 2×2 / 5〜6 枚は 3 列 / 7 枚以上は 4 列。項目の間(--lp-gap-*)を引いて等分する
  const gn = p.images.length;
  const tile =
    gn <= 1
      ? "w-full max-w-[480px]"
      : galleryCols(gn) === 2
        ? "w-[calc((100%_-_var(--lp-gap-sp))_/_2)] @3xl:w-[calc((100%_-_var(--lp-gap-pc))_/_2)]"
        : galleryCols(gn) === 3
          ? "w-[calc((100%_-_var(--lp-gap-sp))_/_2)] @3xl:w-[calc((100%_-_2_*_var(--lp-gap-pc))_/_3)]"
          : "w-[calc((100%_-_var(--lp-gap-sp))_/_2)] @3xl:w-[calc((100%_-_3_*_var(--lp-gap-pc))_/_4)]";
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${scroll ? "w-full" : wrap} flex flex-col gap-10`} {...k.at("stack")}>
        <div className={`${scroll ? wrap : ""} flex flex-col items-center gap-4 text-center`} {...k.at("head")}>
          <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
          {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-2xl text-[15px] text-(--lp-muted)${k.cls("lp-lead")}` })}
          <LeadHint look={k} editing={editing} heading={p.heading} lead={p.lead} />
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
                  <Photo src={im.src} editing={editing} path={`images.${i}.src`} label={`${i + 1} 枚目`} alt={altFor(spots, `images.${i}.src`)} />
                </div>
                {caption(i, im.caption)}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="flex flex-wrap justify-center gap-2 @3xl:gap-3" {...k.at("gap")} {...colsAttr(k, galleryCols(p.images.length))}>
            {p.images.map((im, i) => (
              <li key={i} className={k.styled ? tile : "w-[calc(50%-4px)] @3xl:w-[calc(33.333%-8px)]"} {...itemAttrs(editing, "images", i, "写真")}>
                <div className="aspect-square overflow-hidden rounded-xl" {...k.at("img")}>
                  <Photo src={im.src} editing={editing} path={`images.${i}.src`} label={`${i + 1} 枚目`} alt={altFor(spots, `images.${i}.src`)} />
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

