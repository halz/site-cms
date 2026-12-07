import { items, text } from "@/lp/sections/ai-kit";

export const infoAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内。条件を 1 つ入れる)"),
  note: text("補足(無ければ空)"),
  rows: items({ label: text("項目名(8 文字以内)"), value: text("内容(事実は変えず、書き方だけ整える)") }, "項目と内容"),
};
