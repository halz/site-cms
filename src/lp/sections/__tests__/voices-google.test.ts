// 「お客様の声」で Google マップの口コミを引用する: 読み方・使えるセクション・必要なデータ・表示・AI に渡すもの
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { applyProposal, currentFields, lpAiPrompt, textParts } from "@/lp/core/ai";
import { availableSectionTypes, type LpData, type LpSectionOf, neededSources, newSection, normalizeLpDoc } from "@/lp/core/doc";
import { sectionMetrics } from "@/lp/core/rhythm";
import { EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { plainText } from "@/lp/ui/section-kit";
import { proposalSchema } from "../ai-schemas";
import { LpSectionView } from "../views";

const read = (props: object) =>
  (normalizeLpDoc({ sections: [{ id: "v", type: "voices", props }] }).sections.find((s) => s.type === "voices") as LpSectionOf<"voices">).props;
const items = [{ text: "手で入れた架空の声", name: "K 様", attribute: "" }];
const voices = (props: Partial<LpSectionOf<"voices">["props"]> = {}): LpSectionOf<"voices"> => {
  const s = newSection("voices", "v") as LpSectionOf<"voices">;
  return { ...s, props: { ...s.props, items, note: "架空の注記", ...props } };
};
const render = (section: LpSectionOf<"voices">, data: LpData, editing = false) => renderToStaticMarkup(createElement(LpSectionView, { section, data, text: plainText, editing }));
const PLACES: LpData = { ...FULL_DATA, googleReviews: { via: "places", load: true, average: null, total: null, url: "https://www.google.com/maps/place/?q=place_id:abc", items: [] } };

describe("読み方(normalize)", () => {
  it("source が無い・知らない値は手入力(内容に項目を足さない = これまでのページは変わらない)", () => {
    for (const source of [undefined, "manual", "x", 1, null]) {
      const p = read({ heading: "声", items, source });
      expect(p.source).toBeUndefined();
      expect("source" in p).toBe(false);
      expect("googleCount" in p).toBe(false);
    }
    expect(read({ source: "google" }).source).toBe("google");
  });

  it("googleCount は 3(初めの値。保存しない)か 6 だけ", () => {
    for (const googleCount of [undefined, 3, 5, 7, "6", null]) expect(read({ googleCount }).googleCount).toBeUndefined();
    expect(read({ googleCount: 6 }).googleCount).toBe(6);
  });

  it("引用を選んでも、手で入れた声・注記・見出しは残る", () => {
    expect(read({ source: "google", heading: "声", note: "n", items })).toMatchObject({ heading: "声", note: "n", items });
  });
});

describe("使えるセクションと、必要なデータ", () => {
  it("口コミのデータが無いアプリでも、「お客様の声」は使える", () => {
    expect(availableSectionTypes(["shop", "booking"])).toContain("voices");
  });

  it("引用を選んだ、表示中の「お客様の声」があるときだけ googleReviews が要る", () => {
    expect(neededSources({ sections: [voices()] })).not.toContain("googleReviews");
    expect(neededSources({ sections: [voices({ source: "google" })] })).toContain("googleReviews");
    expect(neededSources({ sections: [{ ...voices({ source: "google" }), hidden: true }] })).not.toContain("googleReviews");
    expect(neededSources({ sections: [voices({ source: "google" }), newSection("reviews", "r")] }).filter((x) => x === "googleReviews")).toHaveLength(1);
  });
});

describe("表示", () => {
  const google = voices({ source: "google" });

  it("手入力は、口コミのデータがあっても手で入れた声", () => {
    const html = render(voices(), FULL_DATA);
    expect(html).toContain("手で入れた架空の声");
    expect(html).toContain("架空の注記");
    expect(html).not.toContain("Google");
  });

  it("ビジネスプロフィールの道: 評価の高い順のカード・平均と件数・出どころ・リンク。手で入れた声と注記は出さない", () => {
    const html = render(google, FULL_DATA);
    expect(html).toContain("丁寧にカウンセリングしてもらえました。");
    expect(html).toContain("口コミは Google より（新しい口コミの中から評価の高い順）");
    expect(html).toContain("128 件");
    expect(html).toContain("Google で口コミを見る");
    expect(html).not.toContain("手で入れた架空の声");
    expect(html).not.toContain("架空の注記");
  });

  it("Places の道: 公開ページはブラウザが取る枠だけ。吹き出しを選んでいてもカード", () => {
    const html = render({ ...google, variant: "bubbles" }, PLACES);
    expect(html).not.toContain("手で入れた架空の声");
    expect(html).not.toContain("架空の注記");
    expect(html).toBe(render(google, PLACES));
  });

  it("Places の道は、データに本文が入っていても、サーバーの HTML に描かない", () => {
    const data = { ...PLACES, googleReviews: { ...PLACES.googleReviews!, items: FULL_DATA.googleReviews!.items } };
    for (const editing of [false, true]) expect(render(google, data, editing)).not.toContain("丁寧にカウンセリング");
  });

  it("使えないときは、公開ページではセクションごと出さない(手で入れた声を代わりに出さない)", () => {
    for (const googleReviews of [null, { ...FULL_DATA.googleReviews!, items: [] }]) {
      expect(render(google, { ...EMPTY_DATA, googleReviews })).toBe("");
      expect(render(google, { ...EMPTY_DATA, googleReviews }, true)).not.toContain("手で入れた架空の声");
    }
  });

  it("余白の数え方は「Google の口コミ」と同じ(手で入れた声は数えない)", () => {
    expect(sectionMetrics(google, FULL_DATA).items).toBe(FULL_DATA.googleReviews!.items.filter((x) => x.text.trim()).slice(0, 3).length);
    expect(sectionMetrics(google, PLACES).items).toBe(3);
    expect(sectionMetrics(voices({ source: "google", googleCount: 6 }), PLACES).items).toBe(5);
    expect(sectionMetrics(google, EMPTY_DATA).items).toBe(0);
  });
});

describe("AI に渡すもの", () => {
  const s = voices({ source: "google", googleCount: 6 });

  it("source・googleCount・声の本文を渡さない", () => {
    expect(currentFields(s)).toEqual({ variant: "cards", heading: s.props.heading });
    expect(textParts(s).map((p) => p.path)).toEqual(["heading"]);
    const prompt = lpAiPrompt({ section: s, part: null, instruction: "短く", data: FULL_DATA, pageTitle: "t" });
    for (const x of ["source", "googleCount", "手で入れた架空の声", "丁寧にカウンセリング"]) expect(prompt).not.toContain(x);
    const schema = JSON.stringify(z.toJSONSchema(proposalSchema("voices")));
    expect(schema).not.toContain("source");
    expect(schema).not.toContain("googleCount");
  });

  it("AI の答えに入っていても、出し方は変えない", () => {
    for (const before of [voices(), s]) {
      const next = applyProposal(before, { heading: "ご感想", source: before.props.source ? "manual" : "google", googleCount: 3 }, null) as LpSectionOf<"voices">;
      expect(next.props).toEqual({ ...before.props, heading: "ご感想" });
    }
  });
});
