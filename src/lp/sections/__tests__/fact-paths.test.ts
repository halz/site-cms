// 事実の欄(factPaths。P11b のかんたん開設の AI が「材料にあるものだけ」入れる欄)を、空にしたときの確かめ:
//   - 保存と同じ正規化を通しても、空のまま残る(見本の文に戻らない)
//   - 公開ページに、空の枠・空の見出し・空の一覧が出ない(ラベルだけが残る、といったことが無い)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LP_SECTIONS, newSection, normalizeLpDoc, type LpSection, type LpSectionType } from "@/lp/core/doc";
import { FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { factLeaves } from "@/lp/core/setup-ai";
import { plainText } from "@/lp/ui/section-kit";
import { LpSectionView } from "../views";
import { SECTION_DEFS } from "../defs";

const withFacts = Object.entries(SECTION_DEFS).filter(([, d]) => d.factPaths?.length) as [LpSectionType, (typeof SECTION_DEFS)[LpSectionType]][];

function setAt(cur: unknown, keys: string[], v: string): unknown {
  if (!keys.length) return v;
  const [k, ...rest] = keys;
  if (Array.isArray(cur)) return cur.map((x, i) => (i === Number(k) ? setAt(x, rest, v) : x));
  return { ...(cur as Record<string, unknown>), [k]: setAt((cur as Record<string, unknown>)[k], rest, v) };
}
const getAt = (props: unknown, path: string) => path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), props);

function emptied(type: LpSectionType, variant: string): LpSection {
  const base = { ...newSection(type, "a1"), variant } as LpSection;
  let props: unknown = base.props;
  for (const p of factLeaves(base)) props = setAt(props, p.split("."), "");
  return normalizeLpDoc({ v: 1, sections: [{ ...base, props }] }).sections[0];
}

describe("事実の欄(factPaths)", () => {
  it("事実の欄を持つのは、料金・基本情報・数字・流れ・スタッフ・お知らせ・キャンペーン・対応エリア・事例・沿革の 10 種類", () => {
    expect(withFacts.map(([t]) => t).sort()).toEqual(["area", "campaign", "flow", "info", "news", "people", "price", "stats", "timeline", "works"].sort());
  });

  for (const [type] of withFacts) {
    for (const v of LP_SECTIONS[type].variants) {
      it(`${type}/${v.id}: 空にした事実の欄は、正規化のあとも空のまま。公開ページに空の枠・空の一覧が出ない`, () => {
        const s = emptied(type, v.id);
        const leaves = factLeaves(newSection(type, "a1") as LpSection);
        expect(leaves.length).toBeGreaterThan(0);
        for (const p of leaves) expect(getAt(s.props, p) ?? "").toBe("");
        const html = renderToStaticMarkup(createElement(LpSectionView, { section: s, data: FULL_DATA, text: plainText, editing: false }));
        expect(html).not.toMatch(/undefined|NaN|\[object/);
        expect(html).not.toMatch(/<(p|h[1-6]|li|dd|dt|dl|ul|ol|th|td|tr)(\s[^>]*)?>\s*<\/\1>/);
      });
    }
  }
});

describe("お金の欄(moneyPaths): 数字の意味の照らし合わせで「お金」とみなす欄", () => {
  it("moneyPaths を持つのは料金の価格だけ。どれも factPaths の中の場所", () => {
    const withMoney = Object.entries(SECTION_DEFS).filter(([, d]) => (d as { moneyPaths?: readonly string[] }).moneyPaths?.length);
    expect(withMoney.map(([t]) => t)).toEqual(["price"]);
    for (const [, d] of withMoney) for (const p of (d as { moneyPaths: readonly string[] }).moneyPaths) expect(d.factPaths).toContain(p);
  });
});
