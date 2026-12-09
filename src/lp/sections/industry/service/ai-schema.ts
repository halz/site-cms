import { items, text } from "@/lp/sections/ai-kit";

export const serviceAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内)"),
  // 名前・札(料金や対象などの事実)は返さない。説明の言い回しだけ。数字・条件・固有名詞は、いまの文章のまま残す
  items: items({ desc: text("サービスの説明(80 文字以内。数字・条件・固有名詞は、いまの文章のまま)") }, "サービスの説明"),
};
