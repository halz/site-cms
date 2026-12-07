import { text } from "@/lp/sections/ai-kit";

// お知らせの項目(日付・見出し・本文など)は含めない(事実は AI に書き直させない)
export const newsAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内。空でもよい)"),
};
