import { items, text } from "@/lp/sections/ai-kit";

export const statsAi = {
  heading: text("見出し(16 文字程度。無ければ空)"),
  lead: text("1 行の要約(40 文字以内)"),
  items: items({ label: text("ラベル(12 文字以内)"), caption: text("補足(20 文字以内。無ければ空)") }, "数字のラベルと補足"),
};
