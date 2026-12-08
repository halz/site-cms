// ページの種類(2 つ目以降のページを足すときの入口)。純粋なデータと関数だけ(画面・DB・サーバーを読まない)。
// 見本(templates/*.ts)との違い: 配色・書体・動き・ヘッダー・固定ボタンは、ホームのページからそのまま写す(ページどうしで見た目が揃うように)。
// 写すのは作った時点の 1 回だけ。あとでホームを変えても、作ったページは追従しない。
// 入るセクションは、いまあるものだけ(注意事項・施工事例・サービス・対応エリアなど、まだ無い種類は入れない)。
// 文章は、見本(templates/*.ts)と同じ決まり: 数字・固有名詞・料金は「◯」か「例:」で伏せ、お店の人向けの指示文(「書き換えてください」「ここに書きます」など)は入れない。
// 作り方も見本と同じ(buildTemplateDoc): 作成時の文章の指紋を doc.sample に残す。「サンプルのまま」の数え方は core/sample.ts の 1 つだけ。
// セクションの既定の文章(def.ts)には指示文が混じるものがあるので、使う欄は、ここで業種を決めつけない例文に置き換える

import { DEFAULT_LP_FIXED_CTA, DEFAULT_LP_HEADER, DEFAULT_LP_THEME, defaultHeaderLinks, type LpDoc, type LpSectionType, LP_SECTION_TYPES, LP_SECTIONS, newSectionId } from "@/lp/core/doc";
import { setTheme } from "@/lp/core/edit";
import { buildTemplateDoc } from "./build";
import { type LpTemplate, type LpTemplateSection, NO_LINKS, templateSection } from "./types";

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

/** 小さなメインビジュアル(見出しだけ。写真・ボタンなし)。説明は、無ければ空(あとから足せる) */
const head = (eyebrow: string, title: string, lead = "") => templateSection("hero", "compact", { eyebrow, title, lead, button: { label: "", kind: "booking", url: "" }, image: null });
const row = (name: string, price: string, desc: string, o: { from?: boolean; duration?: string } = {}) => ({ name, price, from: o.from ?? false, unit: "", duration: o.duration ?? "", desc, tag: "", photo: null });
const person = (name: string, role: string, bio: string) => ({ name, role, bio, facts: ["経験 ◯ 年", "", ""], photo: null, links: [...NO_LINKS] });
const cta = () => templateSection("cta", "band", {});

