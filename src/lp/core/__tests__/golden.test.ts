// いまの動きを固定するテスト(文書の型・既定値・正規化・AI の形)。
// LP のコードを移す・分けるときに、動きが変わっていないことを確かめるためのもの。
// わざと変えたときは `npx vitest run -u` でスナップショットを更新し、差分を確かめてからコミットする
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  defaultHeaderLinks,
  defaultProps,
  headerLinks,
  headerView,
  LP_HEADER_LINK_LABELS,
  LP_SECTION_TYPES,
  LP_SECTIONS,
  lpMeta,
  normalizeLpDoc,
  parallaxBackdrop,
  sectionsWithHiddenButton,
  starterDoc,
  variantUsesImage,
} from "../doc";
import { proposalSchema } from "@/lp/sections/ai-schemas";
import { currentFields, LP_TEXT_PARTS, lpAiPrompt, lpAiSystem, textParts } from "../ai";
import { ALL_CASES, allTypesDoc, EMPTY_DATA, FULL_DATA, LEGACY_TYPES, richSection } from "./fixtures";

const ids = () => {
  let n = 0;
  return () => `s${++n}`;
};

describe("セクションの種類ごとの決まり", () => {
  it("種類の並び順(追加パネルに出る順)", () => {
    expect(LP_SECTION_TYPES).toMatchSnapshot();
  });

  it.each(LP_SECTION_TYPES)("%s: 名前・デザイン案・既定値・ヘッダーの名前・AI に直してもらえる場所", (type) => {
    expect({
      def: LP_SECTIONS[type],
      defaults: defaultProps(type),
      headerLabel: LP_HEADER_LINK_LABELS[type],
      textParts: LP_TEXT_PARTS[type],
      usesImage: LP_SECTIONS[type].variants.map((v) => [v.id, variantUsesImage(type, v.id)]),
    }).toMatchSnapshot();
  });
});

describe("ページ全体", () => {
  it("新しく作ったページ", () => {
    expect(starterDoc(ids())).toMatchSnapshot();
  });

  it("内容を入れた 14 種類のページは、正規化しても変わらない", () => {
    const doc = allTypesDoc();
    expect(normalizeLpDoc(doc)).toEqual(doc);
    expect(doc).toMatchSnapshot();
  });

  it("壊れた値・古い値を入れたページの正規化", () => {
    const junk = (type: string) => ({
      id: "x y/z",
      type,
      variant: "nope",
      hidden: "yes",
      props: {
        heading: 123,
        title: "t".repeat(500),
        lead: null,
        body: ["x"],
        note: { a: 1 },
        eyebrow: "E",
        period: 5,
        image: "javascript:alert(1)",
        button: { label: "L".repeat(100), kind: "review", url: "ftp://x" },
        items: [{ title: 1, body: "b", q: "q", a: 2, text: "t", name: 3, attribute: "a" }, "x", null],
        images: [{ src: "/ok.jpg", caption: 9 }, { src: "data:x", caption: "c" }],
        members: [{ staffId: 1, hidden: 1, photo: "//evil", bio: 2 }, { staffId: 1 }, { staffId: -1 }, { staffId: 2, photo: "/p.jpg", bio: "b" }],
        hiddenMenuIds: [1, 1, "2", -3, 4.5, 6],
        hiddenPromotionIds: "x",
        showDuration: "true",
        showHours: 0,
        showMap: false,
        showAddress: null,
        showPromotions: false,
        showButton: false,
        showSummary: false,
        showNames: "no",
        count: 5,
        sort: "random",
        linkLabel: 1,
        buttonLabel: "B".repeat(80),
        directionsLabel: "",
        unknown: "捨てる",
      },
    });
    const doc = normalizeLpDoc({
      v: 99,
      meta: { title: 1, description: "d".repeat(300) },
      theme: { palette: "nope", font: "serif", motion: "x", layout: "parallax", parallax: { focusX: -5, focusY: 250, zoom: 999, cardClear: "x", cardBlur: 0 } },
      header: { enabled: "x", show: "never", style: "float", tone: "accent", brand: "logo", logo: "//x", links: [{ sectionId: "nope" }, { sectionId: "xyz", label: "L".repeat(40) }], button: { kind: "tel" } },
      sections: [...LEGACY_TYPES.map(junk), junk("future-type"), "x", null],
    });
    // セクションの ID は作り直される(乱数)ので、数と種類だけ確かめてから固定の ID に置き換える
    expect(doc.sections.map((s) => s.type)).toEqual(LEGACY_TYPES);
    expect({ ...doc, sections: doc.sections.map((s, i) => ({ ...s, id: `n${i}` })) }).toMatchSnapshot();
  });

  it("ヘッダー・背景・検索向けの説明・表示されないボタン", () => {
    const doc = allTypesDoc("parallax");
    expect({
      defaultLinks: defaultHeaderLinks(doc.sections),
      links: headerLinks(doc),
      headerFull: headerView(doc.header, FULL_DATA),
      headerEmpty: headerView(doc.header, EMPTY_DATA),
      backdrop: parallaxBackdrop(doc.sections),
      backdropNoPhoto: parallaxBackdrop(starterDoc(ids()).sections),
      meta: lpMeta(doc, "春のキャンペーン", "Rota Hair"),
      hiddenButtonsFull: sectionsWithHiddenButton(doc, FULL_DATA).map((s) => s.type),
      hiddenButtonsEmpty: sectionsWithHiddenButton(doc, EMPTY_DATA).map((s) => s.type),
    }).toMatchSnapshot();
  });
});

describe("AI 編集", () => {
  it("AI への指示文(システム側)", () => {
    expect(lpAiSystem("日本の美容室")).toMatchSnapshot();
  });

  it.each(LP_SECTION_TYPES)("%s: AI の答えの形・今の内容・直せる場所", (type) => {
    const s = richSection(type, LP_SECTIONS[type].variants[0].id, "a1");
    expect({ schema: z.toJSONSchema(proposalSchema(type)), current: currentFields(s), parts: textParts(s) }).toMatchSnapshot();
  });

  it("AI に渡す本文(全体・1 か所)", () => {
    const section = richSection("hero", "split", "h1");
    const base = { section, instruction: "もっと短く", data: FULL_DATA, pageTitle: "春のキャンペーン" };
    expect([lpAiPrompt({ ...base, part: null }), lpAiPrompt({ ...base, part: "button.label" })]).toMatchSnapshot();
  });
});

it("見本は、種類 × デザイン案をすべて持つ", () => {
  expect(ALL_CASES.length).toBe(LP_SECTION_TYPES.reduce((n, t) => n + LP_SECTIONS[t].variants.length, 0));
});
