// LP(ランディングページ)の内容と設定。DB には触らない純関数。
// LP = セクションを縦に並べたもの。セクションは「種類・デザイン案(variant)・内容(props)」を持つ。
// デザイン案を差し替えても内容はそのまま残る(同じ種類のデザイン案は同じ props を使う)。

import { LP_SECTION_ORDER, LP_STARTER_SECTIONS, SECTION_DEFS } from "@/lp/sections/defs";
import { LP_PALETTE_IDS, type LpDeviceFontId, type LpPaletteId } from "./palette";
import { type LpColor, type LpDensity, type LpStyleId, normalizeFont, normalizeStyleFields } from "./style";
import { bool, image, type LpButton, type LpVariant, normalizeButton, obj, safeUrl, str, strc } from "./kit";
import { DEFAULT_LP_FIXED_CTA, type LpContactMethod, type LpFixedCta, normalizeContacts, normalizeFixedCta } from "./contacts";
import { type GbpCheck, normalizeGbpCheck } from "./seo-gbp";
import { DEFAULT_LP_SNS, type LpSns, normalizeSns } from "./sns";
import { DEFAULT_SEO_SETTINGS, type LpSeoSettings, normalizeSeoSettings } from "./seo-settings";
import { mapRichStrings, normalizeRich, parseRich } from "./rich";
import { phoneDigits } from "./phone";
import { type LpSample, normalizeSample } from "./sample";
import type { ListDef, SectionDef } from "./section-def";
import type { LpData, LpLinkData, LpSourceName, LpSources } from "./sources";

// ---- 配色・書体 ----

export { LP_FONTS, LP_PALETTE_IDS, LP_PALETTES, type LpPalette, type LpPaletteId } from "./palette";
/** 書体。sans / serif = 端末標準のゴシック体・明朝体(従来)、style = スタイルが決める書体(スタイルがあるページだけ。いまは端末標準の書体の並びで、Web フォントは P5b) */
export type LpFontId = LpDeviceFontId | "style";

/**
 * 公開ページの動き(.claude/skills/motion-design の「動きの性格」から、店舗のサイトに合う 2 つ)。
 * subtle = 上品(Premium: ゆっくり・はずまない)/ lively = 軽やか(Playful: 少しはずむ)。編集画面では動かさない
 */
export const LP_MOTIONS = {
  none: { label: "なし", hint: "動きを付けません" },
  subtle: { label: "上品", hint: "ゆっくり、ふわっと現れます（おすすめ）" },
  lively: { label: "軽やか", hint: "少しはずむように現れます" },
} as const;
export type LpMotionId = keyof typeof LP_MOTIONS;
export const LP_MOTION_IDS = Object.keys(LP_MOTIONS) as LpMotionId[];

/**
 * ページの組み方。parallax = 最初のセクション(メインビジュアル)の写真をページの背景として固定し、
 * ほかのセクションをカードにして重ねる(lp-parallax.css)。写真が無いときは配色の色を背景にする
 */
export const LP_LAYOUTS = {
  standard: { label: "標準", hint: "セクションを上から順に並べます" },
  parallax: {
    label: "パララックス",
    hint: "メインビジュアルの写真をページの背景に固定し、ほかのセクションをカードにして重ねます。スクロールすると、背景は奥でゆっくり動き、カードは起き上がるように手前を流れます（動きが「なし」のときは背景を固定するだけ）",
  },
} as const;
export type LpLayoutId = keyof typeof LP_LAYOUTS;
export const LP_LAYOUT_IDS = Object.keys(LP_LAYOUTS) as LpLayoutId[];

/**
 * パララックスの調整(lp-parallax.css)。
 * 背景の写真は画面の形(PC は横長・スマホは縦長)に合わせて切り取るので、切り取る枠を 1 つに決めるのではなく、
 * 「必ず見せる点」(focus)と「大きさ」(zoom)で決める。どの画面でも focus の点が見える範囲に入る
 */
export type LpParallax = {
  /** 必ず見せる点(写真の左上 0・右下 100 の %) */
  focusX: number;
  focusY: number;
  /** 写真の大きさ(%)。100 = 画面いっぱい(はみ出す分を切り取る)。上げると、focus のまわりを拡大して切り取る */
  zoom: number;
  /** カードの透過度(%)。0 = 透けない */
  cardClear: number;
  /** 透けた背景をぼかす(すりガラス)。文字が読みやすくなる */
  cardBlur: boolean;
};
export const LP_PARALLAX_ZOOM = { min: 100, max: 250 } as const;
/** 透過度の上限(これより透けると、写真によっては文字が読めなくなる) */
export const LP_PARALLAX_CLEAR_MAX = 60;
export const DEFAULT_LP_PARALLAX: LpParallax = { focusX: 50, focusY: 50, zoom: 100, cardClear: 0, cardBlur: true };

