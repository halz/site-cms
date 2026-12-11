// P8 の前の修正 F2(日本語を含む英字ラベルは傾けない)の、描き方の検査。
// 英字ラベル(クラス lp-eyebrow)を出す経路は、共通の見出し部品 Headline(公開側と編集側)・SectionHead(自動ラベル・自分のラベル)・campaign・hero・文章の描き方(plainText・編集欄)など複数ある。
// 一部の経路だけ日本語の判定(lp-ja)を通っていると、公開ページだけ傾く(PR #23 の再レビューで、Headline の公開側の枝が漏れていた)。
// ここでは、全部の種類・全部のデザイン案を、新方式で描き、出てきた lp-eyebrow の要素すべてについて「lp-ja が付く ⇔ 日本語の字を含む」を確かめる(経路を足しても、漏れれば落ちる)。従来方式は lp-ja を 1 つも出さない
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_CASES, FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { hasJapanese, withEyebrowJa } from "@/lp/core/eyebrow-ja";
import type { LpSection } from "@/lp/core/doc";
import { LpSectionView } from "@/lp/sections/views";
import { plainText } from "../section-kit";

const view = (s: LpSection, styled: boolean) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data: FULL_DATA, text: plainText, editing: false, styled, webfont: styled }));
/** 出力の中の、lp-eyebrow を持つ要素(開きタグのクラスと、中の文字)を全部取り出す */
const eyebrows = (html: string) => [...html.matchAll(/<(?:p|span|h[1-6])\b[^>]*\bclass="([^"]*)"[^>]*>([^<]*)</g)].filter((m) => /(^|\s)lp-eyebrow(\s|$)/.test(m[1])).map((m) => ({ cls: m[1], text: m[2] }));
const withEyebrow = (type: string, variant: string, eyebrow: string): LpSection => {
  const s = richSection(type as LpSection["type"], variant, "x1");
  return "eyebrow" in (s.props as object) ? ({ ...s, props: { ...s.props, eyebrow } } as LpSection) : s;
};

describe("日本語の判定(hasJapanese・withEyebrowJa)", () => {
  it("ひらがな・カタカナ・漢字・全角の記号・半角カナを含めば日本語。英数字・半角の記号・空は違う", () => {
    for (const v of ["お知らせ", "ご案内 Guide", "ニュース", "新着", "其の一", "ＮＥＷＳ", "ｱｲｳ", "A、B", "NEWS・お知らせ"]) expect(hasJapanese(v), v).toBe(true);
    for (const v of ["NEWS", "Guide 01", "A-B / C", "", " ", "café", "№1"]) expect(hasJapanese(v), v).toBe(false);
  });
  it("lp-eyebrow を持つクラスで、日本語を含むときだけ lp-ja を足す(ほかの役割・従来方式のクラスは変えない)", () => {
    expect(withEyebrowJa("a lp-eyebrow", "お知らせ")).toBe("a lp-eyebrow lp-ja");
    expect(withEyebrowJa("lp-eyebrow", "お知らせ")).toBe("lp-eyebrow lp-ja");
    expect(withEyebrowJa("a lp-eyebrow", "NEWS")).toBe("a lp-eyebrow");
    expect(withEyebrowJa("a lp-lead", "お知らせ")).toBe("a lp-lead");
    expect(withEyebrowJa("a lp-eyebrows", "お知らせ")).toBe("a lp-eyebrows");
    expect(withEyebrowJa("a", "お知らせ")).toBe("a");
    expect(withEyebrowJa("", "お知らせ")).toBe("");
  });
});

describe("英字ラベルを出す全部の経路が、同じ日本語の判定を通る(新方式の公開・プレビューの描き方)", () => {
  const VALUES = ["お知らせ", "ご案内 Guide", "NEWS", ""]; // "" = 種類から補う自動のラベル(英字)
  it.each(ALL_CASES)("$type / $variant: lp-eyebrow の要素は、日本語を含むときだけ lp-ja が付く", ({ type, variant }) => {
    for (const v of VALUES) {
      for (const e of eyebrows(view(withEyebrow(type, variant, v), true))) expect(e.cls.split(/\s+/).includes("lp-ja"), `${type}/${variant} 「${v}」→ 「${e.text}」`).toBe(hasJapanese(e.text));
    }
  });
  it("空振りしていない: 日本語のラベルを入れた lp-eyebrow が、Headline を使う種類(concept・reasons・faq など)を含めて 12 種類以上で出て、全部に lp-ja が付く", () => {
    const types = new Set<string>();
    for (const { type, variant } of ALL_CASES) {
      const es = eyebrows(view(withEyebrow(type, variant, "お知らせ"), true)).filter((e) => e.text === "お知らせ");
      if (es.length > 0) types.add(type);
      for (const e of es) expect(e.cls, `${type}/${variant}`).toContain("lp-ja");
    }
    for (const t of ["concept", "reasons", "faq", "gallery", "voices", "access", "map", "campaign", "news", "price"]) expect([...types], t).toContain(t);
    expect(types.size).toBeGreaterThanOrEqual(12);
  });
  it("英字だけの NEWS・自動のラベル(英字)には lp-ja が付かない", () => {
    for (const { type, variant } of ALL_CASES) {
      for (const v of ["NEWS", ""]) expect(view(withEyebrow(type, variant, v), true), `${type}/${variant} 「${v}」`).not.toContain("lp-ja");
    }
  });
  it("従来方式(スタイル無し)の HTML には、lp-ja も lp-eyebrow も出ない", () => {
    for (const { type, variant } of ALL_CASES) {
      const html = view(withEyebrow(type, variant, "お知らせ"), false);
      expect(html, `${type}/${variant}`).not.toContain("lp-ja");
      expect(html, `${type}/${variant}`).not.toContain("lp-eyebrow");
    }
  });
});
