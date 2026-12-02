// セクションの登録の決まり(種類を足したときに、足し忘れ・書き間違いに気づくためのテスト)
import { describe, expect, it } from "vitest";
import { normalizeLpDoc } from "@/lp/core/doc";
import type { SectionDef } from "@/lp/core/section-def";
import type { LpSourceName } from "@/lp/core/sources";
import { corePack, LP_SECTION_ORDER, LP_STARTER_SECTIONS, salonPack, SECTION_DEFS, socialPack } from "../defs";

type AnyDef = SectionDef<string, Record<string, unknown>, LpSourceName>;
const defs = Object.entries(SECTION_DEFS) as unknown as [string, AnyDef][];
const SOURCES: LpSourceName[] = ["shop", "menus", "staff", "booking", "map", "instagram", "googleReviews", "promotions"];

describe("セクションの登録", () => {
  it("登録の名前と、定義の type が同じ", () => {
    for (const [key, def] of defs) expect(def.type).toBe(key);
  });

  it("並び順(LP_SECTION_ORDER)は、登録した種類を 1 回ずつすべて含む", () => {
    expect([...LP_SECTION_ORDER].sort()).toEqual(Object.keys(SECTION_DEFS).sort());
    expect(new Set(LP_SECTION_ORDER).size).toBe(LP_SECTION_ORDER.length);
  });

  it("パックは重ならない(同じ種類を 2 つのパックに入れない)", () => {
    const keys = [corePack, salonPack, socialPack].flatMap((p) => Object.keys(p));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(defs.length);
  });

  it("新しいページに置く種類は、登録されている", () => {
    for (const t of LP_STARTER_SECTIONS) expect(Object.keys(SECTION_DEFS)).toContain(t);
  });

  it.each(defs)("%s: 定義の中身がそろっている", (_, def) => {
    expect(def.label.trim()).not.toBe("");
    expect(def.description.trim()).not.toBe("");
    expect(def.headerLinkLabel.trim()).not.toBe("");
    // デザイン案は 1 つ以上で、ID が重ならない(先頭が既定)
    expect(def.variants.length).toBeGreaterThanOrEqual(1);
    expect(new Set(def.variants.map((v) => v.id)).size).toBe(def.variants.length);
    // 使うデータの名前は、決まっている名前だけ
    for (const n of def.needs) expect(SOURCES).toContain(n);
  });

  it.each(defs)("%s: 既定の内容は、正規化しても変わらない(毎回新しい値を返す)", (_, def) => {
    const d = def.defaults();
    expect(def.normalize(structuredClone(d), def.defaults())).toEqual(d);
    expect(def.defaults()).not.toBe(d);
  });

  it.each(defs)("%s: 壊れた値を入れても落ちず、既定の内容と同じ項目になる", (_, def) => {
    const d = def.defaults();
    for (const junk of [{}, { heading: 1, items: "x", images: null, members: {}, button: 5 }]) {
      expect(Object.keys(def.normalize(junk, def.defaults())).sort()).toEqual(Object.keys(d).sort());
    }
  });

  it.each(defs)("%s: ボタンを持つ種類(hasButton)は内容に button がある。AI の「今の内容」は直せる文章を含む", (_, def) => {
    const d = def.defaults();
    if (def.hasButton) expect(d.button).toMatchObject({ label: expect.any(String), kind: expect.any(String), url: expect.any(String) });
    const current = def.ai.current(d);
    expect(current).not.toHaveProperty("variant"); // デザイン案は共通の処理で足す
    for (const part of def.ai.text) expect(Object.keys(current)).toContain(part.path === "button.label" ? "buttonLabel" : part.path);
    if (def.ai.list) expect(Array.isArray(d[def.ai.list.key])).toBe(true);
  });

  it("知らない種類のセクションは捨てる(登録した種類だけが残る)", () => {
    const doc = normalizeLpDoc({ sections: [{ type: "hero" }, { type: "not-registered" }, { type: "cta" }] });
    expect(doc.sections.map((s) => s.type)).toEqual(["hero", "cta"]);
  });
});