/**
 * ページの設定。style・color・density は省略できる(段階 2A。style.ts)。
 * style が無い = 従来方式(配色は palette、書体は font、余白・文字の大きさは今のコードの値。見た目を変えない)。
 * style がある = 新方式(トークンはスタイルから決まる。color の省略 = そのスタイルの既定色、density の省略 = そのスタイルの既定)
 */
export type LpTheme = {
  palette: LpPaletteId;
  font: LpFontId;
  motion: LpMotionId;
  layout: LpLayoutId;
  parallax: LpParallax;
  style?: LpStyleId;
  color?: LpColor;
  density?: LpDensity;
};
export const DEFAULT_LP_THEME: LpTheme = { palette: "linen", font: "sans", motion: "subtle", layout: "standard", parallax: DEFAULT_LP_PARALLAX };
/** 新しく作る空のページの設定(ナチュラル・スタイルの色・スタイルの書体)。保存済みのページには当てない(normalize は従来方式のまま読む) */
export const NEW_PAGE_LP_THEME: LpTheme = { ...DEFAULT_LP_THEME, font: "style", style: "natural", color: { kind: "style" } };

// ---- ボタンのリンク先(型と部品は kit.ts) ----

export { LP_BUTTON_KINDS, LP_LIST_MAX, safeUrl, type LpButton, type LpButtonKind, type LpVariant } from "./kit";
export {
  CONTACT_AUTO_IDS,
  CONTACT_DEFAULT_LABELS,
  CONTACT_KIND_LABELS,
  CONTACT_KINDS,
  CONTACT_LIMITS,
  canonicalContactValue,
  contactChoices,
  contactValueError,
  DEFAULT_LP_FIXED_CTA,
  fixedCtaLinks,
  LP_FIXED_CTA_MAX,
  LP_FIXED_CTA_MODE_IDS,
  LP_FIXED_CTA_MODES,
  resolveContacts,
  type ContactKind,
  type LpContactLink,
  type LpContactMethod,
  type LpFixedCta,
  type LpFixedCtaMode,
} from "./contacts";

// ---- セクション(種類ごとの定義は src/lp/sections/<パック>/<種類>/def.ts。ここでは登録された定義から型と一覧を作る) ----

export type { AccessProps } from "@/lp/sections/core/access/def";
export type { ConceptProps } from "@/lp/sections/core/concept/def";
export type { CtaProps } from "@/lp/sections/core/cta/def";
export type { FaqItem, FaqProps } from "@/lp/sections/core/faq/def";
export type { GalleryImage, GalleryProps } from "@/lp/sections/core/gallery/def";
export type { HeroProps } from "@/lp/sections/core/hero/def";
export type { MapProps } from "@/lp/sections/core/map/def";
export type { ReasonItem, ReasonsProps } from "@/lp/sections/core/reasons/def";
export type { VoiceItem, VoicesProps } from "@/lp/sections/core/voices/def";
export type { ContactMethodItem, ContactProps } from "@/lp/sections/core/contact/def";
export type { NewsItem, NewsProps } from "@/lp/sections/core/news/def";
export type { PeopleItem, PeopleProps } from "@/lp/sections/core/people/def";
export type { ServiceItem, ServiceProps } from "@/lp/sections/industry/service/def";
export type { NotesItem, NotesProps } from "@/lp/sections/industry/notes/def";
export type { AreaGroup, AreaProps } from "@/lp/sections/industry/area/def";
export type { ClientsItem, ClientsProps } from "@/lp/sections/industry/clients/def";
export type { WorksItem, WorksProps } from "@/lp/sections/industry/works/def";
export type { TimelineItem, TimelineOrder, TimelineProps } from "@/lp/sections/industry/timeline/def";
export type { CampaignProps } from "@/lp/sections/salon/campaign/def";
export type { MenuProps } from "@/lp/sections/salon/menu/def";
export { staffForLp, upsertMember, type StaffMember, type StaffProps } from "@/lp/sections/salon/staff/def";
export { INSTAGRAM_COUNTS, type InstagramProps } from "@/lp/sections/social/instagram/def";
export { pickReviews, REVIEW_COUNTS, REVIEW_POOL, type ReviewsProps } from "@/lp/sections/social/reviews/def";

type Defs = typeof SECTION_DEFS;
/** 種類の名前と、種類ごとの内容(props)の型。登録された定義から決まる */
export type LpSectionType = keyof Defs;
export type LpSectionProps = { [T in LpSectionType]: ReturnType<Defs[T]["defaults"]> };

/** その種類が使うお店のデータの名前(定義の needs)と、表示に渡すデータ(店舗情報・予約は、ボタンの行き先のためにどの種類にも渡す) */
export type LpSectionNeeds<T extends LpSectionType> = Defs[T]["needs"][number];
export type LpSectionData<T extends LpSectionType> = LpLinkData & Pick<LpSources, LpSectionNeeds<T>>;

