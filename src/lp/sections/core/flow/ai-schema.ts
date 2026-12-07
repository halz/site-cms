import { items, text } from "@/lp/sections/ai-kit";

export const flowAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内。日数や条件を 1 つ入れる)"),
  steps: items({ title: text("ステップの見出し(14 文字以内)"), body: text("説明(60 文字以内)") }, "ステップの見出しと説明"),
};
