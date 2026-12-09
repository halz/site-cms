import { items, text } from "@/lp/sections/ai-kit";

export const worksAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内)"),
  // お客様名・エリア・内容・工期・種類・番号は返さない。題名の言い回しだけ。固有名詞・数字・寸法は、いまの文章のまま残す
  items: items({ title: text("事例の題名(20 文字以内。固有名詞・数字・寸法は、いまの文章のまま)") }, "事例の題名"),
};