export type LpSectionOf<T extends LpSectionType> = { id: string; type: T; variant: string; hidden: boolean; props: LpSectionProps[T] };
export type LpSection = { [T in LpSectionType]: LpSectionOf<T> }[LpSectionType];

/** 種類を問わずに定義を使うときの形(内容は種類ごとに違うので、使う側で種類に合わせる) */
type AnySectionDef = SectionDef<LpSectionType, Record<string, unknown>, LpSourceName>;
/** その種類の定義 */
export const sectionDef = (type: LpSectionType): AnySectionDef => SECTION_DEFS[type] as unknown as AnySectionDef;

/** その種類の「画面の上で足す・消す・並べ替えができる一覧」(定義の lists)。path が無ければ undefined */
export const sectionListDef = (type: LpSectionType, path: string): ListDef | undefined => sectionDef(type).lists?.find((l) => l.path === path);
/** 編集フォームの一覧用。定義に無い場所を指すのはプログラムの誤りなので、投げる */
export function sectionList(type: LpSectionType, path: string): ListDef {
  const l = sectionListDef(type, path);
  if (!l) throw new Error(`一覧の定義がありません: ${type}.${path}`);
  return l;
}

export const LP_SECTION_TYPES: LpSectionType[] = [...LP_SECTION_ORDER];

/** セクションの種類ごとの名前とデザイン案。先頭のデザイン案が既定 */
export const LP_SECTIONS = Object.fromEntries(LP_SECTION_TYPES.map((t) => [t, { label: SECTION_DEFS[t].label, description: SECTION_DEFS[t].description, variants: [...SECTION_DEFS[t].variants] }])) as {
  [T in LpSectionType]: { label: string; description: string; variants: LpVariant[] };
};

/** 写真を使うデザイン案(写真が未設定なら、編集画面で写真を選ぶよう案内する) */
export function variantUsesImage(type: LpSectionType, variant: string): boolean {
  return sectionDef(type).usesImage?.(variant) ?? false;
}

const isSectionType = (v: unknown): v is LpSectionType => typeof v === "string" && (LP_SECTION_TYPES as string[]).includes(v);

// ---- LP 全体 ----

/** meta = 検索結果や SNS に出るタイトルと説明(空なら LP の名前と店名から作る) */
export type LpDoc = {
  v: 1;
  meta: { title: string; description: string };
  theme: LpTheme;
  header: LpHeader;
  fixedCta: LpFixedCta;
  sections: LpSection[];
  /** 見本から作ったページが持つ、見本の ID と作成時の文章の指紋(core/sample.ts)。無ければ「サンプルのまま」を数えない */
  sample?: LpSample;
};

// お店のデータ(「設定」から自動で反映する内容)の形は sources.ts
export type { LpData, LpLinkData, LpReview, LpSourceName, LpSources } from "./sources";

// ---- 既定値 ----

export function defaultProps<T extends LpSectionType>(type: T): LpSectionProps[T] {
  return sectionDef(type).defaults() as LpSectionProps[T];
}

export function newSection<T extends LpSectionType>(type: T, id: string): LpSectionOf<T> {
  return { id, type, variant: LP_SECTIONS[type].variants[0].id, hidden: false, props: defaultProps(type) };
}

// ---- ヘッダー(スクロールすると上に出る帯。中身・出し方・見た目を選べる。lp-header.tsx / lp-header.css) ----

/** いつ出すか */
export const LP_HEADER_SHOWS = {
  hero: { label: "最初の画面を過ぎたら", hint: "最初のセクション（メインビジュアル）を読み終えて、下へ進んだところで出ます（おすすめ）" },
  up: { label: "上へ戻るときだけ", hint: "下へ読み進めている間は隠れ、少し上へ戻ると出ます。読むのを邪魔しません" },
  always: { label: "いつも", hint: "ページを開いたときから、いつも上に出しておきます" },
} as const;
export type LpHeaderShow = keyof typeof LP_HEADER_SHOWS;
export const LP_HEADER_SHOW_IDS = Object.keys(LP_HEADER_SHOWS) as LpHeaderShow[];

/** 形 */
export const LP_HEADER_STYLES = {
  bar: { label: "帯", hint: "画面の幅いっぱいの帯" },
  float: { label: "浮かぶカプセル", hint: "角の丸い帯が、上から少し離れて浮かびます" },
} as const;
export type LpHeaderStyle = keyof typeof LP_HEADER_STYLES;
export const LP_HEADER_STYLE_IDS = Object.keys(LP_HEADER_STYLES) as LpHeaderStyle[];

