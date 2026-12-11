// ページの見出し(h1)は 1 ページに 1 つ(検索・読み上げのため)。h1 を出すのは、メインビジュアル(hero)の見出しだけ。
// 12 の見本・ページの種類 6 つ・最初の 1 ページ(starterDoc)のどれも、描くと h1 がちょうど 1 つになることを確かめる
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { starterDoc, type LpDoc } from "@/lp/core/doc";
import { EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";
import { buildPageKindDoc, buildTemplateDoc, LP_PAGE_KINDS, LP_TEMPLATES } from "..";

const count = (doc: LpDoc, data: typeof FULL_DATA) => (renderToStaticMarkup(createElement(LpView, { doc, data })).match(/<h1[\s>]/g) ?? []).length;

describe("h1 は 1 ページに 1 つ", () => {
  for (const t of LP_TEMPLATES) {
    it(`見本 ${t.id}`, () => {
      const doc = buildTemplateDoc(t);
      for (const data of [FULL_DATA, EMPTY_DATA]) expect(count(doc, data)).toBe(1);
    });
  }
  for (const k of LP_PAGE_KINDS) {
    it(`ページの種類 ${k.id}`, () => {
      const doc = buildPageKindDoc(k, null);
      for (const data of [FULL_DATA, EMPTY_DATA]) expect(count(doc, data)).toBe(1);
    });
  }
  it("最初の 1 ページ(starterDoc)", () => {
    expect(count(starterDoc(), FULL_DATA)).toBe(1);
  });
});
