// セクションの種類の登録(表示)。種類ごとの表示(view.tsx)を 1 つの表にして、種類に合わせて振り分ける。
// 表示の部品はフックを使わない(公開ページではサーバーで、編集画面ではブラウザで、同じ部品を描く)
import type { ComponentType } from "react";
import { isRichPath } from "@/lp/core/rich";
import { type LpData, type LpSection, type LpSectionType, sectionDef } from "@/lp/core/doc";
import type { LpRhythm } from "@/lp/core/rhythm";
import { lookOf, type LpTextRender, type SectionProps } from "@/lp/ui/section-kit";
import { Access } from "./core/access/view";
import { Concept } from "./core/concept/view";
import { Contact } from "./core/contact/view";
import { Cta } from "./core/cta/view";
import { Faq } from "./core/faq/view";
import { Flow } from "./core/flow/view";
import { Gallery } from "./core/gallery/view";
import { Hero } from "./core/hero/view";
import { Info } from "./core/info/view";
import { GoogleMap } from "./core/map/view";
import { News } from "./core/news/view";
import { People } from "./core/people/view";
import { Price } from "./core/price/view";
import { Reasons } from "./core/reasons/view";
import { Stats } from "./core/stats/view";
import { Voices } from "./core/voices/view";
import { Area } from "./industry/area/view";
import { Clients } from "./industry/clients/view";
import { Notes } from "./industry/notes/view";
import { Service } from "./industry/service/view";
import { Timeline } from "./industry/timeline/view";
import { Works } from "./industry/works/view";
import { Campaign } from "./salon/campaign/view";
import { Menu } from "./salon/menu/view";
import { Staff } from "./salon/staff/view";
import { Instagram } from "./social/instagram/view";
import { GoogleReviews } from "./social/reviews/view";
import { Sns } from "./social/sns/view";

/** 種類ごとの表示。登録した種類(defs.ts)に表示が無いと、ここで型のエラーになる */
export const SECTION_VIEWS: { [T in LpSectionType]: ComponentType<SectionProps<T>> } = {
  hero: Hero,
  concept: Concept,
  reasons: Reasons,
  menu: Menu,
  campaign: Campaign,
  staff: Staff,
  gallery: Gallery,
  instagram: Instagram,
  reviews: GoogleReviews,
  sns: Sns,
  map: GoogleMap,
  voices: Voices,
  faq: Faq,
  access: Access,
  cta: Cta,
  price: Price,
  info: Info,
  stats: Stats,
  flow: Flow,
  people: People,
  news: News,
  contact: Contact,
  service: Service,
  notes: Notes,
  area: Area,
  clients: Clients,
  works: Works,
  timeline: Timeline,
};

/** セクション 1 つを、その種類の表示で描く。editing = 編集画面で描く。styled = スタイルがあるページ(新方式。見た目の役割の印を付ける。従来方式は何も足さない)。rhythm = このセクションの余白・帯(core/rhythm.ts の planRhythm。新方式だけ)。webfont = Web フォントを読み込むページ(core/fonts.ts の lpUsesWebFont) */
export function LpSectionView({ section, data, text, editing = false, styled = false, webfont = false, rhythm }: { section: LpSection; data: LpData; text: LpTextRender; editing?: boolean; styled?: boolean; webfont?: boolean; rhythm?: LpRhythm }) {
  // 種類と内容の組み合わせは LpSection の型で保証されている(表から取り出すと TypeScript が追えないので、ここだけ型を合わせる)
  const View = SECTION_VIEWS[section.type] as ComponentType<SectionProps<LpSectionType>>;
  // 太字・リンクを使える欄(def.ts の rich)を、文章の描き方に伝える(表示側の view.tsx は気にしなくてよい)
  const patterns = sectionDef(section.type).rich;
  const richText: LpTextRender = patterns ? (t) => text({ ...t, rich: isRichPath(patterns, t.path) }) : text;
  return <View section={section} data={data} text={richText} editing={editing} look={lookOf(styled, webfont, rhythm)} />;
}