/** 色(配色に合わせる) */
export const LP_HEADER_TONES = {
  glass: { label: "すりガラス", hint: "後ろが少し透けて見えます" },
  base: { label: "地の色", hint: "ページの地の色で、しっかり塗ります" },
  accent: { label: "強調の色", hint: "配色の強調の色で塗り、文字を白くします" },
} as const;
export type LpHeaderTone = keyof typeof LP_HEADER_TONES;
export const LP_HEADER_TONE_IDS = Object.keys(LP_HEADER_TONES) as LpHeaderTone[];

/** ページ内のリンクの数の上限(スマホではメニューにまとめる) */
export const LP_HEADER_LINK_MAX = 5;
/** ページ内のリンクの短い名前(既定。ヘッダーの中で書き換えられる) */
export const LP_HEADER_LINK_LABELS = Object.fromEntries(LP_SECTION_TYPES.map((t) => [t, SECTION_DEFS[t].headerLinkLabel])) as Record<LpSectionType, string>;

export type LpHeaderLink = { sectionId: string; label: string };
export type LpHeader = {
  /** スクロールしたときに上にヘッダーを出す */
  enabled: boolean;
  show: LpHeaderShow;
  style: LpHeaderStyle;
  tone: LpHeaderTone;
  /** 左に出すもの: 店名の文字 / ロゴの画像(画像が無ければ店名) */
  brand: "name" | "logo";
  logo: string | null;
  /** ページ内のリンク(並びはページの順) */
  links: LpHeaderLink[];
  /** 予約などのボタン(showButton = false なら出さない) */
  showButton: boolean;
  button: LpButton;
  /** 電話をかけるボタン / Instagram のボタン / 営業時間 / 読み進みのバー */
  phone: boolean;
  instagram: boolean;
  hours: boolean;
  progress: boolean;
};
/** サイト共通のヘッダーの設定(複数ページのとき、全ページで同じ。ページ内のリンクはページごとなので含まない。lp-site に持つ) */
export type LpSiteHeader = Omit<LpHeader, "links">;
export const DEFAULT_LP_HEADER: LpHeader = {
  enabled: true,
  show: "hero",
  style: "bar",
  tone: "glass",
  brand: "name",
  logo: null,
  links: [],
  showButton: true,
  button: { label: "予約する", kind: "booking", url: "" },
  phone: false,
  instagram: false,
  hours: false,
  progress: false,
};

/** 既定のページ内のリンク(メニュー・スタッフ・アクセスなど、よく見られるものを 3 つまで) */
export function defaultHeaderLinks(sections: LpSection[]): LpHeaderLink[] {
  return sections
    .filter((s) => !s.hidden && sectionDef(s.type).headerLinkDefault)
    .slice(0, 3)
    .map((s) => ({ sectionId: s.id, label: "" }));
}

/** ヘッダーに出すページ内のリンク(ページの順。消した・非表示のセクションへのリンクは出さない。名前が空なら既定の名前) */
export function headerLinks(doc: Pick<LpDoc, "header" | "sections">): { id: string; label: string }[] {
  const byId = new Map(doc.header.links.map((l) => [l.sectionId, l.label.trim()]));
  return doc.sections.filter((s) => !s.hidden && byId.has(s.id)).map((s) => ({ id: s.id, label: byId.get(s.id) || LP_HEADER_LINK_LABELS[s.type] }));
}

/**
 * ヘッダーに出す中身(サーバーで決めて、ヘッダーの部品にはこれだけを渡す)。
 * ヘッダーの部品はブラウザで動くので、LpData をそのまま渡すと、非表示のスタッフ・メニューなども HTML に載ってしまうため
 */
export type LpHeaderView = {
  name: string;
  logo: string | null;
  cta: LpResolvedLink | null;
  tel: { href: string; number: string } | null;
  instagram: string | null;
  hours: string | null;
};
export function headerView(h: LpSiteHeader, data: LpData): LpHeaderView {
  const tel = phoneDigits(data.shop.phone);
  return {
    name: data.shop.name.trim(),
    logo: h.brand === "logo" ? h.logo : null,
    cta: h.showButton ? resolveButton(h.button, data) : null,
    tel: h.phone && tel ? { href: `tel:${tel}`, number: data.shop.phone } : null,
    instagram: h.instagram ? (data.instagram?.profileUrl ?? null) : null,
    hours: h.hours ? headerHoursText(data.shop) : null,
  };
}

/** ページ内のリンクの行き先(公開ページの目印・編集画面のセクションの枠の id) */
export const lpSectionAnchor = (id: string) => `lp-sec-${id}`;

/** ヘッダーに出す営業時間(例: 「10:00〜19:00・火曜定休」) */
export function headerHoursText(shop: LpData["shop"]): string {
  const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  const closed = [...shop.closedWeekdays].sort((a, b) => a - b).map((d) => days[d]).filter(Boolean);
  return `${hm(shop.openMin)}〜${hm(shop.closeMin)}${closed.length ? `・${closed.join("・")}曜定休` : ""}`;
}

