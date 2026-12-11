// 段階 1A より前(main 4e0cf49)のコードで作った文書を、そのまま固定して読むテスト。
// 保存済みのページは全項目を持つので、正規化しても 1 文字も変わらないこと。
// 変わるのは「項目が欠けている」「型が不正(null・数値・配列でない 等)」のときだけで、そのときは新しい既定の文になる。
// 空の文字列・空の配列は「入力された値」なので、そのまま残る
import { describe, expect, it } from "vitest";
import { defaultProps, LP_SECTION_TYPES, type LpDoc, normalizeLpDoc } from "../doc";
import { withoutEmptyAlt } from "./alt-keys";
import legacy from "./fixtures/main-4e0cf49-docs.json";

/** P6b で英字の小見出し(eyebrow)の項目が足された従来の種類(それまで eyebrow を持たなかったもの) */
const EYEBROW_ADDED = new Set(["concept", "reasons", "faq", "access", "gallery", "map", "voices", "menu", "staff", "reviews", "instagram"]);
const docs = legacy as unknown as { types: string[]; starter: LpDoc; defaults: LpDoc; rich: LpDoc };

/** 文書の中の 1 つのセクションの props を壊したもの */
function withProps(type: "hero" | "reasons" | "faq", patch: (p: Record<string, unknown>) => void): Record<string, unknown> {
  const doc = structuredClone(docs.defaults) as unknown as { sections: { type: string; props: Record<string, unknown> }[] };
  const s = doc.sections.find((x) => x.type === type)!;
  patch(s.props);
  return normalizeLpDoc(doc).sections.find((x) => x.type === type)!.props as Record<string, unknown>;
}

describe("main(段階 1A より前)で作った文書", () => {
  it("固定した文書は、14 種類をすべて含む", () => {
    // 段階 1B 以降で種類が増えても、固定した 14 種類は登録されたまま読める
    expect(docs.types).toHaveLength(14);
    for (const t of docs.types) expect(LP_SECTION_TYPES).toContain(t);
    expect(docs.defaults.sections.map((s) => s.type)).toEqual(docs.types);
    expect(docs.rich.sections.map((s) => s.type)).toEqual(docs.types);
  });

  it.each(["starter", "defaults", "rich"] as const)("%s: 正規化しても 1 文字も変わらない(旧い既定の文もそのまま残る)", (key) => {
    const doc = docs[key];
    // 変わるのは、段階 1B(後半)で足した「固定ボタン」の設定と、P6b で足した「英字の小見出し」(eyebrow。従来の種類のうち見出しを持つもの。空 = 自動)だけ。
    // 保存済みのページは「出さない」・空(見た目は変わらない。従来方式は eyebrow を使わない)
    const withEyebrow = { ...doc, sections: doc.sections.map((s) => (EYEBROW_ADDED.has(s.type) ? { ...s, props: { eyebrow: "", ...s.props } } : s)) };
    // 写真の説明(alt)の欄は空で加わるだけ(それを除くと 1 文字も変わらない)
    expect(withoutEmptyAlt(normalizeLpDoc(doc))).toEqual({ ...withEyebrow, fixedCta: { mode: "none", items: [] } });
  });

  it("旧い既定の文は、新しい既定の文に置き換わらない", () => {
    const hero = normalizeLpDoc(docs.defaults).sections.find((s) => s.type === "hero")!.props as { title: string };
    expect(hero.title).toBe("髪から、毎日を整える。");
    expect(hero.title).not.toBe((defaultProps("hero") as { title: string }).title);
  });
});

describe("項目が欠けている・型が不正な文書(新しい既定の文になる)", () => {
  const d = defaultProps("hero") as { title: string; lead: string };

  it.each([
    ["欠けている", (p: Record<string, unknown>) => delete p.title],
    ["undefined", (p: Record<string, unknown>) => (p.title = undefined)],
    ["null", (p: Record<string, unknown>) => (p.title = null)],
    ["数値", (p: Record<string, unknown>) => (p.title = 5)],
    ["配列", (p: Record<string, unknown>) => (p.title = ["x"])],
    ["オブジェクト", (p: Record<string, unknown>) => (p.title = { a: 1 })],
  ])("文字の項目が %s", (_, patch) => {
    expect(withProps("hero", patch).title).toBe(d.title);
  });

  it("空の文字列は、入力された値なのでそのまま残る", () => {
    expect(withProps("hero", (p) => (p.title = "")).title).toBe("");
  });

  it("文字の項目は、ほかの項目に影響しない", () => {
    const p = withProps("hero", (x) => delete x.title);
    expect(p.lead).toBe((docs.defaults.sections.find((s) => s.type === "hero")!.props as { lead: string }).lead);
  });

  it.each(["reasons", "faq"] as const)("%s: 一覧が配列でない(欠けている・null・文字・オブジェクト)なら、新しい既定の一覧になる", (type) => {
    const items = (defaultProps(type) as { items: unknown[] }).items;
    expect(items.length).toBeGreaterThan(0);
    for (const v of [undefined, null, "x", 3, { a: 1 }]) {
      expect(withProps(type, (p) => (p.items = v)).items).toEqual(items);
    }
  });

  it.each(["reasons", "faq"] as const)("%s: 空の一覧は、入力された値なのでそのまま残る", (type) => {
    expect(withProps(type, (p) => (p.items = [])).items).toEqual([]);
  });

  it.each(["reasons", "faq"] as const)("%s: 一覧の中の壊れた項目(null・文字)は、空の項目になって落ちない", (type) => {
    const items = withProps(type, (p) => (p.items = [null, "x", {}])).items as unknown[];
    expect(Array.isArray(items)).toBe(true);
    for (const it of items) expect(typeof it).toBe("object");
  });
});
