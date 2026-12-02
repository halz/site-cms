import { text } from "@/lp/sections/ai-kit";

// Google の口コミの本文は AI に見せない・変えない(見出し・説明・リンクの文字だけ)
export const reviewsAi = { heading: text("見出し"), lead: text("説明文(空でもよい)"), linkLabel: text("Google ですべての口コミを見るリンクの文字") };