/**
 * 内容の中に、文章の中のリンク([字](行き先))があるか(隠したセクションも数える)。
 * 従来方式のページで、リンクの文字色(強調色が地・面に対して 4.5:1 に足りない配色だけ)を足すかどうかの判断に使う。リンクが無いページは、公開 HTML を変えないため
 */
export function docHasRichLink(doc: { sections: readonly LpSection[] }): boolean {
  let found = false;
  for (const s of doc.sections) {
    mapRichStrings(s.props, sectionDef(s.type).rich, (v) => {
      if (!found && v.includes("](") && parseRich(v).some((n) => n.t === "link")) found = true;
      return v;
    });
    if (found) return true;
  }
  return false;
}

/** セクションの ID(LP の中で重ならなければよい) */
export const newSectionId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);

/**
 * このアプリで使えるセクションの種類: 使うお店のデータ(定義の needs)が、すべて用意できる種類だけ。
 * sources = このアプリが用意できるお店のデータ(差し込み口の features().sources)
 */
export function availableSectionTypes(sources: readonly LpSourceName[]): LpSectionType[] {
  return LP_SECTION_TYPES.filter((t) => sectionDef(t).needs.every((n) => sources.includes(n)));
}

/** 新しく作った LP の最初の内容。allowed = このアプリで使える種類(省略 = すべて) */
export function starterDoc(ids: () => string = newSectionId, allowed: readonly LpSectionType[] = LP_SECTION_TYPES): LpDoc {
  const sections = LP_STARTER_SECTIONS.filter((t) => allowed.includes(t)).map((t) => newSection(t, ids()) as LpSection);
  return {
    v: 1,
    meta: { title: "", description: "" },
    theme: { ...NEW_PAGE_LP_THEME },
    header: { ...DEFAULT_LP_HEADER, links: defaultHeaderLinks(sections) },
    // 新しいページは、スマホの下の帯(予約・電話)をはじめから出す。保存済みのページは「出さない」のまま(normalizeFixedCta)
    fixedCta: { ...DEFAULT_LP_FIXED_CTA },
    sections,
  };
}

/**
 * パララックスの背景にする写真: 最初に表示するセクションがメインビジュアルで、写真があるときはその写真。
 * それ以外は null(配色の色を背景にし、最初のセクションもカードにする)
 */
export function parallaxBackdrop(sections: LpSection[]): string | null {
  const first = sections.find((s) => !s.hidden);
  if (first?.type === "hero" && first.variant === "compact") return null; // 小さなメインビジュアルは、写真を出さない
  return (first && sectionDef(first.type).backdropImage?.(first.props)) || null;
}

// ---- 保存値の正規化(壊れた値・古い値が入っていても画面が落ちないようにする) ----

export function normalizeProps<T extends LpSectionType>(type: T, v: unknown): LpSectionProps[T] {
  const def = sectionDef(type);
  return def.normalize(obj(v), def.defaults()) as LpSectionProps[T];
}

export const LP_MAX_SECTIONS = 40;

function normalizeSection(v: unknown, used: Set<string>): LpSection | null {
  const o = obj(v);
  if (!isSectionType(o.type)) return null; // 知らない種類(将来の版で足したものなど)は捨てる
  const type = o.type;
  const variants = LP_SECTIONS[type].variants;
  let id = str(o.id, 40).replace(/[^A-Za-z0-9_-]/g, "");
  if (!id || used.has(id)) id = newSectionId();
  used.add(id);
  return {
    id,
    type,
    variant: variants.some((x) => x.id === o.variant) ? (o.variant as string) : variants[0].id,
    hidden: bool(o.hidden, false),
    // 太字・リンクを使える文章は、保存のとき(読むときも)壊れた記号をそろえる。記号が無い文章は変わらない(core/rich.ts)
    props: mapRichStrings(normalizeProps(type, o.props), SECTION_DEFS[type].rich, normalizeRich),
  } as LpSection;
}

/** 範囲の外・数でない値は、範囲の端か既定の値にする(整数に丸める) */
const clampInt = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

function normalizeParallax(v: unknown): LpParallax {
  const o = obj(v);
  const d = DEFAULT_LP_PARALLAX;
  return {
    focusX: clampInt(o.focusX, 0, 100, d.focusX),
    focusY: clampInt(o.focusY, 0, 100, d.focusY),
    zoom: clampInt(o.zoom, LP_PARALLAX_ZOOM.min, LP_PARALLAX_ZOOM.max, d.zoom),
    cardClear: clampInt(o.cardClear, 0, LP_PARALLAX_CLEAR_MAX, d.cardClear),
    cardBlur: bool(o.cardBlur, d.cardBlur),
  };
}

