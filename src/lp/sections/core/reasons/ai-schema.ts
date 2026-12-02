import { items, text } from "@/lp/sections/ai-kit";

export const reasonsAi = { heading: text("見出し"), lead: text("説明文(空でもよい)"), items: items({ title: text("理由の見出し"), body: text("理由の説明") }, "理由") };
