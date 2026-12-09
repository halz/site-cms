import { EYEBROW_MAX, image, list, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type GalleryImage = { src: string; caption: string };
export type GalleryProps = { eyebrow: string; heading: string; lead: string; images: GalleryImage[] };

/** ギャラリー: お店・商品・実績などの写真を並べる */
export const gallery = defineSection<"gallery", GalleryProps>({
  type: "gallery",
  label: "ギャラリー",
  description: "お店・商品・実績などの写真を並べる",
  variants: [
    { id: "grid", label: "グリッド" },
    { id: "scroll", label: "横に流す" },
  ],
  defaults: () => ({ eyebrow: "", heading: "ギャラリー", lead: "", images: [] }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
    heading: str(o.heading, 80, d.heading),
    lead: str(o.lead, 400, d.lead),
    images: list(o.images, LP_LIST_MAX.gallery, (x) => {
      const src = image(x.src);
      return src ? { src, caption: str(x.caption, 80) } : null;
    }),
  }),
  needs: [],
  lists: [
    { path: "images", label: "写真", max: LP_LIST_MAX.gallery, create: null, photo: "src" },
  ],
  rich: ["lead"],
  headerLinkLabel: "ギャラリー",
  headerLinkDefault: true,
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "説明文" },
    ],
    list: { key: "images", name: "写真", fields: [{ key: "caption", label: "説明" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, images: pickItems(p.images, ["caption"]) }),
  },
});
