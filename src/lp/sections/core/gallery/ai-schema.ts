import { items, text } from "@/lp/sections/ai-kit";

export const galleryAi = { heading: text("見出し"), lead: text("説明文(空でもよい)"), images: items({ caption: text("キャプション(写真の下に出る短い文。空でもよい)") }, "写真とキャプション") };
