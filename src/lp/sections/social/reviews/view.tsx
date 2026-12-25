// Google の口コミ(ビジネスプロフィールから取り込んだ口コミ、または Places API の口コミをカードで。Instagram・Google 連携)。出し方は ui/google-reviews.tsx
import { GoogleReviewsSection } from "@/lp/ui/google-reviews";
import { LeadHint, LEGACY_LOOK, sectionPad, type SectionProps } from "@/lp/ui/section-kit";

export function GoogleReviews({ section: s, data, text, editing, look: k = LEGACY_LOOK }: SectionProps<"reviews">) {
  const p = s.props;
  return (
    <GoogleReviewsSection
      section={s}
      data={data}
      text={text}
      editing={editing}
      look={k}
      count={p.count}
      sort={p.sort}
      showSummary={p.showSummary}
      showNames={p.showNames}
      linkLabel={p.linkLabel}
      linkNode={text({ sectionId: s.id, path: "linkLabel", value: p.linkLabel, as: "span" })}
      scroll={s.variant === "scroll"}
      className={sectionPad}
    >
      {text({ sectionId: s.id, path: "lead", value: p.lead, as: "p", className: `max-w-2xl text-[15px] text-(--lp-muted)${k.cls("lp-lead")}` })}
      <LeadHint look={k} editing={editing} heading={p.heading} lead={p.lead} />
    </GoogleReviewsSection>
  );
}
