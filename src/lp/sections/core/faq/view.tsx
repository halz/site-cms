// よくある質問
import { Headline, EmptyHint, h2, itemAttrs, LEGACY_LOOK, sectionPad, type SectionProps, shownItems, wrap } from "@/lp/ui/section-kit";

export function Faq({ section: s, text, editing, look: k = LEGACY_LOOK }: SectionProps<"faq">) {
  const p = s.props;
  const items = shownItems(p.items, editing, (x) => Boolean(x.q.trim()));
  if (!items.length && !editing) return null;
  // 質問の折り返し(新方式): 問いは 1 文なので、行の長さをそろえて(balance)文節で折り、最後の行に「か？」だけ残さない(lp-faq-q。lp-style.css)。折り返しは、行を作る外側の枠(flex-1)に付ける
  const q = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.q`, value, as: "span", className: `text-[15px] leading-relaxed font-semibold${k.cls("lp-strong")}` });
  const a = (i: number, value: string) => text({ sectionId: s.id, path: `items.${i}.a`, value, as: "p", className: `text-[14px] leading-[1.9] text-(--lp-muted)${k.cls("lp-body")}` });
  const mark = (c: string, accent: boolean) => (
    <span className={`mt-0.5 shrink-0 text-[15px] leading-relaxed font-semibold ${accent ? "text-(--lp-accent)" : "text-(--lp-muted)"}${k.cls("lp-latin")}`} aria-hidden>
      {c}
    </span>
  );
  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {k.styled ? (
          // 見出しだけのまとまり(寄せ・下の飾りはスタイルが決める)
          <div className="flex flex-col items-center" {...k.at("head")}>
            <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: h2 })}</Headline>
          </div>
        ) : (
          <Headline section={s} look={k} text={text} editing={editing}>{text({ sectionId: s.id, path: "heading", value: p.heading, as: "h2", className: `${h2} text-center` })}</Headline>
        )}
        {!p.items.length && <EmptyHint list="items">質問はまだありません</EmptyHint>}
        <div className="mx-auto flex w-full max-w-3xl flex-col" data-lpm-stagger {...k.at("full")}>
          {items.map(({ item: it, i }) =>
            // 開いて読むデザインは、公開ページでは押すと開く。編集画面では、文字を直せるよう開いたまま出す
            s.variant === "accordion" && !editing ? (
              <details key={i} className="group border-b border-(--lp-line) first:border-t" {...k.at("read")} {...itemAttrs(editing, "items", i, "質問")}>
                <summary className="flex cursor-pointer list-none items-start gap-3 py-5 [&::-webkit-details-marker]:hidden" {...k.at("row")}>
                  {mark("Q", true)}
                  <span className={`flex-1${k.cls("lp-faq-q")}`}>{q(i, it.q)}</span>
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
              <div key={i} className="flex flex-col gap-3 border-b border-(--lp-line) py-5 first:border-t" {...k.at("row", "read")} {...itemAttrs(editing, "items", i, "質問")}>
                <div className="flex gap-3">
                  {mark("Q", true)}
                  <span className={`flex-1${k.cls("lp-faq-q")}`}>{q(i, it.q)}</span>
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

