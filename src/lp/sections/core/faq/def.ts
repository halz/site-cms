import { list, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type FaqItem = { q: string; a: string };
export type FaqProps = { heading: string; items: FaqItem[] };

/** よくある質問: 質問と答えを並べる */
export const faq = defineSection<"faq", FaqProps>({
  type: "faq",
  label: "よくある質問",
  description: "質問と答えを並べる",
  variants: [
    { id: "accordion", label: "開いて読む" },
    { id: "list", label: "すべて表示" },
  ],
  defaults: () => ({
    heading: "よくある質問",
    items: [
      { q: "初めてでも大丈夫ですか？", a: "はい。ご希望やお悩みをうかがってから施術しますので、安心してお越しください。" },
      { q: "予約の変更やキャンセルはできますか？", a: "お電話、または Web 予約のマイページから承ります。" },
    ],
  }),
  normalize: (o, d) => ({
    heading: str(o.heading, 80, d.heading),
    items: Array.isArray(o.items) ? list(o.items, LP_LIST_MAX.faq, (x) => ({ q: str(x.q, 200), a: str(x.a, 1000) })) : d.items,
  }),
  needs: [],
  headerLinkLabel: "よくある質問",
  ai: {
    text: [{ path: "heading", label: "見出し" }],
    list: { key: "items", name: "質問", fields: [{ key: "q", label: "質問" }, { key: "a", label: "答え" }] },
    current: (p) => ({ heading: p.heading, items: pickItems(p.items, ["q", "a"]) }),
  },
});
