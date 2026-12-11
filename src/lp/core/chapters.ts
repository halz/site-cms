// 見出しの型(段階 2C 後半 = P6b)。英字ラベル(eyebrow)の自動補いと、章の番号の振り方を決める純関数。
// 仕様: design/design-spec.md 3.5、design/style-review-p5.md 5.7(25 種類の表)。保存はしない(描くときに決める)。新方式(スタイルあり)のページだけが使う。
// 番号を振るのは、英字ラベルが実際に出るセクションのうち、種類が「章」のもの(15 種類)。メインビジュアル・予約・CTA・キャンペーン・Instagram・見出しの無い地図、
// 非表示のセクション、公開ページに何も出ないセクション(項目が 0 件など)は数えない(出るかどうかは core/rhythm.ts の sectionMetrics = 余白・帯と同じ判定)。
// 番号の見せ方はスタイルが決める(和 = 「其の一」/ 力強い = 「01」/ ほかの 3 スタイルは番号なし。lp-style.css)

import type { LpSection, LpSectionType } from "./doc";

export type LpChapterRule = {
  /** 英字ラベルが空のときに補う文字(null = 補わない) */
  label: string | null;
  /** 章の番号を振る種類か */
  numbered: boolean;
};

/**
 * 25 種類の表(design/style-review-p5.md 5.7)。hero は自分の英字ラベルを持つ(補わない・数えない)。
 * map は、見出しがあるときだけ「MAP」を補って番号を振る(見出しが空なら何も出さない = 地図は見出しなしが多いため)
 */
export const CHAPTERS: Record<LpSectionType, LpChapterRule> = {
  hero: { label: null, numbered: false },
  concept: { label: "CONCEPT", numbered: true },
  reasons: { label: "REASON", numbered: true },
  flow: { label: "FLOW", numbered: true },
  price: { label: "PRICE", numbered: true },
  menu: { label: "MENU", numbered: true },
  people: { label: "STAFF", numbered: true },
  staff: { label: "STAFF", numbered: true },
  stats: { label: "NUMBERS", numbered: true },
  news: { label: "NEWS", numbered: true },
  faq: { label: "FAQ", numbered: true },
  info: { label: "INFO", numbered: true },
  access: { label: "ACCESS", numbered: true },
  gallery: { label: "GALLERY", numbered: true },
  voices: { label: "VOICE", numbered: true },
  reviews: { label: "REVIEW", numbered: true },
  map: { label: "MAP", numbered: true },
  contact: { label: "CONTACT", numbered: false },
  cta: { label: null, numbered: false },
  campaign: { label: "CAMPAIGN", numbered: false },
  instagram: { label: "INSTAGRAM", numbered: false },
  // SNS・動画(P10): 英字ラベルは補うが、章の番号は振らない(Instagram と同じ。外部の表示が主役のため)
  sns: { label: "SNS", numbered: false },
  // 業種向け(P7a): 4 種類とも英字ラベルを補い、章の番号を振る
  service: { label: "SERVICE", numbered: true },
  notes: { label: "NOTICE", numbered: true },
  area: { label: "AREA", numbered: true },
  clients: { label: "CLIENTS", numbered: true },
  // 業種向け(P7b): 2 種類とも英字ラベルを補い、章の番号を振る
  works: { label: "WORKS", numbered: true },
  timeline: { label: "HISTORY", numbered: true },
};

/** 種類から補う英字ラベル(補わない種類は null) */
export const autoEyebrow = (type: LpSectionType): string | null => CHAPTERS[type].label;

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/**
 * 見出しのまとまり(英字ラベル・見出し・要約)の文字。キャンペーンだけ見出しが title。
 * SectionHead は、この 3 つのどれかがあれば英字ラベルを出す(英字ラベルが空なら、種類から補う)
 */
export function headTexts(s: LpSection): { eyebrow: string; heading: string; lead: string } {
  const p = s.props as Record<string, unknown>;
  return { eyebrow: text(p.eyebrow), heading: text(s.type === "campaign" ? p.title : p.heading), lead: text(p.lead) };
}

/** このセクションに、英字ラベルが出るか(出るなら、番号を振る種類は番号がつく) */
export function showsEyebrow(s: LpSection): boolean {
  const rule = CHAPTERS[s.type];
  const h = headTexts(s);
  if (s.type === "hero") return false;
  // 地図は見出しがあるときだけ(見出しが空の地図は、ラベルも番号も無い)
  if (s.type === "map") return h.heading.trim() !== "";
  if (rule.label === null && !h.eyebrow.trim()) return false;
  return Boolean(h.eyebrow.trim() || h.heading.trim() || h.lead.trim());
}

/** 章の番号を振る種類で、英字ラベルが出るセクションか */
export const isChapter = (s: LpSection): boolean => CHAPTERS[s.type].numbered && showsEyebrow(s);

/**
 * 章の番号(1 から)。ids = 公開ページに出る順のセクション(非表示・何も出ないセクションは、呼ぶ側で除いておく)。
 * 番号を振らないセクションは結果に入らない
 */
export function planChapters(shown: readonly LpSection[]): Map<string, number> {
  const out = new Map<string, number>();
  let n = 0;
  for (const s of shown) if (isChapter(s)) out.set(s.id, ++n);
  return out;
}
