"use client";

// セクションの種類の登録(編集フォーム)。種類ごとの編集フォーム(fields.tsx)を 1 つの表にして、種類に合わせて振り分ける。
// 編集画面のブラウザ側だけで使う(公開ページからは読まない)
import type { ComponentType } from "react";
import type { LpSectionType } from "@/lp/core/doc";
import type { FieldsProps } from "@/lp/editor/field-kit";
import { AccessFields } from "./core/access/fields";
import { ConceptFields } from "./core/concept/fields";
import { ContactFields } from "./core/contact/fields";
import { CtaFields } from "./core/cta/fields";
import { FaqFields } from "./core/faq/fields";
import { FlowFields } from "./core/flow/fields";
import { GalleryFields } from "./core/gallery/fields";
import { HeroFields } from "./core/hero/fields";
import { InfoFields } from "./core/info/fields";
import { MapFields } from "./core/map/fields";
import { NewsFields } from "./core/news/fields";
import { PeopleFields } from "./core/people/fields";
import { PriceFields } from "./core/price/fields";
import { ReasonsFields } from "./core/reasons/fields";
import { StatsFields } from "./core/stats/fields";
import { VoicesFields } from "./core/voices/fields";
import { AreaFields } from "./industry/area/fields";
import { ClientsFields } from "./industry/clients/fields";
import { NotesFields } from "./industry/notes/fields";
import { ServiceFields } from "./industry/service/fields";
import { TimelineFields } from "./industry/timeline/fields";
import { WorksFields } from "./industry/works/fields";
import { CampaignFields } from "./salon/campaign/fields";
import { MenuFields } from "./salon/menu/fields";
import { StaffFields } from "./salon/staff/fields";
import { InstagramFields } from "./social/instagram/fields";
import { ReviewsFields } from "./social/reviews/fields";
import { SnsFields } from "./social/sns/fields";

/** 種類ごとの編集フォーム。登録した種類(defs.ts)に編集フォームが無いと、ここで型のエラーになる */
export const SECTION_FIELDS: { [T in LpSectionType]: ComponentType<FieldsProps<T>> } = {
  hero: HeroFields,
  concept: ConceptFields,
  reasons: ReasonsFields,
  menu: MenuFields,
  campaign: CampaignFields,
  staff: StaffFields,
  gallery: GalleryFields,
  instagram: InstagramFields,
  reviews: ReviewsFields,
  sns: SnsFields,
  map: MapFields,
  voices: VoicesFields,
  faq: FaqFields,
  access: AccessFields,
  cta: CtaFields,
  price: PriceFields,
  info: InfoFields,
  stats: StatsFields,
  flow: FlowFields,
  people: PeopleFields,
  news: NewsFields,
  contact: ContactFields,
  service: ServiceFields,
  notes: NotesFields,
  area: AreaFields,
  clients: ClientsFields,
  works: WorksFields,
  timeline: TimelineFields,
};

/** セクションの「内容」の欄を、その種類の編集フォームで出す */
export function SectionFields(props: FieldsProps<LpSectionType>) {
  // 種類と内容の組み合わせは LpSection の型で保証されている(表から取り出すと TypeScript が追えないので、ここだけ型を合わせる)
  const Fields = SECTION_FIELDS[props.section.type] as ComponentType<FieldsProps<LpSectionType>>;
  return <Fields {...props} />;
}
