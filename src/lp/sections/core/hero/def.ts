import { BOOKING_BUTTON, image, type LpButton, normalizeButton, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type HeroProps = { eyebrow: string; title: string; lead: string; button: LpButton; image: string | null };

/** メインビジュアル: ページの最初に出す、キャッチコピーとボタン。写真は、パララックスのときページの背景になる */
export const hero = defineSection<"hero", HeroProps>({
  type: "hero",
  label: "メインビジュアル",
  description: "ページの最初に出す、キャッチコピーとボタン",
  variants: [
    { id: "center", label: "中央寄せ" },
    { id: "split", label: "左右分割" },
    { id: "photo", label: "写真を大きく" },
    // 2 ページ目以降の先頭: 見出しだけの小さなメインビジュアル(写真・ボタンなし)
    { id: "compact", label: "小さく（見出しだけ）", aiHidden: true },
  ],
  defaults: () => ({
    eyebrow: "WELCOME",
    title: "ようこそ、私たちのお店へ。",
    lead: "ひとりひとりのお客様に、ていねいに向き合います。はじめての方も、お気軽にお越しください。",
    button: { ...BOOKING_BUTTON },
    image: null,
  }),
  normalize: (o, d) => ({ eyebrow: str(o.eyebrow, 60, d.eyebrow), title: str(o.title, 120, d.title), lead: str(o.lead, 400, d.lead), button: normalizeButton(o.button, d.button), image: image(o.image) }),
  needs: [],
  recommended: ["title"],
  headerLinkLabel: "トップ",
  hasButton: true,
  backdropImage: (p) => p.image,
  metaDescription: (p) => p.lead,
  // 中央寄せは背景に、左右分割は右側に、写真を大きくは全面に敷く
  usesImage: (variant) => variant !== "compact",
  ai: {
    text: [
      { path: "eyebrow", label: "小見出し" },
      { path: "title", label: "キャッチコピー" },
      { path: "lead", label: "説明文" },
      { path: "button.label", label: "ボタンの文字" },
    ],
    current: (p) => ({ eyebrow: p.eyebrow, title: p.title, lead: p.lead, buttonLabel: p.button.label, buttonKind: p.button.kind }),
  },
});
