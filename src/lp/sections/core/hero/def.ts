import { BOOKING_BUTTON, image, type LpButton, normalizeButton, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type HeroProps = { eyebrow: string; title: string; lead: string; button: LpButton; image: string | null };

/** メインビジュアル: ページの最初に出す、キャッチコピーとボタン。写真は、パララックスのときページの背景になる */
export const hero = defineSection<"hero", HeroProps>({
  type: "hero",
  label: "メインビジュアル",
  description: "ページの最初に出す、キャッチコピーと予約ボタン",
  variants: [
    { id: "center", label: "中央寄せ" },
    { id: "split", label: "左右分割" },
    { id: "photo", label: "写真を大きく" },
  ],
  defaults: () => ({
    eyebrow: "HAIR SALON",
    title: "髪から、毎日を整える。",
    lead: "ひとりひとりの髪質と暮らしに合わせて、扱いやすく長持ちするスタイルをご提案します。",
    button: { ...BOOKING_BUTTON },
    image: null,
  }),
  normalize: (o, d) => ({ eyebrow: str(o.eyebrow, 60, d.eyebrow), title: str(o.title, 120, d.title), lead: str(o.lead, 400, d.lead), button: normalizeButton(o.button, d.button), image: image(o.image) }),
  needs: [],
  headerLinkLabel: "トップ",
  hasButton: true,
  backdropImage: (p) => p.image,
  metaDescription: (p) => p.lead,
  // 中央寄せは背景に、左右分割は右側に、写真を大きくは全面に敷く
  usesImage: () => true,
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
