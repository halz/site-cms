// セクションの種類の登録(AI の答えの形)。種類ごとの形(ai-schema.ts)を 1 つの表にする。
// zod を読むので、サーバー(AI への問い合わせ)とテストだけで使う。編集画面のブラウザ側・公開ページからは読まない
import { z } from "zod";
import type { LpSectionType } from "@/lp/core/doc";
import { accessAi } from "./core/access/ai-schema";
import { conceptAi } from "./core/concept/ai-schema";
import { contactAi } from "./core/contact/ai-schema";
import { ctaAi } from "./core/cta/ai-schema";
import { faqAi } from "./core/faq/ai-schema";
import { flowAi } from "./core/flow/ai-schema";
import { galleryAi } from "./core/gallery/ai-schema";
import { heroAi } from "./core/hero/ai-schema";
import { infoAi } from "./core/info/ai-schema";
import { mapAi } from "./core/map/ai-schema";
import { newsAi } from "./core/news/ai-schema";
import { peopleAi } from "./core/people/ai-schema";
import { priceAi } from "./core/price/ai-schema";
import { reasonsAi } from "./core/reasons/ai-schema";
import { statsAi } from "./core/stats/ai-schema";
import { voicesAi } from "./core/voices/ai-schema";
import { SECTION_DEFS } from "./defs";
import { areaAi } from "./industry/area/ai-schema";
import { clientsAi } from "./industry/clients/ai-schema";
import { notesAi } from "./industry/notes/ai-schema";
import { serviceAi } from "./industry/service/ai-schema";
import { timelineAi } from "./industry/timeline/ai-schema";
import { worksAi } from "./industry/works/ai-schema";
import { campaignAi } from "./salon/campaign/ai-schema";
import { menuAi } from "./salon/menu/ai-schema";
import { staffAi } from "./salon/staff/ai-schema";
import { instagramAi } from "./social/instagram/ai-schema";
import { reviewsAi } from "./social/reviews/ai-schema";
import { snsAi } from "./social/sns/ai-schema";

/** 種類ごとの、AI が変えてよい項目。登録した種類(defs.ts)に形が無いと、ここで型のエラーになる */
export const SECTION_AI_FIELDS: { [T in LpSectionType]: z.ZodRawShape } = {
  hero: heroAi,
  concept: conceptAi,
  reasons: reasonsAi,
  menu: menuAi,
  campaign: campaignAi,
  staff: staffAi,
  gallery: galleryAi,
  instagram: instagramAi,
  reviews: reviewsAi,
  sns: snsAi,
  map: mapAi,
  voices: voicesAi,
  faq: faqAi,
  access: accessAi,
  cta: ctaAi,
  price: priceAi,
  info: infoAi,
  stats: statsAi,
  flow: flowAi,
  people: peopleAi,
  news: newsAi,
  contact: contactAi,
  service: serviceAi,
  notes: notesAi,
  area: areaAi,
  clients: clientsAi,
  works: worksAi,
  timeline: timelineAi,
};

/** AI の答えの形: 3 つの案。それぞれに短い説明(summary)を付ける。fields = デザイン案(その種類で選べるもの)と、その種類の項目 */
export function proposalSchema(type: LpSectionType) {
  const variant = z.enum(SECTION_DEFS[type].variants.filter((v) => !v.aiHidden).map((v) => v.id) as [string, ...string[]]).describe("デザイン案の ID");
  return z.object({
    proposals: z.array(z.object({ summary: z.string().describe("この案の特徴を 20 文字程度で(例: 短く言い切る)"), fields: z.object({ variant, ...SECTION_AI_FIELDS[type] }) })).describe("3 つの案"),
  });
}