function normalizeHeader(v: unknown, sections: LpSection[]): LpHeader {
  // ヘッダーの設定が無い(この設定ができる前に作った)ページは、既定のヘッダー(よく見られるセクションへのリンクつき)
  if (v === undefined) return { ...DEFAULT_LP_HEADER, links: defaultHeaderLinks(sections) };
  const o = obj(v);
  const d = DEFAULT_LP_HEADER;
  const pick = <T extends string>(x: unknown, ids: readonly T[], fallback: T): T => ((ids as readonly string[]).includes(x as string) ? (x as T) : fallback);
  const ids = new Set(sections.map((s) => s.id));
  const seen = new Set<string>();
  const links = (Array.isArray(o.links) ? o.links : [])
    .map((l) => obj(l))
    .map((l) => ({ sectionId: str(l.sectionId, 40), label: str(l.label, 16) }))
    // 無くなったセクション・重なりは捨てる
    .filter((l) => ids.has(l.sectionId) && !seen.has(l.sectionId) && seen.add(l.sectionId))
    .slice(0, LP_HEADER_LINK_MAX);
  return {
    enabled: bool(o.enabled, d.enabled),
    show: pick(o.show, LP_HEADER_SHOW_IDS, d.show),
    style: pick(o.style, LP_HEADER_STYLE_IDS, d.style),
    tone: pick(o.tone, LP_HEADER_TONE_IDS, d.tone),
    brand: o.brand === "logo" ? "logo" : "name",
    logo: image(o.logo),
    links,
    showButton: bool(o.showButton, d.showButton),
    button: normalizeButton(o.button, d.button),
    phone: bool(o.phone, d.phone),
    instagram: bool(o.instagram, d.instagram),
    hours: bool(o.hours, d.hours),
    progress: bool(o.progress, d.progress),
  };
}

/** サイト共通のヘッダーの設定を読む(無い・壊れているときは null = まだ共通の設定が無い) */
export function normalizeSiteHeader(v: unknown): LpSiteHeader | null {
  if (v === undefined || v === null || typeof v !== "object" || Array.isArray(v)) return null;
  return siteHeaderOf(normalizeHeader(v, []));
}

/** ヘッダーの設定から、ページ内のリンクを除いたもの(サイト共通の設定の形) */
export function siteHeaderOf(h: LpHeader): LpSiteHeader {
  const { links: _links, ...rest } = h;
  void _links;
  return rest;
}

export function normalizeLpDoc(v: unknown): LpDoc {
  const o = obj(v);
  const theme = obj(o.theme);
  const styleFields = normalizeStyleFields(theme);
  const meta = obj(o.meta);
  const used = new Set<string>();
  const sections = (Array.isArray(o.sections) ? o.sections : [])
    .slice(0, LP_MAX_SECTIONS)
    .map((s) => normalizeSection(s, used))
    .filter((s): s is LpSection => s !== null);
  const sample = normalizeSample(o.sample, used);
  return {
    v: 1,
    meta: { title: strc(meta.title, 70), description: strc(meta.description, 200) },
    theme: {
      palette: (LP_PALETTE_IDS as string[]).includes(theme.palette as string) ? (theme.palette as LpPaletteId) : DEFAULT_LP_THEME.palette,
      font: normalizeFont(theme.font, styleFields.style !== undefined),
      // 動きの設定が無い(この設定ができる前に作った)ページは「上品」
      motion: (LP_MOTION_IDS as string[]).includes(theme.motion as string) ? (theme.motion as LpMotionId) : DEFAULT_LP_THEME.motion,
      layout: theme.layout === "parallax" ? "parallax" : "standard",
      parallax: normalizeParallax(theme.parallax),
      ...styleFields,
    },
    header: normalizeHeader(o.header, sections),
    fixedCta: normalizeFixedCta(o.fixedCta),
    sections,
    ...(sample ? { sample } : {}),
  };
}

// ---- URL 名(スラッグ) ----

/**
 * URL 名に使えない名前。公開 LP はドメインの直下(/<URL 名>)に出すので、アプリが使うパスと重ならないようにする:
 * 管理画面(admin)・API・写真の置き場所と、以前の URL(/site/…、管理画面が /admin に移る前の /reservations など。
 * 開くと新しい URL へ転送する)
 */
export const LP_RESERVED_SLUGS = [
  "admin",
  "api",
  "book",
  "site",
  "site-assets",
  "login",
  "lp",
  "lp-editor",
  "lp-preview",
  "reservations",
  "reception",
  "checkout",
  "messages",
  "customers",
  "inventory",
  "stocktake",
  "purchases",
  "suppliers",
  "sales",
  "reports",
  "marketing",
  "settings",
  "promotions",
  "audit",
  "receipt",
];

export const normalizeSlug = (v: string) => v.trim().toLowerCase();

