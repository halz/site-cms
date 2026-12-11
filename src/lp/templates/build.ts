// 見本から、新しいページの内容(LpDoc)を作る。純粋な関数(セクションの ID は呼び出し側から受け取る)

import {
  DEFAULT_LP_FIXED_CTA,
  DEFAULT_LP_HEADER,
  NEW_PAGE_LP_THEME,
  defaultHeaderLinks,
  LP_HEADER_LINK_MAX,
  defaultProps,
  type LpDoc,
  type LpSection,
  type LpSectionType,
  LP_SECTION_TYPES,
  LP_SECTIONS,
  newSectionId,
  normalizeLpDoc,
  normalizeProps,
} from "@/lp/core/doc";
import { getSectionProp, textLimit } from "@/lp/core/edit";
import { SAMPLE_MARK, SAMPLE_MIN_LENGTH, sampleHash, stringLeaves } from "@/lp/core/sample";
import type { LpTemplate } from "./types";

/** 表 A の固定ボタン → いまの画面の固定ボタン(bottom / side / none)。auto = 下の帯 + ヘッダーのボタン、header = 固定せずヘッダーのボタンだけ(どちらもヘッダーのボタンは出す) */
const FIXED_CTA_MODE = { bottom: "bottom", side: "side", auto: "bottom", header: "none" } as const;

/** ヘッダーのリンク: 見本が選んだ種類の、最初のセクション(上限 LP_HEADER_LINK_MAX) */
function templateHeaderLinks(t: Pick<LpTemplate, "headerLinks">, sections: LpSection[]) {
  const picked = t.headerLinks.map((type) => sections.find((s) => s.type === type)).filter((s): s is LpSection => Boolean(s));
  if (!picked.length) return defaultHeaderLinks(sections);
  return picked.slice(0, LP_HEADER_LINK_MAX).map((s) => ({ sectionId: s.id, label: "" }));
}

/**
 * 見本を複製して、ページの内容を作る(セクションの ID は新しく振る)。
 * allowed = このアプリで使える種類(省略 = すべて)。使えない種類は飛ばす。meta は空、ヘッダーのリンクは既定、
 * doc.sample = 見本の ID と、作った時点の文章の指紋(文章の欄だけ。◯ を含むものは、◯ で数えるので指紋に入れない)
 */
export function buildTemplateDoc(t: LpTemplate, ids: () => string = newSectionId, allowed: readonly LpSectionType[] = LP_SECTION_TYPES): LpDoc {
  return buildDocFrom(
    t,
    // 新方式のページ(style あり・書体はスタイルの書体)。色・余白・固定ボタンは表 A の値
    { ...NEW_PAGE_LP_THEME, style: t.design.style, color: structuredClone(t.design.color), density: t.design.density },
    { ...DEFAULT_LP_FIXED_CTA, mode: FIXED_CTA_MODE[t.design.fixedCta] },
    ids,
    allowed,
  );
}

/** 見本の「中身」(セクション・ヘッダーの違い)に、設定(theme・fixedCta)を与えて、ページの内容を作る。ページの種類(page-kinds.ts)も、これを使う */
export function buildDocFrom(
  t: Pick<LpTemplate, "id" | "header" | "headerLinks" | "sections">,
  theme: LpDoc["theme"],
  fixedCta: LpDoc["fixedCta"],
  ids: () => string = newSectionId,
  allowed: readonly LpSectionType[] = LP_SECTION_TYPES,
): LpDoc {
  const sections: LpSection[] = [];
  for (const ts of t.sections) {
    if (!allowed.includes(ts.type)) continue;
    const variants = LP_SECTIONS[ts.type].variants;
    sections.push({
      id: ids(),
      type: ts.type,
      variant: variants.some((v) => v.id === ts.variant) ? ts.variant : variants[0].id,
      hidden: false,
      props: normalizeProps(ts.type, { ...defaultProps(ts.type), ...structuredClone(ts.props) }),
    } as LpSection);
  }
  const hashes: Record<string, string> = {};
  for (const s of sections) {
    const base = { props: defaultProps(s.type) } as LpSection;
    for (const { path, value } of stringLeaves(s.props)) {
      if (value.length < SAMPLE_MIN_LENGTH || value.includes(SAMPLE_MARK)) continue;
      if (path.split(".").at(-1) === "eyebrow") continue; // 英字の小見出し(HAIR SALON など)は、そのままでよい飾りなので数えない
      if (textLimit(s, path) === null) continue; // 文章の欄だけ(種類・URL・選択肢は入れない)
      if (getSectionProp(base, path) === value) continue; // 既定の文章のままの欄(見出しなど)は、書き換えなくてよい
      hashes[`${s.id}.${path}`] = sampleHash(value);
    }
  }
  return normalizeLpDoc({
    v: 1,
    meta: { title: "", description: "" },
    theme,
    header: { ...DEFAULT_LP_HEADER, ...t.header, links: templateHeaderLinks(t, sections) },
    fixedCta,
    sections,
    sample: { template: t.id, hashes },
  });
}
