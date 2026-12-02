// 予約ボタン
import { Button, h2, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";

export function Cta({ section: s, data, text, editing }: SectionProps<"cta">) {
  const p = s.props;
  const band = s.variant === "band";
  const heading = text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 });
  const body = text({ sectionId: s.id, path: "body", value: p.body, as: "p", className: `max-w-xl text-[15px] ${band ? "opacity-85" : "text-(--lp-muted)"}` });
  const button = <Button button={p.button} data={data} tone={band ? "invert" : "accent"} sectionId={s.id} text={text} editing={editing} />;
  if (s.variant === "split") {
    return (
      <section className={`${sectionPad} bg-(--lp-surface)`}>
        <div className={`${wrap} flex flex-col items-start gap-6 @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:gap-14`}>
          <div className="flex flex-col gap-3">
            {heading}
            {body}
          </div>
          <div className="shrink-0">{button}</div>
        </div>
      </section>
    );
  }
  const card = s.variant === "card";
  const inner = (
    <>
      {heading}
      {body}
      {button}
    </>
  );
  if (card) {
    return (
      <section className={sectionPad}>
        <div className={wrap}>
          <div className="flex flex-col items-center gap-5 rounded-3xl border border-(--lp-line) bg-(--lp-surface) px-6 py-12 text-center @3xl:py-16">{inner}</div>
        </div>
      </section>
    );
  }
  return (
    <section className="bg-(--lp-accent) text-(--lp-accent-fg)">
      <div className={`${wrap} flex flex-col items-center gap-5 py-16 text-center @3xl:py-20`}>{inner}</div>
    </section>
  );
}


