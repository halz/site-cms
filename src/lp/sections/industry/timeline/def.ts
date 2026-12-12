import { INDUSTRY_HEAD } from "@/lp/core/industry";
import { image, list, LP_LIST_MAX, pickItems, str, strc } from "@/lp/core/kit";
import { richPlain } from "@/lp/core/rich";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

/** 入力の上限(デザイン仕様 7.1) */
export const TIMELINE_LIMITS = { ...INDUSTRY_HEAD, year: 10, title: 24, body: 140 } as const;

/** order = 並び(asc = 入力した順 / desc = 逆順。表示だけ逆にする)。image = 「写真つき」のデザインだけで使う(無ければ年の面) */
export type TimelineOrder = "asc" | "desc";
export type TimelineItem = { year: string; title: string; body: string; image: string | null; imageAlt: string };
export type TimelineProps = { eyebrow: string; heading: string; lead: string; order: TimelineOrder; items: TimelineItem[] };

export const newTimelineItem = (): TimelineItem => ({ year: "", title: "", body: "", image: null, imageAlt: "" });

/** 公開ページに出る項目(題名か本文のどちらかがある項目。年だけの項目は意味が無いので出さない。表示と余白の数え方が同じ判定を使う) */
export const timelineFilled = (x: Pick<TimelineItem, "title" | "body">): boolean => Boolean(x.title.trim() || x.body.trim());

/** 文章の字数(題名 + 本文。太字・リンクの記号は数えない)。「文章」の案の 2 段組の判定に使う */
export const timelineChars = (items: readonly Pick<TimelineItem, "title" | "body">[]): number => items.reduce((n, x) => n + x.title.trim().length + richPlain(x.body).trim().length, 0);

/** 年表: 創業からの歩みを、年ごとに並べる(縦の年表・文章・写真つき) */
export const timeline = defineSection<"timeline", TimelineProps>({
  type: "timeline",
  label: "年表",
  description: "創業からの歩みを、年ごとに並べる",
  variants: [
    { id: "vertical", label: "縦の年表" },
    { id: "story", label: "文章" },
    { id: "photo", label: "写真つき" },
  ],
  // 例の年・出来事は「◯」で伏せてある(そのまま公開されても、本当の内容と誤解されないように)
  defaults: () => ({
    eyebrow: "HISTORY",
    heading: "沿革",
    lead: "これまでの歩みです。",
    order: "asc",
    items: [
      { year: "◯◯◯◯", title: "創業", body: "◯◯について書きます。", image: null, imageAlt: "" },
      { year: "◯◯◯◯", title: "移転", body: "◯◯について書きます。", image: null, imageAlt: "" },
      { year: "◯◯◯◯", title: "現在", body: "◯◯について書きます。", image: null, imageAlt: "" },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, TIMELINE_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, TIMELINE_LIMITS.heading, d.heading),
    lead: str(o.lead, TIMELINE_LIMITS.lead, d.lead),
    order: o.order === "desc" ? "desc" : "asc",
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.timeline, (x) => ({
          year: str(x.year, TIMELINE_LIMITS.year),
          title: str(x.title, TIMELINE_LIMITS.title),
          body: str(x.body, TIMELINE_LIMITS.body),
          image: image(x.image),
          imageAlt: strc(x.imageAlt, ALT_MAX),
        }))
      : d.items,
  }),
  needs: [],
  lists: [{ path: "items", label: "出来事", max: LP_LIST_MAX.timeline, create: newTimelineItem }],
  rich: ["lead", "items.*.body"],
  // 写真の説明(alt): 自分の説明 → 題名 → (写真が 1 枚だけのとき)見出し。写真つきだけ。順番は表示の順(新しい順なら逆)
  photos: (p, variant) => {
    if (variant !== "photo") return [];
    const xs = p.items.map((it, i) => ({ it, i })).filter((x) => timelineFilled(x.it) && x.it.image);
    if (p.order === "desc") xs.reverse();
    return xs.map(({ it, i }, n) => ({ path: `items.${i}.image`, altPath: `items.${i}.imageAlt`, alt: resolveAlt(it.imageAlt, it.title, xs.length === 1 ? p.heading : ""), near: it.title, label: `${n + 1} 枚目` }));
  },
  factPaths: ["items.*.year"],
  headerLinkLabel: "沿革",
  usesImage: (variant) => variant === "photo",
  addGroup: "industry",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    // 年・題名(出来事)・写真は事実なので、AI には書き直させない。本文の言い回しだけを対象にする(件数も変えない)
    list: { key: "items", name: "出来事", fields: [{ key: "body", label: "本文" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["body"]) }),
    note: "年・題名（出来事）・写真は、AI は変えません（見出し・要約と、本文の言い回しだけを書き直します）。年や数字は、そのままにします。",
  },
});