/** URL 名の入力エラー。問題なければ null */
export function slugError(slug: string): string | null {
  if (!slug) return "URL 名を入力してください";
  if (slug.length > 40) return "URL 名は 40 文字以内にしてください";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return "URL 名は半角の英小文字・数字・ハイフンで入力してください（例: spring-campaign）";
  if (LP_RESERVED_SLUGS.includes(slug)) return `「${slug}」は URL 名に使えません`;
  return null;
}

// ---- 状態 ----

export type LpStatus = "draft" | "published" | "changed";
export const LP_STATUS_LABELS: Record<LpStatus, string> = { draft: "下書き", published: "公開中", changed: "公開中（未公開の変更あり）" };

/** draft = まだ公開していない / published = 公開中で下書きと同じ / changed = 公開中だが下書きに未公開の変更がある */
export function lpStatus(page: { draft: unknown; published: unknown | null }): LpStatus {
  if (page.published == null) return "draft";
  return JSON.stringify(page.draft) === JSON.stringify(page.published) ? "published" : "changed";
}

/**
 * そのページが使っているお店のデータの名前(表示しているセクションの needs を合わせたもの)。
 * 店舗情報と予約は、フッターとボタンの行き先に使うのでいつも入る
 */
export function neededSources(doc: Pick<LpDoc, "sections">): LpSourceName[] {
  const names = new Set<LpSourceName>(["shop", "booking"]);
  for (const s of doc.sections) if (!s.hidden) for (const n of sectionDef(s.type).needs) names.add(n);
  // 「お客様の声」は、Google の口コミを引用するときだけ使う
  if (doc.sections.some((s) => !s.hidden && s.type === "voices" && s.props.source === "google")) names.add("googleReviews");
  return [...names];
}

/** 検索結果などに出すタイトルと説明(未入力なら LP の名前と店名から作る) */
export function lpMeta(doc: LpDoc, pageTitle: string, shopName: string): { title: string; description: string } {
  // 説明に使える文章を持つセクション(メインビジュアルの説明文)のうち、最初に表示されるもの
  const lead = doc.sections.find((x) => !x.hidden && sectionDef(x.type).metaDescription);
  return {
    title: doc.meta.title.trim() || [pageTitle.trim(), shopName.trim()].filter(Boolean).join(" | "),
    description: doc.meta.description.trim() || ((lead && sectionDef(lead.type).metaDescription?.(lead.props)) ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
  };
}

// ---- ボタンのリンク先を決める ----

export type LpResolvedLink = { href: string; label: string; external: boolean };

/**
 * ボタンの行き先。出せないとき(電話番号が未設定・Instagram が未接続など)は null = ボタンを出さない。
 * 予約ボタンの行き先(サイトの設定)が無いときの「予約」ボタンは、電話があれば電話にする。
 */
export function resolveButton(b: LpButton, data: LpLinkData): LpResolvedLink | null {
  const label = b.label.trim();
  if (!label) return null;
  const tel = phoneDigits(data.shop.phone);
  if (b.kind === "url") {
    const href = safeUrl(b.url);
    return href ? { href, label, external: /^https?:/i.test(href) } : null;
  }
  // Instagram・Google の行き先(連携の設定から自動で入る。外のサイトなので別のタブで開く)
  if (b.kind === "instagram" || b.kind === "map") {
    const social = b.kind === "instagram" ? data.instagram?.profileUrl : data.map?.directionsUrl;
    return social ? { href: social, label, external: true } : null;
  }
  if (b.kind === "booking" && data.booking.enabled) return { href: data.booking.url, label, external: false };
  return tel ? { href: `tel:${tel}`, label, external: false } : null;
}

/** 表示されないボタンのあるセクション(電話番号も予約ボタンの行き先も未設定、など)。管理画面で知らせるために使う */
export function sectionsWithHiddenButton(doc: LpDoc, data: LpLinkData): LpSection[] {
  return doc.sections.filter((s) => {
    if (s.hidden || !sectionDef(s.type).hasButton) return false;
    if (s.type === "hero" && s.variant === "compact") return false; // 小さなメインビジュアルは、ボタンを出さない
    const { button } = s.props as { button: LpButton };
    return button.label.trim() !== "" && resolveButton(button, data) === null;
  });
}

// ---- 機能のオン・オフ(Godmode)と、オフの間の転送先 ----

export type LpSettings = {
  enabled: boolean; // LP 機能そのもののオン・オフ(Godmode だけが切り替える)
  offRedirect: boolean; // オフの間、公開ページへのアクセスを別の URL に転送する(オフなら 404)
  offRedirectUrl: string | null;
  adminOrigin: string | null; // 管理画面の URL(独自ドメインの LP から管理画面へ移るときに使う)。公開の操作のたびに記録する
  businessKind: string; // 業種(例: 飲食店・カフェ・整体院)。AI への前提「日本の◯◯」に使う。空なら「お店」
  bookingUrl: string | null; // 予約ボタンの行き先(外部の予約サイト)。空なら、電話のボタンになる
  contacts: LpContactMethod[]; // 連絡手段(LINE・メール・ほかの電話など)。予約・問い合わせのセクションと固定のボタンが、ここから選ぶ
  gbpCheck: GbpCheck | null; // Google ビジネスプロフィールと同じ表記か、確かめた記録(検索のチェック。core/seo-gbp.ts)
  sns: LpSns; // SNS・連絡先のアカウント(core/sns.ts)。フッター・検索への情報・セクション「SNS・動画」が使う
} & LpSeoSettings; // 「検索と AI への表示」(core/seo-settings.ts)

/** 業種の文字数の上限 */
export const LP_BUSINESS_KIND_MAX = 20;

export const DEFAULT_LP_SETTINGS: LpSettings = { enabled: false, offRedirect: false, offRedirectUrl: null, adminOrigin: null, businessKind: "", bookingUrl: null, contacts: [], gbpCheck: null, sns: DEFAULT_LP_SNS, ...DEFAULT_SEO_SETTINGS };

const httpUrl = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > 500) return null;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};

