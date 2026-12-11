// F9 の確認: 従来方式(スタイルなし)の施工事例の HTML は、P8 の前の修正の前(24b02cc)と 1 文字も変わらない。
// 「最初の N 件だけにもどす」の中の <!-- --> まで含めて、__fixtures__/works-legacy-24b02cc.json(24b02cc で書き出した文字列)と同じであること。
// 書き出し直す時(24b02cc の木で)だけ LEGACY_WRITE=1 を付ける
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type LpSection, newSection } from "@/lp/core/doc";
import { EMPTY_DATA } from "@/lp/core/__tests__/fixtures";
import { plainText } from "@/lp/ui/section-kit";
import { LpSectionView } from "../views";

const FIX = join(__dirname, "__fixtures__/works-legacy-24b02cc.json");
const IMG = "/site-assets/00000000000000000000000000000001";
const work = (i: number, over: Record<string, unknown> = {}) => ({ title: `事例${i}`, tagA: i % 2 ? "住宅" : "店舗", tagB: i % 3 ? "新築" : "改装", spec: ["", "", "", ""], image: i % 2 ? IMG : null, imageBefore: null, no: "", ...over });
const make = (variant: string, n: number): LpSection => {
  const s = newSection("works", "t1");
  return { ...s, variant, props: { ...s.props, items: Array.from({ length: n }, (_, i) => work(i + 1)) } } as LpSection;
};
const render = (s: LpSection, editing = false) => renderToString(createElement(LpSectionView, { section: s, data: EMPTY_DATA, text: plainText, editing }));

const CASES: Record<string, () => string> = {
  "grid-9": () => render(make("grid", 9)),
  "compare-5": () => render(make("compare", 5)),
  "table-9": () => render(make("table", 9)),
  "grid-3-all-shown": () => render(make("grid", 3)),
  "compare-2-all-shown": () => render(make("compare", 2)),
  "table-3-all-shown": () => render(make("table", 3)),
  "grid-9-editing": () => render(make("grid", 9), true),
};

describe("施工事例の従来方式の HTML が 24b02cc と同じ", () => {
  if (process.env.LEGACY_WRITE) {
    it("書き出し", () => {
      writeFileSync(FIX, JSON.stringify(Object.fromEntries(Object.entries(CASES).map(([k, f]) => [k, f()])), null, 1));
    });
    return;
  }
  const pinned = JSON.parse(readFileSync(FIX, "utf8")) as Record<string, string>;
  it.each(Object.keys(CASES))("%s", (name) => {
    expect(CASES[name]()).toBe(pinned[name]);
  });
  it("「最初の N 件だけにもどす」は、3 つの子(<!-- --> で区切る)のまま。「表示を減らす」は出ない", () => {
    const h = CASES["grid-9"]();
    expect(h).toMatch(/<span class="lp-wf-more-off">最初の <!-- -->\d+<!-- --> 件だけにもどす<\/span>/);
    expect(h).not.toContain("表示を減らす");
  });
});
