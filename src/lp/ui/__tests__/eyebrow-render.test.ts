// 英字の小見出し(eyebrow)の欄(P6b)。従来の種類(見出しを持つ 11 種類)にも、省略できる eyebrow を足した。空(空白だけを含む)= 種類から自動で補う / 入力があればその文字。
// 効くのは新方式(スタイルあり)のページだけ。従来方式の HTML は変わらない。上限・正規化は、新しい 7 種類(料金・基本情報など)と同じ(24 字)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { autoEyebrow, CHAPTERS } from "@/lp/core/chapters";
import { DEFAULT_LP_THEME, defaultProps, type LpDoc, type LpSection, type LpSectionType, normalizeLpDoc, newSection } from "@/lp/core/doc";
import { textLimit } from "@/lp/core/edit";
import { EYEBROW_MAX } from "@/lp/core/kit";
import { FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";

/** 見出しを持つ従来の種類 11 つ。eyebrow の欄を足した */
const LEGACY_HEAD: [LpSectionType, string][] = [
  ["concept", "center"],
  ["reasons", "cards"],
  ["faq", "list"],
  ["access", "card"],
  ["gallery", "grid"],
  ["map", "wide"],
  ["voices", "cards"],
  ["menu", "list"],
  ["staff", "circle"],
  ["reviews", "cards"],
  ["instagram", "grid"],
];
/** 新しい 7 種類(はじめから eyebrow を持つ) */
const NEW_SEVEN: LpSectionType[] = ["flow", "price", "info", "news", "people", "stats", "contact"];

const doc = (sections: LpSection[], styled: boolean): LpDoc => ({
  v: 1,
  meta: { title: "", description: "" },
  theme: { ...DEFAULT_LP_THEME, ...(styled ? { style: "natural" as const, color: { kind: "style" as const }, font: "style" as const } : {}) },
  fixedCta: { mode: "none", items: [] },
  header: { enabled: false } as unknown as LpDoc["header"],
  sections,
});
const withEyebrow = (type: LpSectionType, variant: string, eyebrow: string | undefined): LpSection => {
  const s = richSection(type, variant, "x") as LpSection;
  const props = { ...(s.props as Record<string, unknown>) };
  if (eyebrow === undefined) delete props.eyebrow;
  else props.eyebrow = eyebrow;
  // 見出しは、ラベルが出る条件(見出し・要約・ラベルのどれか)を満たすように、必ず入れる
  if (type === "map") props.heading = "地図の見出し";
  return { ...s, props } as LpSection;
};
const labels = (html: string) => [...html.matchAll(/<p class="[^"]*lp-eyebrow[^"]*"[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]);

describe("従来の種類の eyebrow: 保存値の正規化", () => {
  it.each(LEGACY_HEAD)("%s: 項目が無い保存値は空(= 自動)。24 字で切る。文字でない値は空", (type) => {
    const norm = (props: Record<string, unknown>) => (normalizeLpDoc({ sections: [{ id: "a", type, variant: "x", props }] }).sections[0].props as { eyebrow: string }).eyebrow;
    expect(norm({})).toBe("");
    expect(norm({ eyebrow: "ABOUT US" })).toBe("ABOUT US");
    expect(norm({ eyebrow: "x".repeat(50) })).toHaveLength(EYEBROW_MAX);
    for (const v of [5, null, ["x"], { a: 1 }, true]) expect(norm({ eyebrow: v })).toBe("");
    expect((defaultProps(type) as { eyebrow: string }).eyebrow).toBe("");
  });

  it("上限は新しい 7 種類と同じ 24 字。画面の入力欄の上限(textLimit)もそろう", () => {
    expect(EYEBROW_MAX).toBe(24);
    for (const [type] of LEGACY_HEAD) expect(textLimit(newSection(type, "a") as LpSection, "eyebrow"), type).toBe(24);
    for (const type of NEW_SEVEN) expect(textLimit(newSection(type, "a") as LpSection, "eyebrow"), type).toBe(24);
  });
});

describe("従来の種類の eyebrow: 新方式のページの表示", () => {
  it.each(LEGACY_HEAD)("%s: 空・空白だけ・項目なし = 種類から補う。入力があればその文字", (type, variant) => {
    const auto = autoEyebrow(type);
    expect(auto, `${type} は補う種類`).not.toBeNull();
    const show = (e: string | undefined) => renderToStaticMarkup(createElement(LpView, { doc: doc([withEyebrow(type, variant, e)], true), data: FULL_DATA }));
    for (const e of ["", "   ", "　", undefined]) expect(labels(show(e)), `${type} ${JSON.stringify(e)}`).toContain(auto);
    expect(labels(show("ABOUT US"))).toContain("ABOUT US");
    expect(labels(show("ABOUT US"))).not.toContain(auto);
    expect(labels(show("私たちのこと"))).toContain("私たちのこと");
  });

  it("新しい 7 種類と同じ扱い: 空 = 自動、入力 = その文字(同じ見た目のクラス)", () => {
    for (const type of NEW_SEVEN) {
      const s = richSection(type, (richSection(type, "x", "x") as LpSection).variant, "x") as LpSection;
      const auto = CHAPTERS[type].label;
      const a = renderToStaticMarkup(createElement(LpView, { doc: doc([{ ...s, props: { ...(s.props as object), eyebrow: "" } } as LpSection], true), data: FULL_DATA }));
      const b = renderToStaticMarkup(createElement(LpView, { doc: doc([{ ...s, props: { ...(s.props as object), eyebrow: "HELLO" } } as LpSection], true), data: FULL_DATA }));
      expect(labels(a), type).toContain(auto);
      expect(labels(b), type).toContain("HELLO");
    }
  });

  it("従来方式のページ: eyebrow を入れても、HTML は 1 バイトも変わらない(欄を使わない)", () => {
    for (const [type, variant] of LEGACY_HEAD) {
      const base = renderToStaticMarkup(createElement(LpView, { doc: doc([withEyebrow(type, variant, "")], false), data: FULL_DATA }));
      const filled = renderToStaticMarkup(createElement(LpView, { doc: doc([withEyebrow(type, variant, "ABOUT US")], false), data: FULL_DATA }));
      expect(filled, type).toBe(base);
      expect(base).not.toContain("ABOUT US");
      expect(base).not.toContain("lp-eyebrow");
    }
  });
});
