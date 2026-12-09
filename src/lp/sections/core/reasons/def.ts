import { EYEBROW_MAX, list, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type ReasonItem = { title: string; body: string };
export type ReasonsProps = { eyebrow: string; heading: string; lead: string; items: ReasonItem[] };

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
    eyebrow: "",
    heading: "選ばれる理由",
    lead: "",
    items: [
      { title: "ていねいなご対応", body: "ご要望をしっかりうかがってから、ご提案します。" },
      { title: "わかりやすいご案内", body: "内容や料金は、事前にわかりやすくお伝えします。" },
      { title: "気軽に相談できる", body: "はじめての方も、ささいなことでもお気軽にどうぞ。" },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
    heading: str(o.heading, 80, d.heading),
    lead: str(o.lead, 400, d.lead),
    items: Array.isArray(o.items) ? list(o.items, LP_LIST_MAX.reasons, (x) => ({ title: str(x.title, 60), body: str(x.body, 400) })) : d.items,
  }),
  needs: [],
  lists: [
    { path: "items", label: "理由", max: LP_LIST_MAX.reasons, create: () => ({ title: "", body: "" }) },
  ],
  rich: ["lead", "items.*.body"],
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
