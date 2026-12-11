import { EYEBROW_MAX, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { normalizeSnsItems, SNS_TITLE_MAX, type SnsItem } from "@/lp/core/sns";

/** 入力の上限(デザイン仕様 7.4)。URL の上限は core/sns.ts(SNS_URL_MAX)。項目の数は LP_LIST_MAX.sns(6) */
export const SNS_LIMITS = { eyebrow: EYEBROW_MAX, heading: 40, lead: 120, title: SNS_TITLE_MAX } as const;

export type SnsProps = { eyebrow: string; heading: string; lead: string; items: SnsItem[] };

export const newSnsItem = (): SnsItem => ({ kind: "youtube", url: "", title: "" });

/** 登録してあるアカウントの数(状態の表示に使う) */
const accountCount = (s: { x: unknown; youtube: unknown; tiktok: unknown; facebook: unknown; threads: unknown; lineId: unknown }) => [s.x, s.youtube, s.tiktok, s.facebook, s.threads, s.lineId].filter(Boolean).length;

/**
 * SNS・動画: YouTube・X・TikTok・Instagram・Facebook・Threads の投稿や動画を並べる(URL を貼る)。LINE は設定の「SNS・連絡先」のものを使う。
 * 公開ページに出る埋め込みは、押したとき(または画面に近づいたとき)に外部のサービスから読み込む。編集画面は何も読み込まない(目印の枠だけ)
 */
export const sns = defineSection<"sns", SnsProps, "sns">({
  type: "sns",
  label: "SNS・動画",
  description: "YouTube・X・TikTok・Instagram・Facebook・Threads の投稿や動画を、URL を貼って並べる(LINE の友だち追加も)",
  variants: [
    { id: "cards", label: "カード並び(埋め込み)" },
    { id: "links", label: "リンクカード(埋め込みなし)" },
    { id: "feature", label: "1 本を大きく" },
  ],
  defaults: () => ({ eyebrow: "", heading: "SNS・動画", lead: "", items: [] }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, SNS_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, SNS_LIMITS.heading, d.heading),
    lead: str(o.lead, SNS_LIMITS.lead, d.lead),
    items: normalizeSnsItems(o.items),
  }),
  needs: ["sns"],
  lists: [{ path: "items", label: "SNS・動画", max: LP_LIST_MAX.sns, create: newSnsItem }],
  headerLinkLabel: "SNS",
  addGroup: "integration",
  status: ({ sns: s }) => {
    const n = accountCount(s);
    return n > 0 ? { ok: true, text: `SNS のアカウント ${n} 件が登録されています(LINE の友だち追加は、LINE ID を登録すると使えます)`, fix: "sns" } : { ok: false, text: "SNS が未設定です。設定 → SNS・連絡先で登録するか、項目を足してください", fix: "sns" };
  },
  // AI が変えてよいのは、見出し・要約・項目の見出しだけ。URL と種類は AI に見せず、変えさせない
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    list: { key: "items", name: "項目", fields: [{ key: "title", label: "見出し" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["title"]) }),
    note: "SNS の URL・種類は、AI は変えません(見出し・要約・項目の見出しだけを書き直します)。",
  },
});
