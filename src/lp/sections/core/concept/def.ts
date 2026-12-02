import { image, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type ConceptProps = { heading: string; body: string; image: string | null };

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
    heading: "コンセプト",
    body: "丁寧なカウンセリングで、なりたいイメージと普段のお手入れをうかがいます。\nご自宅でも再現しやすいスタイルを大切にしています。",
    image: null,
  }),
  normalize: (o, d) => ({ heading: str(o.heading, 80, d.heading), body: str(o.body, 2000, d.body), image: image(o.image) }),
  needs: [],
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
