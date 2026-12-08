// ページの種類(2 つ目以降のページ)。ホームの配色・書体・ヘッダー・固定ボタンを 1 回だけ写し、いまあるセクションだけで作る
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_FIXED_CTA, DEFAULT_LP_HEADER, normalizeLpDoc, parallaxBackdrop, sectionsWithHiddenButton, LP_SECTION_TYPES, type LpDoc, type LpSectionType } from "@/lp/core/doc";
import { allTypesDoc, EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { setSectionProp } from "@/lp/core/edit";
import { sampleLeft, stringLeaves } from "@/lp/core/sample";
import { LpView } from "@/lp/ui/lp-view";
import { buildPageKindDoc, getPageKind, LP_PAGE_KINDS, pageKindChips } from "..";

const home: LpDoc = {
  ...allTypesDoc("standard"),
  theme: { ...allTypesDoc("standard").theme, palette: "sage", font: "serif", motion: "lively" },
  header: { ...DEFAULT_LP_HEADER, style: "float", tone: "accent", show: "always", phone: true, links: [] },
  fixedCta: { ...DEFAULT_LP_FIXED_CTA, mode: "side" },
};
let n = 0;
const ids = () => `k${++n}`;
const FORBIDDEN = new Set<string>(["notes", "works", "service", "area", "company"]); // まだ無い種類(P7・看板屋)

describe.each(LP_PAGE_KINDS)("ページの種類: $label", (kind) => {
  const doc = buildPageKindDoc(kind, home, ids);
  it("先頭は、見出しだけの小さなメインビジュアル(compact・写真とボタンなし)、末尾は予約・連絡", () => {
    expect(doc.sections[0].type).toBe("hero");
    expect(doc.sections[0].variant).toBe("compact");
    expect((doc.sections[0].props as { image: string | null }).image).toBeNull();
    expect(doc.sections.at(-1)?.type).toBe("cta");
  });
  it("いまあるセクションの種類だけを使う", () => {
    for (const s of doc.sections) {
      expect(LP_SECTION_TYPES).toContain(s.type);
      expect(FORBIDDEN.has(s.type)).toBe(false);
    }
  });
  it("配色・書体・動き・ヘッダー・固定ボタンは、ホームから写す", () => {
    expect(doc.theme).toMatchObject({ palette: "sage", font: "serif", motion: "lively", layout: "standard" });
    expect(doc.header).toMatchObject({ style: "float", tone: "accent", show: "always", phone: true });
    expect(doc.fixedCta.mode).toBe("side");
  });
  it("保存できる形(正規化しても変わらない)・ボタンの「表示されない」警告が出ない", () => {
    expect(normalizeLpDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
    // 小さなメインビジュアルは、ボタンの行き先が無くても警告に出ない(ボタンを出さないため)
    expect(sectionsWithHiddenButton(doc, EMPTY_DATA).some((s) => s.type === "hero")).toBe(false);
    expect(parallaxBackdrop(doc.sections)).toBeNull();
  });
  it("見出し(h1)は 1 つだけ。公開ページに描ける", () => {
    const html = renderToStaticMarkup(createElement(LpView, { doc, data: FULL_DATA, motion: true }));
    expect(html.match(/<h1[ >]/g)?.length).toBe(1);
  });
  it("カードのチップは、入るセクションの数と同じ", () => expect(pageKindChips(kind).length).toBe(doc.sections.length));
});

describe("ページの種類の作り方", () => {
  it("ホームの値を、あとから変えても、作ったページは変わらない(参照を共有しない)", () => {
    const h = structuredClone(home);
    const doc = buildPageKindDoc(LP_PAGE_KINDS[0], h, ids);
    h.theme.palette = "rose";
    h.header.style = "bar";
    expect(doc.theme.palette).toBe("sage");
    expect(doc.header.style).toBe("float");
  });
  it("ホームがパララックスのときは、標準の組み方にする(写真のメインビジュアルが無いため)", () => {
    const doc = buildPageKindDoc(LP_PAGE_KINDS[0], allTypesDoc("parallax"), ids);
    expect(doc.theme.layout).toBe("standard");
  });
  it("ホームがスタイルありなら、スタイル・色の決め方・密度・書体も同じにする。従来方式のホームなら、どれも付けない", () => {
    const styled: LpDoc = { ...allTypesDoc(), theme: { ...allTypesDoc().theme, font: "style", style: "pop", color: { kind: "brand", hex: "#2e7d32" }, density: "airy" } };
    const doc = buildPageKindDoc(LP_PAGE_KINDS[0], styled, ids);
    expect(doc.theme).toMatchObject({ font: "style", style: "pop", color: { kind: "brand", hex: "#2e7d32" }, density: "airy" });
    expect(normalizeLpDoc(doc)).toEqual(doc);
    const legacy = buildPageKindDoc(LP_PAGE_KINDS[0], allTypesDoc(), ids);
    for (const k of ["style", "color", "density"]) expect(legacy.theme).not.toHaveProperty(k);
  });
  it("ホームが無ければ、既定の配色になる", () => expect(buildPageKindDoc(LP_PAGE_KINDS[0], null, ids).theme.palette).toBe("linen"));
  it("使えない種類(Instagram の連携が無いなど)は飛ばす", () => {
    const allowed = LP_SECTION_TYPES.filter((t): t is LpSectionType => t !== "instagram");
    const gallery = LP_PAGE_KINDS.find((k) => k.id === "gallery")!;
    expect(buildPageKindDoc(gallery, home, ids, allowed).sections.some((s) => s.type === "instagram")).toBe(false);
    expect(pageKindChips(gallery, allowed)).not.toContain("Instagram");
  });
  it("種類の ID と URL 名は重ならない", () => {
    expect(new Set(LP_PAGE_KINDS.map((k) => k.id)).size).toBe(LP_PAGE_KINDS.length);
    expect(new Set(LP_PAGE_KINDS.map((k) => k.slug)).size).toBe(LP_PAGE_KINDS.length);
    expect(getPageKind("nope")).toBeNull();
  });
});

// ページの種類で作ったページも、見本から作ったページと同じ仕組み(作成時の指紋 + 「◯」)で「サンプルのまま」を数える
describe.each(LP_PAGE_KINDS)("ページの種類のサンプル: $label", (kind) => {
  const make = () => {
    let i = 0;
    return buildPageKindDoc(kind, home, () => `s${++i}`);
  };
  it("doc.sample が付き、見本と同じ数え方で、サンプルのまま残っている文章がある(作った直後は 1 か所以上)", () => {
    const doc = make();
    expect(doc.sample?.template).toBe(`kind-${kind.id}`);
    expect(sampleLeft(doc).total).toBeGreaterThan(0);
  });
  it("数字・固有名詞・料金は「◯」か「例:」で伏せ(数字がそのまま入らない)、お店の人向けの指示文は入っていない", () => {
    const doc = make();
    for (const s of doc.sections) {
      for (const { path, value } of stringLeaves(s.props)) {
        if (/^(?:ref|.*\.ref|.*\.kind|.*\.url|.*\.date)$/.test(path)) continue;
        expect(value, `${s.type}.${path}`).not.toMatch(/[0-9０-９]/);
        expect(value, `${s.type}.${path}`).not.toMatch(/書き換え|差し替え|入れ替え|置き換え|例文です|書きます|付けると|入れると|ここに|※/);
      }
    }
  });
  it("書き換えていくと、1 つずつ減って 0 になる(指紋で数えた分も、◯ で数えた分も)", () => {
    let doc = make();
    for (let guard = 0; guard < 200 && sampleLeft(doc).total > 0; guard++) {
      const it = sampleLeft(doc).items[0];
      const before = sampleLeft(doc).total;
      doc = setSectionProp(doc, it.sectionId, it.path, "書き換え済みの文章です") as LpDoc;
      expect(sampleLeft(doc).total).toBe(before - 1);
    }
    expect(sampleLeft(doc).total).toBe(0);
  });
  it("人の欄は、写真なしの丸(頭文字)が人ごとに変わる", () => {
    for (const s of make().sections.filter((x) => x.type === "people")) {
      const initials = (s.props as { items: { name: string }[] }).items.map((i) => i.name.trim().slice(0, 1));
      expect(new Set(initials).size).toBe(initials.length);
    }
  });
});
