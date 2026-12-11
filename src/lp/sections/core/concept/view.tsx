// コンセプト
import { altFor } from "@/lp/core/seo-alt";
import { Headline, h2, LEGACY_LOOK, Photo, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";
import { concept as def } from "./def";

export function Concept({ section: s, text, editing, look: k = LEGACY_LOOK }: SectionProps<"concept">) {
  const p = s.props;
  const rawHeading = text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 });
  const heading = (
    <Headline section={s} look={k} text={text} editing={editing}>
      {rawHeading}
    </Headline>
  );
  const body = text({ sectionId: s.id, path: "body", value: p.body, as: "p", className: `text-[15px] leading-[2.1] @3xl:text-[16px]${k.cls("lp-body")}` });
  if (s.variant === "photo") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} grid items-center gap-8 @3xl:grid-cols-2 @3xl:gap-14`}>
          <div className="aspect-[4/3] overflow-hidden rounded-2xl @3xl:aspect-[4/5]" {...k.at("img")}>
            <Photo src={p.image} editing={editing} path="image" label="コンセプトの写真" alt={altFor(def.photos!(p, s.variant), "image")} />
          </div>
          <div className="flex flex-col gap-6">
            {heading}
            <span className="h-px w-12 bg-(--lp-accent)" aria-hidden data-lpm-line />
            {body}
          </div>
        </div>
      </section>
    );
  }
  if (s.variant === "side") {
    return (
      <section className={sectionPad} {...k.at("sec")}>
        <div className={`${wrap} grid gap-6 @3xl:grid-cols-[2fr_3fr] @3xl:gap-14`}>
          <div className="border-t-2 border-(--lp-accent) pt-5">{heading}</div>
          <div className="@3xl:pt-5">{body}</div>
        </div>
      </section>
    );
  }
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col items-center gap-7 text-center`} {...k.at("start")}>
        {/* 中央の案は、見出しのまとまり(head)にする: 寄せ・下の飾り(線・二重線・マーカー)はスタイルが決める。飾りがあるスタイルでは、下の細い線(hline)は出さない */}
        <Headline section={s} look={k} text={text} editing={editing} head>
          {rawHeading}
        </Headline>
        <span className="h-px w-12 bg-(--lp-accent)" aria-hidden data-lpm-line="center" {...k.at("hline")} />
        <div className="max-w-2xl" {...k.at("measure")}>{body}</div>
      </div>
    </section>
  );
}

