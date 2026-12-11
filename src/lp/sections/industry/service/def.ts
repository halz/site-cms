import { INDUSTRY_FOOTNOTE_MAX, INDUSTRY_HEAD } from "@/lp/core/industry";
import { image, list, LP_LIST_MAX, pickItems, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

/** 入力の上限(デザイン仕様 3.1) */
export const SERVICE_LIMITS = { ...INDUSTRY_HEAD, footnote: INDUSTRY_FOOTNOTE_MAX, name: 20, desc: 120, tag: 10 } as const;

/** 札(1 件に付けられる数。いつもこの数の欄を持ち、空は出さない) */
export const SERVICE_TAGS = LP_LIST_MAX.serviceTags;

/** tags = 札(いつも SERVICE_TAGS 個。空は出さない)/ image = 「写真つき」のデザインだけで使う(無ければ頭文字の面) */
export type ServiceItem = { name: string; desc: string; tags: string[]; image: string | null; imageAlt: string };
export type ServiceProps = { eyebrow: string; heading: string; lead: string; footnote: string; items: ServiceItem[] };

export const newServiceItem = (): ServiceItem => ({ name: "", desc: "", tags: Array.from({ length: SERVICE_TAGS }, () => ""), image: null, imageAlt: "" });

/** 公開ページに出る項目(名前も説明も空の項目は出さない。表示と余白の数え方が同じ判定を使う) */
export const serviceFilled = (x: Pick<ServiceItem, "name" | "desc">): boolean => Boolean(x.name.trim() || x.desc.trim());

/** サービス一覧: 取り扱いの内容を、名前と説明つきで並べる(カード・一覧・写真つき) */
export const service = defineSection<"service", ServiceProps>({
  type: "service",
  label: "サービス一覧",
  description: "取り扱いの内容・サービスを、名前と説明つきで一覧にする",
  variants: [
    { id: "cards", label: "カード" },
    { id: "list", label: "一覧" },
    { id: "photo", label: "写真つきカード" },
  ],
  // 例の札は「◯◯」で伏せてある(そのまま公開されても、本当の内容と誤解されないように)
  defaults: () => ({
    eyebrow: "SERVICE",
    heading: "サービス一覧",
    lead: "取り扱いの内容を、一覧でご紹介します。",
    footnote: "",
    items: [
      { name: "サービス A", desc: "どんなサービスか、1〜2 文で書きます。", tags: ["◯◯", "", "", ""], image: null, imageAlt: "" },
      { name: "サービス B", desc: "どんなサービスか、1〜2 文で書きます。", tags: ["◯◯", "", "", ""], image: null, imageAlt: "" },
      { name: "サービス C", desc: "どんなサービスか、1〜2 文で書きます。", tags: ["◯◯", "", "", ""], image: null, imageAlt: "" },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, SERVICE_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, SERVICE_LIMITS.heading, d.heading),
    lead: str(o.lead, SERVICE_LIMITS.lead, d.lead),
    footnote: str(o.footnote, SERVICE_LIMITS.footnote),
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.service, (x) => ({
          name: str(x.name, SERVICE_LIMITS.name),
          desc: str(x.desc, SERVICE_LIMITS.desc),
          tags: Array.from({ length: SERVICE_TAGS }, (_, i) => str(Array.isArray(x.tags) ? x.tags[i] : undefined, SERVICE_LIMITS.tag)),
          image: image(x.image),
          imageAlt: strc(x.imageAlt, ALT_MAX),
        }))
      : d.items,
  }),
  needs: [],
  lists: [{ path: "items", label: "サービス", max: LP_LIST_MAX.service, create: newServiceItem }],
  rich: ["lead", "items.*.desc"],
  // 写真の説明(alt): 自分の説明 → サービス名 → (写真が 1 枚だけのとき)見出し。写真つきカードだけ
  photos: (p, variant) => {
    if (variant !== "photo") return [];
    const xs = p.items.map((it, i) => ({ it, i })).filter((x) => serviceFilled(x.it) && x.it.image);
    return xs.map(({ it, i }, n) => ({ path: `items.${i}.image`, altPath: `items.${i}.imageAlt`, alt: resolveAlt(it.imageAlt, it.name, xs.length === 1 ? p.heading : ""), near: it.name, label: `${n + 1} 枚目` }));
  },
  headerLinkLabel: "サービス",
  usesImage: (variant) => variant === "photo",
  addGroup: "industry",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    // サービスの名前・札(料金・対象などの事実)・写真は、AI には書き直させない。説明の言い回しだけを対象にする(件数も変えない)
    list: { key: "items", name: "サービス", fields: [{ key: "desc", label: "説明" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["desc"]) }),
    note: "サービスの名前・札・写真は、AI は変えません（説明の言い回しだけを書き直します）。数字・条件は、そのままにします。",
  },
});
