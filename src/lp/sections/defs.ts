// セクションの種類の登録(定義)。種類ごとの定義(def.ts)をパックごとに集めて 1 つの表にする。
// 種類を足すときは、パックに 1 行足し、LP_SECTION_ORDER に並べる位置を足す。
// 表示・編集フォーム・AI の答えの形は、それぞれ views.tsx / fields.tsx / ai-schemas.ts の対応表に足す
import { access } from "./core/access/def";
import { concept } from "./core/concept/def";
import { contact } from "./core/contact/def";
import { cta } from "./core/cta/def";
import { faq } from "./core/faq/def";
import { flow } from "./core/flow/def";
import { gallery } from "./core/gallery/def";
import { hero } from "./core/hero/def";
import { info } from "./core/info/def";
import { map } from "./core/map/def";
import { news } from "./core/news/def";
import { people } from "./core/people/def";
import { price } from "./core/price/def";
import { reasons } from "./core/reasons/def";
import { stats } from "./core/stats/def";
import { voices } from "./core/voices/def";
import { area } from "./industry/area/def";
import { clients } from "./industry/clients/def";
import { notes } from "./industry/notes/def";
import { service } from "./industry/service/def";
import { timeline } from "./industry/timeline/def";
import { works } from "./industry/works/def";
import { campaign } from "./salon/campaign/def";
import { menu } from "./salon/menu/def";
import { staff } from "./salon/staff/def";
import { instagram } from "./social/instagram/def";
import { reviews } from "./social/reviews/def";
import { sns } from "./social/sns/def";

/** 基本パック: どの業種でも使えるもの */
export const corePack = { hero, concept, reasons, gallery, voices, faq, cta, access, map, price, info, stats, flow, people, news, contact };
/** サロン向けパック: メニュー・スタッフ・プロモーションのデータを使うもの */
export const salonPack = { menu, staff, campaign };
/** 連携パック: Instagram・Google のデータを使うもの */
export const socialPack = { instagram, reviews, sns };

/** 業種向けパック(P7a): サービス一覧・注意事項・対応エリア・取引先。どの業種でも使える(実績・沿革は P7b で足す) */
export const industryPack = { service, notes, area, clients, works, timeline };

export const SECTION_DEFS = { ...corePack, ...salonPack, ...socialPack, ...industryPack };

/** 種類の並び順(セクションを追加する画面に出る順) */
export const LP_SECTION_ORDER = ["hero", "concept", "stats", "reasons", "works", "service", "price", "menu", "campaign", "staff", "people", "flow", "clients", "timeline", "gallery", "instagram", "reviews", "sns", "map", "area", "voices", "faq", "notes", "news", "info", "access", "contact", "cta"] as const satisfies readonly (keyof typeof SECTION_DEFS)[];

/** 新しく作ったページに、はじめから置くセクション */
export const LP_STARTER_SECTIONS = ["hero", "concept", "reasons", "faq", "access", "cta"] as const satisfies readonly (keyof typeof SECTION_DEFS)[];
