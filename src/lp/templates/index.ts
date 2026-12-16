// 見本の置き場。ページを作る画面(見本から作る)は、ここから見本の一覧・1 つ・業種の絞り込みを読む。
// 見本を足す・直すときは、このフォルダのファイルだけを変える(作成済みのページは、作成時の指紋(doc.sample)で判定するので変わらない)。
// 業種はサロン・看板屋・飲食の 3 つ × 4 = 12 見本(設計 9 章の表 A。並びは業種ごとに、表の順)

import { SALON_LUXE } from "./salon-luxe";
import { SALON_NATURAL } from "./salon-natural";
import { SALON_AIRY } from "./salon-airy";
import { SALON_POP } from "./salon-pop";
import { SIGN_LOCAL } from "./sign-local";
import { SIGN_CATALOG } from "./sign-catalog";
import { SIGN_BRAND } from "./sign-brand";
import { SIGN_SALES } from "./sign-sales";
import { RESTAURANT_WA } from "./restaurant-wa";
import { RESTAURANT_GREIGE } from "./restaurant-greige";
import { RESTAURANT_MONO } from "./restaurant-mono";
import { RESTAURANT_STREET } from "./restaurant-street";
import { LP_TEMPLATE_INDUSTRIES, type LpTemplate, type LpTemplateIndustry } from "./types";

export { buildTemplateDoc } from "./build";
export { buildPageKindDoc, getPageKind, LP_PAGE_KINDS, pageKindChips, type LpPageKind, type LpPageKindId } from "./page-kinds";
export { mycrmHint, withMycrm, type MycrmHint } from "./mycrm";
export { previewData } from "./preview";
export { LP_TEMPLATE_INDUSTRIES, templateSection, type LpTemplate, type LpTemplateIndustry, type LpTemplateSection } from "./types";

/** 見本の一覧(並びはこの順。業種ごとに固まる) */
export const LP_TEMPLATES: readonly LpTemplate[] = [
  SALON_LUXE, SALON_NATURAL, SALON_AIRY, SALON_POP, SIGN_LOCAL, SIGN_CATALOG, SIGN_BRAND, SIGN_SALES, RESTAURANT_WA, RESTAURANT_GREIGE, RESTAURANT_MONO, RESTAURANT_STREET,
];

export const getTemplate = (id: string | null | undefined, all: readonly LpTemplate[] = LP_TEMPLATES): LpTemplate | null => all.find((t) => t.id === id) ?? null;

/** サイトの設定の「業種」の文字から、見本の絞り込みの初期値を決める(合わなければ null = すべて) */
export function industryFromBusinessKind(kind: string): LpTemplateIndustry | null {
  const k = kind.trim();
  if (!k) return null;
  if (/美容|サロン|ヘア|理容|ネイル|エステ|まつ(げ|毛)|カット/.test(k)) return "salon";
  if (/看板|サイン|屋外広告|広告美術|ネオン/.test(k)) return "sign";
  if (/飲食|レストラン|カフェ|食堂|居酒屋|バー|ビストロ|ラーメン|寿司|焼肉|喫茶|パン|ベーカリー/.test(k)) return "restaurant";
  return null;
}

/** 見本の業種を選んだときに、サイトの設定の業種へ入れる文字 */
export const businessKindOf = (industry: LpTemplateIndustry): string => LP_TEMPLATE_INDUSTRIES.find((i) => i.id === industry)?.businessKind ?? "";
