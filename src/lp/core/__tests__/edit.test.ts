import { describe, expect, it } from "vitest";
import { DEFAULT_LP_HEADER, DEFAULT_LP_THEME, defaultHeaderLinks, headerLinks, type LpDoc, type LpSection, LP_HEADER_LINK_MAX, LP_MAX_SECTIONS, newSection, starterDoc } from "../doc";
import { commit, COALESCE_MS, duplicateSection, getSectionProp, initHistory, insertSection, moveSection, redo, removeSection, setHeader, toggleHeaderLink, setHeaderLinkLabel, setHidden, setParallax, setSectionProp, setTheme, setVariant, undo } from "../edit";

const ids = () => {
  let n = 0;
  return () => `s${++n}`;
};
const doc = (): LpDoc => {
  // s1 = hero, s2 = concept, s3 = menu, s4 = access, s5 = cta(新しいページの最初の内容は変わることがあるため、starterDoc には頼らない)
  const next = ids();
  const sections = (["hero", "concept", "menu", "access", "cta"] as const).map((t) => newSection(t, next()) as LpSection);
  // 設定(theme)は従来方式の既定(新しいページの既定はスタイルつき。スタイルの操作は style.test.ts)
  return { ...starterDoc(ids()), theme: { ...DEFAULT_LP_THEME }, sections, header: { ...DEFAULT_LP_HEADER, links: defaultHeaderLinks(sections) } };
};
const order = (d: LpDoc) => d.sections.map((s) => s.id);

describe("LP の編集操作", () => {
  it("文章を書き換える(入れ子の場所も)。元の doc は変えない", () => {
    const d = doc();
    const a = setSectionProp(d, "s1", "title", "新しい見出し");
    const b = setSectionProp(a, "s1", "button.label", "予約する");
    expect(getSectionProp(b.sections[0], "title")).toBe("新しい見出し");
    expect(getSectionProp(b.sections[0], "button.label")).toBe("予約する");
    expect(getSectionProp(b.sections[0], "button.kind")).toBe("booking");
    expect(getSectionProp(d.sections[0], "title")).toBe("ようこそ、私たちのお店へ。");
    expect(b.sections[1]).toBe(d.sections[1]); // ほかのセクションはそのまま
  });

  it("無い場所・型の違う値は書き込まない", () => {
    const d = doc();
    expect(setSectionProp(d, "s1", "nope", "x").sections[0]).toEqual(d.sections[0]);
    expect(setSectionProp(d, "s1", "title", 123).sections[0]).toEqual(d.sections[0]);
    expect(setSectionProp(d, "s1", "button.nope.deep", "x").sections[0]).toEqual(d.sections[0]);
    expect(setSectionProp(d, "zz", "title", "x")).toEqual(d);
  });

  it("一覧の項目も番号でたどって書き換える(ほかの項目はそのまま)", () => {
    const d = insertSection(doc(), 1, "reasons", "r");
    const e = setSectionProp(d, "r", "items.1.title", "新しい理由");
    expect(getSectionProp(e.sections[1], "items.1.title")).toBe("新しい理由");
    expect(getSectionProp(e.sections[1], "items.0.title")).toBe(getSectionProp(d.sections[1], "items.0.title"));
    expect(setSectionProp(d, "r", "items.9.title", "x")).toEqual(d); // 無い番号
    expect(setSectionProp(d, "r", "items.x.title", "x")).toEqual(d);
    expect(setSectionProp(d, "r", "items", "not array")).toEqual(d); // 配列を文字にはしない
    expect(setSectionProp(d, "r", "items.0", null)).toEqual(d); // 項目を null にはしない
  });

  it("写真は文字と null を行き来できる", () => {
    const d = setSectionProp(doc(), "s1", "image", "/site-assets/abc");
    expect(getSectionProp(d.sections[0], "image")).toBe("/site-assets/abc");
    expect(getSectionProp(setSectionProp(d, "s1", "image", null).sections[0], "image")).toBeNull();
  });

  it("デザイン案は、その種類にあるものだけ", () => {
    const d = doc();
    expect(setVariant(d, "s1", "split").sections[0].variant).toBe("split");
    expect(setVariant(d, "s1", "cards").sections[0].variant).toBe("center");
  });

  it("非表示・配色", () => {
    const d = setHidden(doc(), "s2", true);
    expect(d.sections[1].hidden).toBe(true);
    expect(setTheme(d, { palette: "sage" }).theme).toEqual({ palette: "sage", font: "sans", motion: "subtle", layout: "standard", parallax: { focusX: 50, focusY: 50, zoom: 100, cardClear: 0, cardBlur: true } });
    expect(setTheme(d, { motion: "none" }).theme).toEqual({ palette: "linen", font: "sans", motion: "none", layout: "standard", parallax: { focusX: 50, focusY: 50, zoom: 100, cardClear: 0, cardBlur: true } });
    expect(setTheme(d, { layout: "parallax" }).theme.layout).toBe("parallax");
    // パララックスの調整は一部だけ変えられ、ほかの値と元の内容は変わらない
    const a = setParallax(d, { zoom: 150 });
    expect(a.theme.parallax).toEqual({ focusX: 50, focusY: 50, zoom: 150, cardClear: 0, cardBlur: true });
    expect(setParallax(a, { cardClear: 30, cardBlur: false }).theme.parallax).toEqual({ focusX: 50, focusY: 50, zoom: 150, cardClear: 30, cardBlur: false });
    expect(d.theme.parallax.zoom).toBe(100);
  });

  it("移動: 端では動かない", () => {
    const d = doc();
    expect(order(moveSection(d, "s2", -1))).toEqual(["s2", "s1", "s3", "s4", "s5"]);
    expect(order(moveSection(d, "s5", 1))).toEqual(order(d));
    expect(order(moveSection(d, "s1", -1))).toEqual(order(d));
  });

  it("複製はすぐ下に、別の ID で。内容は別物(片方を変えても、もう片方は変わらない)", () => {
    const d = duplicateSection(doc(), "s2", "copy");
    expect(order(d)).toEqual(["s1", "s2", "copy", "s3", "s4", "s5"]);
    const e = setSectionProp(d, "copy", "heading", "別の見出し");
    expect(getSectionProp(e.sections[1], "heading")).toBe("コンセプト");
  });

  it("追加は指定の位置に、削除はその 1 つだけ", () => {
    const d = insertSection(doc(), 1, "cta", "new");
    expect(order(d)).toEqual(["s1", "new", "s2", "s3", "s4", "s5"]);
    expect(d.sections[1]).toMatchObject({ type: "cta", variant: "band", hidden: false });
    expect(order(insertSection(doc(), 99, "menu", "end")).at(-1)).toBe("end");
    expect(order(removeSection(d, "new"))).toEqual(["s1", "s2", "s3", "s4", "s5"]);
  });

  it("上限まで増やしたら、追加も複製もしない", () => {
    let d = doc();
    while (d.sections.length < LP_MAX_SECTIONS) d = insertSection(d, 0, "cta", `x${d.sections.length}`);
    expect(insertSection(d, 0, "cta", "over")).toBe(d);
    expect(duplicateSection(d, "s1", "over")).toBe(d);
  });
});

