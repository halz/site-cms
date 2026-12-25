import { EYEBROW_MAX, list, LP_LIST_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type VoiceItem = { text: string; name: string; attribute: string };
/**
 * source = 載せる声: 無い = 自分で入力する / google = Google マップの口コミを引用する(口コミは保存せず、表示のときに読む)。googleCount = google のときの並べる数(3 か 6)。
 * どちらも、初めの値(manual・3)は保存しない(前からあるページの文書を 1 文字も変えないため)
 */
export type VoicesProps = { eyebrow: string; heading: string; note: string; items: VoiceItem[]; source?: "google"; googleCount?: 6 };

/** お客様の声: いただいたご感想を、ご本人の了承を得て載せる */
export const voices = defineSection<"voices", VoicesProps, "googleReviews" | "googleReviewsMissing">({
  type: "voices",
  label: "お客様の声",
  description: "いただいたご感想を、ご本人の了承を得て載せる",
  variants: [
    { id: "cards", label: "カード" },
    { id: "bubbles", label: "吹き出し" },
  ],
  // お客様の声は、実際のご感想だけを載せる(見本の声は入れない)
  defaults: () => ({ eyebrow: "", heading: "お客様の声", note: "※ いただいたご感想を、ご本人の了承を得て掲載しています。", items: [] }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
    heading: str(o.heading, 80, d.heading),
    note: str(o.note, 200, d.note),
    items: list(o.items, LP_LIST_MAX.voices, (x) => ({ text: str(x.text, 600), name: str(x.name, 40), attribute: str(x.attribute, 40) })),
    ...(o.source === "google" ? { source: "google" as const } : {}),
    ...(o.googleCount === 6 ? { googleCount: 6 as const } : {}),
  }),
  // Google の口コミは、引用を選んだときだけ使う。needs に入れると、口コミの無いアプリで「お客様の声」を追加できなくなるので、入れない(型だけ受け取る)
  needs: [],
  lists: [
    { path: "items", label: "お客様の声", max: LP_LIST_MAX.voices, create: () => ({ text: "", name: "", attribute: "" }) },
  ],
  rich: ["note", "items.*.text"],
  headerLinkLabel: "お客様の声",
  // お客様の声は、ご感想そのものを AI に書き換えさせない(見出しだけ)
  ai: { text: [{ path: "heading", label: "見出し" }], current: (p) => ({ heading: p.heading }), note: "お客様の声は、ご感想そのものは AI で書き換えません（見出しだけ）。" },
});
