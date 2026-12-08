// 画面の上での直接編集の印(data-lp-photo・data-lp-item・data-lp-empty)。
// 公開ページの HTML には 1 つも出ない(= 1 バイトも変わらない。公開の HTML の固定は render.test.ts)。編集中だけ、定義の一覧・写真の場所に合わせて出る
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type LpData, type LpSection, newSection, sectionDef, sectionListDef } from "@/lp/core/doc";
import { getSectionProp } from "@/lp/core/edit";
import { ALL_CASES, EMPTY_DATA, FULL_DATA, richSection } from "@/lp/core/__tests__/fixtures";
import { LpSectionView } from "@/lp/sections/views";
import { plainText } from "../section-kit";

const html = (s: LpSection, data: LpData, editing: boolean) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data, text: plainText, editing }));
const attr = (h: string, name: string) => [...h.matchAll(new RegExp(`${name}="([^"]*)"`, "g"))].map((m) => m[1]);
const generic = (path: string) => path.replace(/\.\d+(?=\.|$)/g, ".*");
const MARKS = /data-lp-(photo|item|empty)|data-lp-photo-empty/;

describe("直接編集の印", () => {
  it.each(ALL_CASES)("$type / $variant: 公開ページには印が出ない", ({ type, variant }) => {
    const rich = richSection(type, variant, "x1");
    const plain = { ...newSection(type, "x1"), variant } as LpSection;
    expect(html(rich, FULL_DATA, false)).not.toMatch(MARKS);
    expect(html(plain, EMPTY_DATA, false)).not.toMatch(MARKS);
    expect(html(rich, FULL_DATA, false)).not.toContain("lp-item-help");
  });

  it.each(ALL_CASES)("$type / $variant: 編集中の印は、定義の一覧と写真の場所だけを指す", ({ type, variant }) => {
    const rich = richSection(type, variant, "x1");
    const plain = { ...newSection(type, "x1"), variant } as LpSection;
    for (const [s, data] of [[rich, FULL_DATA], [plain, { ...EMPTY_DATA, map: { ...EMPTY_DATA.map, live: false } }]] as const) {
      const h = html(s, data, true);
      for (const v of attr(h, "data-lp-item")) {
        const m = /^(.*)\.(\d+)$/.exec(v);
        expect(m, v).not.toBeNull();
        const list = m![1];
        expect(sectionListDef(type, generic(list)), `${type}: ${v}`).toBeDefined();
        // 番号は、実際にある項目
        expect(Array.isArray(getSectionProp(s, list)) && Number(m![2]) < (getSectionProp(s, list) as unknown[]).length, `${type}: ${v}`).toBe(true);
      }
      for (const v of attr(h, "data-lp-empty")) expect(sectionListDef(type, v), `${type}: empty ${v}`).toBeDefined();
      for (const v of attr(h, "data-lp-photo")) {
        const cur = getSectionProp(s, v);
        expect(cur === null || typeof cur === "string", `${type}: photo ${v}`).toBe(true);
      }
    }
  });

  it("一覧を持つセクションは、編集中に項目の印が出る(見本の内容で、全部の一覧に)", () => {
    const missing: string[] = [];
    for (const { type, variant } of ALL_CASES) {
      const rich = richSection(type, variant, "x1");
      const h = html(rich, FULL_DATA, true);
      const marks = new Set(attr(h, "data-lp-item").map((v) => generic(v.replace(/\.\d+$/, ""))));
      for (const l of sectionDef(type).lists ?? []) {
        const items = getSectionProp(rich, l.path.split(".*")[0]);
        if (l.path.includes("*") || !Array.isArray(items) || items.length === 0) continue;
        if (!marks.has(l.path)) missing.push(`${type}/${variant}: ${l.path}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
