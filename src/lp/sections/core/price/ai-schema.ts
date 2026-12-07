import { items, text } from "@/lp/sections/ai-kit";

export const priceAi = {
  heading: text("見出し(16 文字程度)"),
  lead: text("1 行の要約(40 文字以内。数字か条件を 1 つ入れる)"),
  footnote: text("注記(キャンセル料・追加料金など。無ければ空)"),
  categories: items({ name: text("カテゴリ名"), note: text("カテゴリの補足"), rows: items({ name: text("品名"), desc: text("説明(40 文字以内)") }, "品名と説明") }, "カテゴリ"),
};
