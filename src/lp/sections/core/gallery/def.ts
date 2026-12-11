import { EYEBROW_MAX, image, list, LP_LIST_MAX, pickItems, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

export type GalleryImage = { src: string; caption: string; alt: string };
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
      return src ? { src, caption: str(x.caption, 80), alt: strc(x.alt, ALT_MAX) } : null;
    }),
  }),
  needs: [],
  lists: [
    { path: "images", label: "写真", max: LP_LIST_MAX.gallery, create: null, photo: "src" },
  ],
  rich: ["lead"],
  // 写真の説明(alt): 自分の説明 → キャプション → (写真が 1 枚だけのとき)見出し
  photos: (p) => p.images.map((im, i) => ({ path: `images.${i}.src`, altPath: `images.${i}.alt`, alt: resolveAlt(im.alt, im.caption, p.images.length === 1 ? p.heading : ""), near: im.caption, label: `${i + 1} 枚目` })),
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