describe("ヘッダーの編集", () => {
  it("設定の一部を変える(元の doc は変えない)", () => {
    const d = doc();
    const a = setHeader(d, { style: "float", tone: "accent" });
    expect(a.header).toMatchObject({ style: "float", tone: "accent", show: "hero", enabled: true });
    expect(d.header.style).toBe("bar");
  });

  it("ページ内のリンクを足す・外す・名前を変える。上限・無いセクションには足さない", () => {
    const d = doc(); // 最初のリンク: s3(メニュー)・s4(アクセス)
    expect(d.header.links.map((l) => l.sectionId)).toEqual(["s3", "s4"]);
    let a = toggleHeaderLink(d, "s2", true);
    expect(headerLinks(a).map((l) => l.id)).toEqual(["s2", "s3", "s4"]); // ページの順
    expect(toggleHeaderLink(a, "s2", true)).toBe(a); // すでにある
    expect(toggleHeaderLink(a, "nope", true)).toBe(a);
    a = setHeaderLinkLabel(a, "s3", "料金のご案内（カット・カラー・パーマ）");
    expect(a.header.links.find((l) => l.sectionId === "s3")?.label).toBe("料金のご案内（カット・カラー・パーマ）".slice(0, 16));
    a = toggleHeaderLink(a, "s4", false);
    expect(a.header.links.map((l) => l.sectionId)).toEqual(["s3", "s2"]);
    for (const id of ["s1", "s4", "s5"]) a = toggleHeaderLink(a, id, true);
    expect(a.header.links).toHaveLength(LP_HEADER_LINK_MAX);
  });

  it("セクションを消すと、そのセクションへのリンクも外れる", () => {
    const d = doc();
    expect(removeSection(d, "s3").header.links.map((l) => l.sectionId)).toEqual(["s4"]);
  });
});

describe("元に戻す・やり直す", () => {
  it("同じ場所への続けての入力は 1 回分にまとめる", () => {
    const d0 = doc();
    let h = initHistory(d0);
    h = commit(h, setSectionProp(d0, "s1", "title", "あ"), "s1:title", 1000);
    h = commit(h, setSectionProp(h.present, "s1", "title", "あい"), "s1:title", 1500);
    h = commit(h, setSectionProp(h.present, "s1", "title", "あいう"), "s1:title", 2000);
    expect(h.past).toHaveLength(1);
    h = undo(h);
    expect(h.present).toBe(d0);
    h = redo(h);
    expect(getSectionProp(h.present.sections[0], "title")).toBe("あいう");
  });

  it("間が空いた入力、別の場所、key のない操作は別の 1 回", () => {
    const d0 = doc();
    let h = initHistory(d0);
    h = commit(h, setSectionProp(d0, "s1", "title", "あ"), "s1:title", 1000);
    h = commit(h, setSectionProp(h.present, "s1", "title", "あい"), "s1:title", 1000 + COALESCE_MS + 1);
    h = commit(h, setSectionProp(h.present, "s1", "lead", "x"), "s1:lead", 1000 + COALESCE_MS + 2);
    h = commit(h, moveSection(h.present, "s1", 1), null, 1000 + COALESCE_MS + 3);
    h = commit(h, moveSection(h.present, "s1", 1), null, 1000 + COALESCE_MS + 4);
    expect(h.past).toHaveLength(5);
  });

  it("新しい変更をすると、やり直しの分は消える。変化がなければ記録しない", () => {
    const d0 = doc();
    let h = commit(initHistory(d0), setHidden(d0, "s1", true), null, 1);
    h = undo(h);
    expect(h.future).toHaveLength(1);
    h = commit(h, setHidden(h.present, "s2", true), null, 2);
    expect(h.future).toHaveLength(0);
    expect(commit(h, h.present, null, 3)).toBe(h);
    expect(undo(initHistory(d0)).present).toBe(d0);
    expect(redo(initHistory(d0)).present).toBe(d0);
  });
});
