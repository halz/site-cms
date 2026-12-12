import { BOOKING_BUTTON, bool, ids, image, type LpButton, normalizeButton, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

/** キャンペーン: 自由に書く告知と、「プロモーション」から自動で出すセット価格の一覧 */
export type CampaignProps = {
  eyebrow: string;
  title: string;
  body: string;
  period: string;
  button: LpButton;
  image: string | null;
  imageAlt: string;
  showPromotions: boolean;
  hiddenPromotionIds: number[];
};

export const campaign = defineSection<"campaign", CampaignProps, "promotions">({
  type: "campaign",
  label: "キャンペーン",
  description: "期間限定の告知と、「プロモーション」のセット価格を自動で表示",
  variants: [
    { id: "banner", label: "色の帯" },
    { id: "card", label: "カード" },
    { id: "image", label: "写真と並べる" },
  ],
  defaults: () => ({ eyebrow: "CAMPAIGN", title: "期間限定キャンペーン", body: "", period: "", button: { ...BOOKING_BUTTON }, image: null, imageAlt: "", showPromotions: true, hiddenPromotionIds: [] }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, 60, d.eyebrow),
    title: str(o.title, 120, d.title),
    body: str(o.body, 600, d.body),
    period: str(o.period, 80, d.period),
    button: normalizeButton(o.button, d.button),
    image: image(o.image),
    imageAlt: strc(o.imageAlt, ALT_MAX),
    showPromotions: bool(o.showPromotions, d.showPromotions),
    hiddenPromotionIds: ids(o.hiddenPromotionIds),
  }),
  needs: ["promotions"],
  rich: ["body"],
  // 写真の説明(alt): 自分の説明 → (写真は 1 枚だけなので)タイトル。写真と並べるだけ
  photos: (p, variant) => (variant === "image" && p.image ? [{ path: "image", altPath: "imageAlt", alt: resolveAlt(p.imageAlt, "", p.title), label: "キャンペーンの写真" }] : []),
  factPaths: ["period"],
  headerLinkLabel: "キャンペーン",
  hasButton: true,
  usesImage: (variant) => variant === "image",
  ai: {
    text: [
      { path: "eyebrow", label: "小見出し" },
      { path: "title", label: "タイトル" },
      { path: "body", label: "説明文" },
      { path: "button.label", label: "ボタンの文字" },
    ],
    current: (p) => ({ eyebrow: p.eyebrow, title: p.title, body: p.body, buttonLabel: p.button.label, buttonKind: p.button.kind }),
  },
});
