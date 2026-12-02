import { items, text } from "@/lp/sections/ai-kit";

export const galleryAi = { heading: text("見出し"), lead: text("説明文(空でもよい)"), images: items({ caption: text("写真の説明(空でもよい)") }, "写真の説明") };