export const LP_PAGE_KINDS: readonly LpPageKind[] = [
  {
    id: "menu",
    label: "メニュー・料金",
    summary: "料金やメニューを、表で見せるページ",
    slug: "menu",
    sections: [
      head("MENU", "メニュー・料金"),
      templateSection("price", "list", {
        lead: "料金は目安です。内容によって変わる場合は、事前にお伝えします。",
        categories: [
          {
            name: "基本メニュー",
            note: "",
            rows: [
              row("メニュー名 ◯", "¥◯,◯◯◯", "内容と所要時間の目安です。くわしくはお問い合わせください。", { duration: "約◯分" }),
              row("メニュー名 ◯", "¥◯,◯◯◯", "内容によって料金が変わります。事前にお見積もりします。", { from: true, duration: "約◯分" }),
              row("メニュー名 ◯", "¥◯,◯◯◯", "はじめての方にも選びやすい、基本のメニューです。"),
            ],
          },
        ],
        footnote: "例: 表示は税込です。キャンセルは、◯日前までにご連絡ください。",
      }),
      cta(),
    ],
  },
  {
    id: "about",
    label: "お店について",
    summary: "お店の考え方・こだわり・人を伝えるページ",
    slug: "about",
    sections: [
      head("ABOUT", "お店について"),
      templateSection("concept", "center", {
        heading: "お店について",
        body: "お客様に、安心してお任せいただけるお店でありたい。それが、私たちのいちばんの思いです。\n◯◯年のあいだ、ひとりひとりのご要望に合わせたご提案を続けてきました。",
      }),
      templateSection("reasons", "cards", {
        items: [
          { title: "ていねいなご対応", body: "ご要望をじっくりうかがい、内容に合わせてご提案します。" },
          { title: "わかりやすい説明", body: "内容や料金は、お決めいただく前に、わかりやすくお伝えします。" },
          { title: "気軽に相談できる", body: "はじめての方も、小さなことでも、お気軽におたずねください。" },
        ],
      }),
      templateSection("people", "cards", {
        heading: "お店の人",
        lead: "ご相談をうかがう、スタッフをご紹介します。",
        items: [
          person("A さん(例)", "代表", "ご来店・ご相談の窓口をしています。まずは気軽にお声がけください。"),
          person("B さん(例)", "スタッフ", "お客様のご要望を、いちばんに考えて対応します。"),
          person("C さん(例)", "スタッフ", "わかりやすいご案内を心がけています。"),
        ],
      }),
      templateSection("stats", "row", { lead: "お店の実績や条件を、数字でご紹介します。" }),
      cta(),
    ],
  },
  {
    id: "access",
    label: "店舗情報・アクセス",
    summary: "住所・営業時間・行き方・地図をまとめるページ",
    slug: "access",
    sections: [
      head("ACCESS", "店舗情報・アクセス"),
      templateSection("info", "table", {
        rows: [
          { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay", kind: "text" },
          { label: "駐車場", value: "◯台あり", kind: "text" },
          { label: "ご予約", value: "◯日前までにご連絡ください", kind: "text" },
        ],
      }),
      templateSection("access", "simple", {}),
      templateSection("map", "wide", {}),
      cta(),
    ],
  },
  {
    id: "news",
    label: "お知らせ",
    summary: "お知らせを新しい順に並べるページ",
    slug: "news",
    sections: [
      head("NEWS", "お知らせ"),
      templateSection("news", "list", {
        items: [
          { date: "", title: "例: ◯月の営業日のお知らせ", body: "お休みや営業時間の変更を、お知らせします。", tag: "営業", url: "", image: null },
          { date: "", title: "例: 新しいメニューのご案内", body: "新しいメニューや期間限定のご案内を、お知らせします。", tag: "新着", url: "", image: null },
        ],
      }),
      cta(),
    ],
  },
  {
    id: "gallery",
    label: "ギャラリー",
    summary: "写真と Instagram を見せるページ",
    slug: "gallery",
    sections: [head("GALLERY", "ギャラリー", "お店の雰囲気や、仕上がりの写真をご紹介します。"), templateSection("gallery", "grid", {}), templateSection("instagram", "grid", {}), cta()],
  },
  {
    id: "blank",
    label: "白紙に近い形",
    summary: "見出しと一言だけ。あとは自由に足すページ",
    slug: "page",
    sections: [
      head("PAGE", "◯◯について"),
      templateSection("concept", "center", { heading: "◯◯について", body: "◯◯について、くわしくご案内します。\nご不明な点は、お気軽にお問い合わせください。" }),
      cta(),
    ],
  },
];

export const getPageKind = (id: string | null | undefined): LpPageKind | null => LP_PAGE_KINDS.find((k) => k.id === id) ?? null;

/** カードに出す、入るセクションの名前(使えない種類は除く) */
export const pageKindChips = (kind: LpPageKind, allowed: readonly LpSectionType[] = LP_SECTION_TYPES): string[] => kind.sections.filter((s) => allowed.includes(s.type)).map((s) => (s.type === "hero" ? "小さなメインビジュアル" : LP_SECTIONS[s.type].label));

/**
 * ページの種類から、新しいページの内容を作る。
 * home = ホームのページの内容(配色・書体・スタイル・色の決め方・余白の密度・動き・ヘッダー・固定ボタンを写す。無ければ既定)。使えない種類のセクション(allowed の外)は飛ばす。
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
  // スタイル・色の決め方・密度も、ホームと同じにする(従来方式のホームなら、どれも付けない)
  // (書体の「スタイルの書体」は、スタイルがないと成り立たないので、ここでスタイルと一緒に戻す)
  const styled = theme.style !== undefined ? { style: theme.style, color: theme.color, density: theme.density, font: theme.font } : {};
  return { ...doc, theme: setTheme(doc, styled).theme, header, fixedCta: { ...(home?.fixedCta ?? DEFAULT_LP_FIXED_CTA) } };
}
