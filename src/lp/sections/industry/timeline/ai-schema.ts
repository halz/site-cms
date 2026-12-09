import { items, text } from "@/lp/sections/ai-kit";

export const timelineAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内)"),
  // 年・題名(出来事)は返さない。本文の言い回しだけ。年・数字・固有名詞は、いまの文章のまま残す
  items: items({ body: text("出来事の本文(60 文字以内。年・数字・固有名詞は、いまの文章のまま)") }, "出来事の本文"),
};
