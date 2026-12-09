import { EYEBROW_MAX, image, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type ConceptProps = { eyebrow: string; heading: string; body: string; image: string | null };

/** コンセプト: お店の考え方やこだわりを伝える文章 */
export const concept = defineSection<"concept", ConceptProps>({
  type: "concept",
  label: "コンセプト",
  description: "お店の考え方やこだわりを伝える文章",
  variants: [
    { id: "center", label: "中央寄せ" },
    { id: "side", label: "見出しを左に" },
    { id: "photo", label: "写真付き" },
  ],
  defaults: () => ({
    eyebrow: "",
    heading: "コンセプト",
    body: "お客様ひとりひとりに、ていねいに向き合うこと。\nその積み重ねが、私たちのお店づくりの基本です。",
    image: null,
  }),
  normalize: (o, d) => ({ eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow), heading: str(o.heading, 80, d.heading), body: str(o.body, 2000, d.body), image: image(o.image) }),
  needs: [],
  rich: ["body"],
  headerLinkLabel: "コンセプト",
  usesImage: (variant) => variant === "photo",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "body", label: "本文" },
    ],
    current: (p) => ({ heading: p.heading, body: p.body }),
  },
});
