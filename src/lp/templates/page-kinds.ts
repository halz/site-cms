// ページの種類(2 つ目以降のページを足すときの入口)。純粋なデータと関数だけ(画面・DB・サーバーを読まない)。
// 見本(templates/*.ts)との違い: 配色・書体・動き・ヘッダー・固定ボタンは、ホームのページからそのまま写す(ページどうしで見た目が揃うように)。
// 写すのは作った時点の 1 回だけ。あとでホームを変えても、作ったページは追従しない。
// 入るセクションは、いまあるものだけ(注意事項・施工事例・サービス・対応エリアなど、まだ無い種類は入れない)

import { DEFAULT_LP_FIXED_CTA, DEFAULT_LP_HEADER, DEFAULT_LP_THEME, defaultHeaderLinks, type LpDoc, type LpSectionType, LP_SECTION_TYPES, LP_SECTIONS, newSectionId } from "@/lp/core/doc";
import { buildTemplateDoc } from "./build";
import { type LpTemplate, type LpTemplateSection, templateSection } from "./types";

export type LpPageKindId = "menu" | "about" | "access" | "news" | "gallery" | "blank";

export type LpPageKind = {
  id: LpPageKindId;
  /** カードの名前 */
  label: string;
  /** カードの 1 行の説明 */
  summary: string;
  /** 既定の URL 名(使われていれば、画面が番号を足す) */
  slug: string;
  sections: LpTemplateSection[];
};

/** 小さなメインビジュアル(見出しだけ。写真・ボタンなし)。説明は空(あとから足せる) */
const head = (eyebrow: string, title: string) => templateSection("hero", "compact", { eyebrow, title, lead: "", button: { label: "", kind: "booking", url: "" }, image: null });
const cta = () => templateSection("cta", "band", {});

export const LP_PAGE_KINDS: readonly LpPageKind[] = [
  {
    id: "menu",
    label: "メニュー・料金",
    summary: "料金やメニューを、表で見せるページ",
    slug: "menu",
    sections: [head("MENU", "メニュー・料金"), templateSection("price", "list", {}), cta()],
  },
  {
    id: "about",
    label: "お店について",
    summary: "お店の考え方・こだわり・人を伝えるページ",
    slug: "about",
    sections: [head("ABOUT", "お店について"), templateSection("concept", "center", {}), templateSection("reasons", "cards", {}), templateSection("people", "cards", {}), templateSection("stats", "row", {}), cta()],
  },
  {
    id: "access",
    label: "店舗情報・アクセス",
    summary: "住所・営業時間・行き方・地図をまとめるページ",
    slug: "access",
    sections: [head("ACCESS", "店舗情報・アクセス"), templateSection("info", "table", {}), templateSection("access", "simple", {}), templateSection("map", "wide", {}), cta()],
  },
  {
    id: "news",
    label: "お知らせ",
    summary: "お知らせを新しい順に並べるページ",
    slug: "news",
    sections: [head("NEWS", "お知らせ"), templateSection("news", "list", {}), cta()],
  },
  {
    id: "gallery",
    label: "ギャラリー",
    summary: "写真と Instagram を見せるページ",
    slug: "gallery",
    sections: [head("GALLERY", "ギャラリー"), templateSection("gallery", "grid", {}), templateSection("instagram", "grid", {}), cta()],
  },
  {
    id: "blank",
    label: "白紙に近い形",
    summary: "見出しと一言だけ。あとは自由に足すページ",
    slug: "page",
    sections: [head("PAGE", "新しいページ"), templateSection("concept", "center", {}), cta()],
  },
];

export const getPageKind = (id: string | null | undefined): LpPageKind | null => LP_PAGE_KINDS.find((k) => k.id === id) ?? null;

/** カードに出す、入るセクションの名前(使えない種類は除く) */
export const pageKindChips = (kind: LpPageKind, allowed: readonly LpSectionType[] = LP_SECTION_TYPES): string[] => kind.sections.filter((s) => allowed.includes(s.type)).map((s) => (s.type === "hero" ? "小さなメインビジュアル" : LP_SECTIONS[s.type].label));

/**
 * ページの種類から、新しいページの内容を作る。
 * home = ホームのページの内容(配色・書体・動き・ヘッダー・固定ボタンを写す。無ければ既定)。使えない種類のセクション(allowed の外)は飛ばす。
 * 組み方は、パララックス以外を写す(写真のメインビジュアルが無いので、パララックスの背景が成り立たないため)
 */
export function buildPageKindDoc(kind: LpPageKind, home: LpDoc | null, ids: () => string = newSectionId, allowed: readonly LpSectionType[] = LP_SECTION_TYPES): LpDoc {
  const theme = home?.theme ?? DEFAULT_LP_THEME;
  const shell: LpTemplate = {
    id: `kind-${kind.id}`,
    industry: "salon",
    label: kind.label,
    summary: kind.summary,
    tags: [],
    theme: { palette: theme.palette, font: theme.font, motion: theme.motion, layout: theme.layout === "parallax" ? DEFAULT_LP_THEME.layout : theme.layout },
    fixedCta: home?.fixedCta.mode ?? DEFAULT_LP_FIXED_CTA.mode,
    header: {},
    headerLinks: [],
    design: { style: "minimal", color: { kind: "preset", id: theme.palette }, density: "normal", fixedCta: "none" },
    sections: kind.sections,
    sampleShop: { name: "", address: "", phone: "", openMin: 0, closeMin: 0, closedWeekdays: [] },
  };
  const doc = buildTemplateDoc(shell, ids, allowed);
  const header = { ...(home?.header ?? DEFAULT_LP_HEADER), links: [] as LpDoc["header"]["links"] };
  header.links = defaultHeaderLinks(doc.sections);
  return { ...doc, header, fixedCta: { ...(home?.fixedCta ?? DEFAULT_LP_FIXED_CTA) } };
}
