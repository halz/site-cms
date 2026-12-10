import { items, text } from "@/lp/sections/ai-kit";

export const notesAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内)"),
  // 数字・期限・割合・条件は事実。言い回しだけを直し、いまの文章のまま残す
  items: items({ body: text("本文(150 文字以内。数字・期限・割合・条件は、いまの文章のまま変えない)") }, "注意事項の本文"),
};
