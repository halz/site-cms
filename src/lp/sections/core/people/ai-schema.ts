import { items, text } from "@/lp/sections/ai-kit";

// 名前・肩書・札・SNS・写真は含めない(事実は AI に書き直させない)
export const peopleAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内)"),
  items: items({ bio: text("その人の紹介文(60 文字以内。経歴・資格・数字は今の文にあるものだけを使い、新しく作らない)") }, "人ごとの紹介文"),
};
