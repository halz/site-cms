import { image, list, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** 入力の上限(デザイン仕様 2.3)。数字は文字で保存する(「3,000+」のような形も書けるように) */
export const STATS_LIMITS = { eyebrow: 24, heading: 24, lead: 60, value: 6, unit: 2, label: 12, caption: 20 } as const;

export type StatItem = { value: string; unit: string; label: string; caption: string };
/** image = 「写真の上」のデザインの背景の写真(無ければ色の帯になる) */
export type StatsProps = { eyebrow: string; heading: string; lead: string; items: StatItem[]; image: string | null };

export const newStatItem = (): StatItem => ({ value: "", unit: "", label: "", caption: "" });

/** 数字で見る: 大きな数字 + 単位 + ラベルを 3〜4 個並べる */
export const stats = defineSection<"stats", StatsProps>({
  type: "stats",
  label: "数字で見る",
  description: "実績・営業年数・対応エリアなどを、大きな数字で見せる",
  variants: [
    { id: "row", label: "横並び" },
    { id: "band", label: "色の帯" },
    { id: "photo", label: "写真の上" },
  ],
  // 例の数字は「◯」で伏せてある(そのまま公開されても、本当の実績と誤解されないように)
  defaults: () => ({
    eyebrow: "NUMBERS",
    heading: "数字で見る",
    lead: "実績や条件を、数字でわかりやすくご紹介します。",
    items: [
      { value: "◯◯", unit: "年", label: "営業年数", caption: "開業からの年数" },
      { value: "◯,◯◯◯", unit: "件", label: "ご利用実績", caption: "◯◯◯◯年の集計" },
      { value: "◯◯", unit: "分", label: "ご返信までの目安", caption: "お問い合わせから" },
      { value: "◯◯", unit: "日", label: "最短の対応", caption: "ご依頼から" },
    ],
    image: null,
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, STATS_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, STATS_LIMITS.heading, d.heading),
    lead: str(o.lead, STATS_LIMITS.lead, d.lead),
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.stats, (x) => ({
          value: str(x.value, STATS_LIMITS.value),
          unit: str(x.unit, STATS_LIMITS.unit),
          label: str(x.label, STATS_LIMITS.label),
          caption: str(x.caption, STATS_LIMITS.caption),
        }))
      : d.items,
    image: image(o.image),
  }),
  needs: [],
  lists: [
    { path: "items", label: "数字", max: LP_LIST_MAX.stats, create: newStatItem },
  ],
  rich: ["lead"],
  factPaths: ["items.*.value", "items.*.unit"],
  headerLinkLabel: "数字",
  usesImage: (variant) => variant === "photo",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    list: { key: "items", name: "数字", fields: [{ key: "label", label: "ラベル" }, { key: "caption", label: "補足" }] },
    // 数字と単位は事実なので、AI には書き直させない(ラベルと補足だけ)
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["label", "caption"]) }),
    note: "数字と単位は、AI は変えません。",
  },
});
