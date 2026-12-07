import { text } from "@/lp/sections/ai-kit";

// 連絡手段・受付時間は含めない(事実は AI に書き直させない)
export const contactAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内。受付時間・電話番号などの数字は書かない)"),
};
