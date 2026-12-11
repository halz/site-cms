import { bool, image, list, LP_LIST_MAX, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

/** 入力の上限(デザイン仕様 2.7)。label = ボタン・手段の名前(空なら手段の既定の名前)/ note = 受付時間などの一言 */
export const CONTACT_SECTION_LIMITS = { eyebrow: 24, heading: 24, lead: 60, label: 12, note: 30 } as const;

/**
 * ref = サイトの設定の連絡手段の ID(auto:tel・auto:booking・auto:instagram、または設定で足した手段)。電話番号・URL・メールはここには持たない
 * (1 か所で直せば全部に反映され、AI も触れない)。primary = 主なボタン(塗る。複数あれば先頭だけ。無ければ先頭)
 */
export type ContactMethodItem = { ref: string; label: string; note: string; primary: boolean };
export type ContactProps = { eyebrow: string; heading: string; lead: string; methods: ContactMethodItem[]; image: string | null; imageAlt: string };

export const newContactMethod = (ref = ""): ContactMethodItem => ({ ref, label: "", note: "", primary: false });

/** 予約・問い合わせ: 連絡手段（電話・LINE・予約サイト・メール・Instagram）を並べる。手段そのものはサイトの設定から選ぶ */
export const contact = defineSection<"contact", ContactProps>({
  type: "contact",
  label: "予約・問い合わせ",
  description: "連絡手段を並べる: 電話・LINE・予約サイト・メールなどを複数（手段は「サイトの設定」で登録）",
  variants: [
    { id: "buttons", label: "ボタン" },
    { id: "cards", label: "手段のカード" },
    { id: "split", label: "左右" },
  ],
  // 例の受付時間は「◯」で伏せてある。手段はサイトの設定から選ぶ(未設定の手段は、公開ページには出ない)
  defaults: () => ({
    eyebrow: "CONTACT",
    heading: "ご予約・お問い合わせ",
    lead: "ご希望の方法でお気軽にご連絡ください。",
    methods: [
      { ref: "auto:booking", label: "", note: "", primary: true },
      { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯:◯◯", primary: false },
    ],
    image: null,
    imageAlt: "",
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, CONTACT_SECTION_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, CONTACT_SECTION_LIMITS.heading, d.heading),
    lead: str(o.lead, CONTACT_SECTION_LIMITS.lead, d.lead),
    methods: Array.isArray(o.methods)
      ? list(o.methods, LP_LIST_MAX.contactMethods, (x) => ({
          ref: str(x.ref, 40).replace(/[^A-Za-z0-9_:-]/g, ""),
          label: str(x.label, CONTACT_SECTION_LIMITS.label),
          note: str(x.note, CONTACT_SECTION_LIMITS.note),
          primary: bool(x.primary, false),
        }))
      : d.methods,
    image: image(o.image),
    imageAlt: strc(o.imageAlt, ALT_MAX),
  }),
  needs: [],
  lists: [
    { path: "methods", label: "連絡手段", max: LP_LIST_MAX.contactMethods, create: () => newContactMethod() },
  ],
  rich: ["lead"],
  // 写真の説明(alt): 自分の説明 → (写真は 1 枚だけなので)見出し。左右だけ
  photos: (p, variant) => (variant === "split" && p.image ? [{ path: "image", altPath: "imageAlt", alt: resolveAlt(p.imageAlt, "", p.heading), label: "左の写真" }] : []),
  headerLinkLabel: "ご予約",
  usesImage: (variant) => variant === "split",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    // 手段の種類・数・行き先・受付時間は事実(押すと発信・移動する)なので、AI には見せず、書き直させない。見出しと要約だけを対象にする
    current: (p) => ({ heading: p.heading, lead: p.lead }),
    note: "連絡手段（電話・URL・メール・LINE など）と受付時間は、AI は変えません（見出しと要約だけを書き直します）。",
  },
});
