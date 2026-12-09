import { INDUSTRY_FOOTNOTE_MAX, INDUSTRY_HEAD } from "@/lp/core/industry";
import { image, list, LP_LIST_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** 入力の上限(デザイン仕様 6.1) */
export const CLIENTS_LIMITS = { ...INDUSTRY_HEAD, footnote: INDUSTRY_FOOTNOTE_MAX, name: 24, kind: 10 } as const;

/** logo = 「ロゴ」のデザインだけで使う。名前は、ロゴの代わりの文字・読み上げの名前になる */
export type ClientsItem = { name: string; kind: string; logo: string | null };
export type ClientsProps = { eyebrow: string; heading: string; lead: string; footnote: string; items: ClientsItem[] };

export const newClientsItem = (): ClientsItem => ({ name: "", kind: "", logo: null });

/** 公開ページに出る項目(名前もロゴも空の項目は出さない。表示と余白の数え方が同じ判定を使う) */
export const clientsFilled = (x: Pick<ClientsItem, "name" | "logo">): boolean => Boolean(x.name.trim() || x.logo);

/** 取引先: お取引先の名前・ロゴを並べる(名前・ロゴ・種別ごと)。許可のある範囲で載せる */
export const clients = defineSection<"clients", ClientsProps>({
  type: "clients",
  label: "取引先",
  description: "お取引先・導入先の名前やロゴを並べる(許可のある範囲で)",
  variants: [
    { id: "names", label: "名前" },
    { id: "logos", label: "ロゴ" },
    { id: "kinds", label: "種別ごと" },
  ],
  defaults: () => ({
    eyebrow: "CLIENTS",
    heading: "取引先",
    lead: "これまでのお取引先の一部です。",
    footnote: "",
    items: ["A", "B", "C", "D", "E", "F"].map((c) => ({ name: `取引先 ${c}`, kind: "", logo: null })),
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, CLIENTS_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, CLIENTS_LIMITS.heading, d.heading),
    lead: str(o.lead, CLIENTS_LIMITS.lead, d.lead),
    footnote: str(o.footnote, CLIENTS_LIMITS.footnote),
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.clients, (x) => ({ name: str(x.name, CLIENTS_LIMITS.name), kind: str(x.kind, CLIENTS_LIMITS.kind), logo: image(x.logo) }))
      : d.items,
  }),
  needs: [],
  lists: [{ path: "items", label: "取引先", max: LP_LIST_MAX.clients, create: newClientsItem }],
  rich: ["lead"],
  headerLinkLabel: "取引先",
  addGroup: "industry",
  ai: {
    // 取引先の名前・種別・ロゴは事実。見出し・要約・注の言い回しだけを対象にする
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
      { path: "footnote", label: "注" },
    ],
    current: (p) => ({ heading: p.heading, lead: p.lead, footnote: p.footnote }),
    note: "取引先の名前・種別・ロゴは、AI は変えません（見出し・要約・注の言い回しだけを書き直します）。",
  },
});
