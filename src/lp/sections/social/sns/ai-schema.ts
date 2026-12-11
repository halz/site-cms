import { items, text } from "@/lp/sections/ai-kit";

// 項目の URL・種類は含めない(AI に作らせない・変えさせない)
export const snsAi = { heading: text("見出し(16 文字程度)"), lead: text("1 行の要約(60 文字以内。空でもよい)"), items: items({ title: text("項目の見出し(20 文字以内。空でもよい)") }, "項目") };
