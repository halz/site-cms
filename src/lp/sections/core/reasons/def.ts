import { list, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type ReasonItem = { title: string; body: string };
export type ReasonsProps = { heading: string; lead: string; items: ReasonItem[] };

/** 選ばれる理由: お店の強みを 3〜6 つ並べる */
export const reasons = defineSection<"reasons", ReasonsProps>({
  type: "reasons",
  label: "選ばれる理由",
  description: "お店の強みを 3〜6 つ並べる",
  variants: [
    { id: "cards", label: "カード" },
    { id: "numbered", label: "番号付き" },
    { id: "split", label: "見出しを左に" },
  ],
  defaults: () => ({
    heading: "選ばれる理由",
    lead: "",
    items: [
      { title: "丁寧なカウンセリング", body: "なりたいイメージと普段のお手入れをうかがってから施術します。" },
      { title: "髪と頭皮へのやさしさ", body: "髪や頭皮の状態に合わせて、薬剤や施術の方法を選びます。" },
      { title: "おうちで再現しやすく", body: "ご自宅でのスタイリングやお手入れのしかたもお伝えします。" },
    ],
  }),
  normalize: (o, d) => ({
    heading: str(o.heading, 80, d.heading),
    lead: str(o.lead, 400, d.lead),
    items: Array.isArray(o.items) ? list(o.items, LP_LIST_MAX.reasons, (x) => ({ title: str(x.title, 60), body: str(x.body, 400) })) : d.items,
  }),
  needs: [],
  headerLinkLabel: "選ばれる理由",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "説明文" },
    ],
    list: { key: "items", name: "理由", fields: [{ key: "title", label: "見出し" }, { key: "body", label: "説明" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["title", "body"]) }),
  },
});