export function normalizeLpSettings(v: unknown): LpSettings {
  const o = obj(v);
  const origin = httpUrl(o.adminOrigin);
  return {
    enabled: o.enabled === true,
    offRedirect: o.offRedirect === true,
    offRedirectUrl: httpUrl(o.offRedirectUrl),
    adminOrigin: origin ? new URL(origin).origin : null,
    businessKind: str(o.businessKind, LP_BUSINESS_KIND_MAX).trim(),
    bookingUrl: httpUrl(o.bookingUrl),
    contacts: normalizeContacts(o.contacts),
    gbpCheck: normalizeGbpCheck(o.gbpCheck),
    sns: normalizeSns(o.sns),
    ...normalizeSeoSettings(o),
  };
}

/** 予約ボタンの行き先 URL の入力エラー(空は「使わない」なので OK)。問題なければ null */
export function bookingUrlError(url: string): string | null {
  if (!url.trim()) return null;
  return httpUrl(url) ? null : "予約ボタンの行き先は http:// か https:// で始まる URL を入力してください";
}

/** AI への前提「日本の◯◯」。業種が空なら fallback(このアプリは「お店」) */
export function lpPersona(businessKind: string, fallback: string): string {
  return `日本の${businessKind.trim() || fallback}`;
}

/** 転送先 URL の入力エラー。LP のドメイン自身へは転送できない(転送が終わらなくなる)。問題なければ null */
export function offRedirectUrlError(url: string, lpHosts: string[]): string | null {
  const u = httpUrl(url);
  if (!u) return "転送先は http:// か https:// で始まる URL を入力してください";
  if (lpHosts.includes(new URL(u).hostname.toLowerCase())) return "LP のドメイン自身には転送できません。別のサイトの URL を入力してください";
  return null;
}

/** LP 機能がオフのとき、公開ページへのアクセスをどうするか。URL = そこへ転送 / null = 404 */
export function offRedirectTarget(s: LpSettings): string | null {
  return !s.enabled && s.offRedirect ? s.offRedirectUrl : null;
}

// ---- 写真 ----

/** 保存できる写真の大きさの上限(ブラウザで長辺 1920px に縮小してから送るので、ふつうは 0.3〜0.8MB) */
export const LP_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** 1 つの LP に保存できる写真の数 */
export const LP_IMAGE_MAX_PER_PAGE = 100;

export type LpImageType = "image/jpeg" | "image/png" | "image/webp";

/**
 * 写真の形式をファイルの先頭のバイト列で判定する(送られてきた Content-Type は信用しない)。
 * JPEG・PNG・WebP 以外(SVG・HTML など)は null = 受け付けない
 */
export function sniffImageType(b: Uint8Array): LpImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/** 写真を保存できない理由。問題なければ null */
export function lpImageProblem(bytes: Uint8Array, countOnPage: number): string | null {
  if (bytes.length === 0) return "写真を選んでください";
  if (bytes.length > LP_IMAGE_MAX_BYTES) return "写真が大きすぎます（2MB まで）";
  if (!sniffImageType(bytes)) return "JPEG・PNG・WebP の写真を選んでください";
  if (countOnPage >= LP_IMAGE_MAX_PER_PAGE) return `1 つの LP に保存できる写真は ${LP_IMAGE_MAX_PER_PAGE} 枚までです`;
  return null;
}

/** 写真の ID(推測できない 32 桁の英数字)と、その URL */
export const LP_ASSET_ID_RE = /^[a-f0-9]{32}$/;
export const lpAssetUrl = (id: string) => `/site-assets/${id}`;
