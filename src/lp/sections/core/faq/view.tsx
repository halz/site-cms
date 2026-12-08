// よくある質問
import { EmptyHint, h2, itemAttrs, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";

export function Faq({ section: s, text, editing }: SectionProps<"faq">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.q.trim()));
  if (!items.length && !editing) return null;
  const q = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.q`, value, as: "span", className: "text-[15px] leading-relaxed font-semibold" });
  const a = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.a`, value, as: "p", className: "text-[14px] leading-[1.9] text-(--lp-muted)" });
  const mark = (c: string, accent: boolean) => (
    <span className={`mt-0.5 shrink-0 text-[15px] leading-relaxed font-semibold ${accent ? "text-(--lp-accent)" : "text-(--lp-muted)"}`} aria-hidden>
      {c}
    </span>
  );
  return (
    <section className={sectionPad}>
      <div className={`${wrap} flex flex-col gap-10`}>
        {text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: `${h2} text-center` })}
        {!p.items.length && <EmptyHint list="items">質問はサイドバーの「内容」で追加できます</EmptyHint>}
        <div className="mx-auto flex w-full max-w-3xl flex-col" data-lpm-stagger>
          {items.map(({ item: it, i }) =>
            // 開いて読むデザインは、公開ページでは押すと開く。編集画面では、文字を直せるよう開いたまま出す
            s.variant === "accordion" && !editing ? (
              <details key={i} className="group border-b border-(--lp-line) first:border-t" {...itemAttrs(editing, "items", i, "質問")}>
                <summary className="flex cursor-pointer list-none items-start gap-3 py-5 [&::-webkit-details-marker]:hidden">
                  {mark("Q", true)}
                  <span className="flex-1">{q(i, it.q)}</span>
                  <span className="mt-1 text-(--lp-muted) transition-transform group-open:rotate-45" aria-hidden>
                    ＋
                  </span>
                </summary>
                <div className="flex gap-3 pb-5">
                  {mark("A", false)}
                  <div className="flex-1">{a(i, it.a)}</div>
                </div>
              </details>
            ) : (
              <div key={i} className="flex flex-col gap-3 border-b border-(--lp-line) py-5 first:border-t" {...itemAttrs(editing, "items", i, "質問")}>
                <div className="flex gap-3">
                  {mark("Q", true)}
                  <span className="flex-1">{q(i, it.q)}</span>
                </div>
                <div className="flex gap-3">
                  {mark("A", false)}
                  <div className="flex-1">{a(i, it.a)}</div>
                </div>
              </div>
            ),
          )}
        </div>
      </div>
    </section>
  );
}

