import { image, list, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** 入力の上限(デザイン仕様 2.4) */
export const FLOW_LIMITS = { eyebrow: 24, heading: 24, lead: 60, title: 20, body: 100, duration: 8 } as const;

/** image = 「写真つき」のデザインだけで使う(無ければ大きな番号の面) */
export type FlowStep = { title: string; body: string; duration: string; image: string | null };
export type FlowProps = { eyebrow: string; heading: string; lead: string; steps: FlowStep[] };

export const newFlowStep = (): FlowStep => ({ title: "", body: "", duration: "", image: null });

/** 流れ: お問い合わせからご利用までなど、ステップを順に並べる */
export const flow = defineSection<"flow", FlowProps>({
  type: "flow",
  label: "流れ",
  description: "ご利用・ご依頼までのステップを、順に並べる",
  variants: [
    { id: "vertical", label: "縦に並べる" },
    { id: "horizontal", label: "横に並べる" },
    { id: "photo", label: "写真つきカード" },
  ],
  // 例の所要時間は「◯」で伏せてある(そのまま公開されても、本当の日数と誤解されないように)
  defaults: () => ({
    eyebrow: "FLOW",
    heading: "ご利用の流れ",
    lead: "お問い合わせから、最短◯日でご利用いただけます。",
    steps: [
      { title: "お問い合わせ", body: "お電話またはこのページのボタンから、ご希望をお知らせください。", duration: "約◯分", image: null },
      { title: "ご相談・お見積り", body: "内容をうかがい、費用と日程をご案内します。", duration: "◯営業日", image: null },
      { title: "ご確認・お申し込み", body: "内容にご納得いただけたら、日程を確定します。", duration: "", image: null },
      { title: "ご利用・お引き渡し", body: "当日は、ご案内のとおりにお越しください。", duration: "約◯分", image: null },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, FLOW_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, FLOW_LIMITS.heading, d.heading),
    lead: str(o.lead, FLOW_LIMITS.lead, d.lead),
    steps: Array.isArray(o.steps)
      ? list(o.steps, LP_LIST_MAX.flowSteps, (x) => ({
          title: str(x.title, FLOW_LIMITS.title),
          body: str(x.body, FLOW_LIMITS.body),
          duration: str(x.duration, FLOW_LIMITS.duration),
          image: image(x.image),
        }))
      : d.steps,
  }),
  needs: [],
  lists: [
    { path: "steps", label: "ステップ", max: LP_LIST_MAX.flowSteps, create: newFlowStep },
  ],
  rich: ["lead", "steps.*.body"],
  headerLinkLabel: "ご利用の流れ",
  usesImage: (variant) => variant === "photo",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    list: { key: "steps", name: "ステップ", fields: [{ key: "title", label: "見出し" }, { key: "body", label: "説明" }] },
    // 所要時間は事実なので、AI には書き直させない
    current: (p) => ({ heading: p.heading, lead: p.lead, steps: pickItems(p.steps, ["title", "body"]) }),
    note: "所要時間と写真は、AI は変えません。",
  },
});
