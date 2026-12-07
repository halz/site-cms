import { BOOKING_BUTTON, type LpButton, normalizeButton, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type CtaProps = { heading: string; body: string; button: LpButton };

/** 予約ボタン: 予約や問い合わせへ進んでもらう帯 */
export const cta = defineSection<"cta", CtaProps>({
  type: "cta",
  label: "予約・お問い合わせ",
  description: "予約や問い合わせへ進んでもらう帯",
  variants: [
    { id: "band", label: "色の帯" },
    { id: "card", label: "カード" },
    { id: "split", label: "左右に並べる" },
  ],
  defaults: () => ({ heading: "お気軽にご連絡ください", body: "ご予約・ご相談・お問い合わせを、お待ちしております。", button: { ...BOOKING_BUTTON } }),
  normalize: (o, d) => ({ heading: str(o.heading, 120, d.heading), body: str(o.body, 400, d.body), button: normalizeButton(o.button, d.button) }),
  needs: [],
  headerLinkLabel: "ご予約",
  hasButton: true,
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "body", label: "説明文" },
      { path: "button.label", label: "ボタンの文字" },
    ],
    current: (p) => ({ heading: p.heading, body: p.body, buttonLabel: p.button.label, buttonKind: p.button.kind }),
  },
});
