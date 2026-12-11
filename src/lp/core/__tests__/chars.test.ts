// 写真の説明(80)・タイトル(70)・説明(200)の上限は、入力・正規化・保存・読み直しのどこでも「文字単位」(コードポイント)。
// 「𠮷」や絵文字を 2 と数えず、文字の途中で切らない。汎用の str(ほかの欄・公開の出力)は変えない
import { describe, expect, it } from "vitest";
import { normalizeLpDoc } from "@/lp/core/doc";
import { clipChars, str, strc } from "@/lp/core/kit";
import { ALT_MAX } from "@/lp/core/seo-alt";

const KITA = "𠮷"; // UTF-16 で 2 つ分
const EMOJI = "😀";
const chars = (s: string) => Array.from(s).length;
/** 先頭が孤立したサロゲート(壊れた文字)を含まない */
const wellFormed = (s: string) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

const CASES = (max: number): { name: string; input: string; want: string }[] => [
  { name: "上限ちょうど(𠮷)", input: KITA.repeat(max), want: KITA.repeat(max) },
  { name: "1 字多い(𠮷)", input: KITA.repeat(max + 1), want: KITA.repeat(max) },
  { name: "上限ちょうど(絵文字)", input: EMOJI.repeat(max), want: EMOJI.repeat(max) },
  { name: "1 字多い(絵文字)", input: EMOJI.repeat(max + 1), want: EMOJI.repeat(max) },
  { name: "末尾が 𠮷(a が max-1 字 + 𠮷)", input: "a".repeat(max - 1) + KITA, want: "a".repeat(max - 1) + KITA },
  { name: "末尾が 𠮷 で 1 字多い", input: "a".repeat(max) + KITA, want: "a".repeat(max) },
  { name: "末尾が絵文字で 1 字多い", input: "a".repeat(max) + EMOJI, want: "a".repeat(max) },
  { name: "途中に 𠮷 があり、上限の位置が 𠮷 の真ん中になる並び", input: "a" + KITA.repeat(max), want: "a" + KITA.repeat(max - 1) },
];

describe("clipChars / strc(文字単位の切り方)", () => {
  for (const max of [ALT_MAX, 70, 200]) {
    for (const c of CASES(max)) {
      it(`${max} 字: ${c.name}`, () => {
        const out = strc(c.input, max);
        expect(out).toBe(c.want);
        expect(chars(out)).toBeLessThanOrEqual(max);
        expect(wellFormed(out)).toBe(true);
        expect(clipChars(c.input, max)).toBe(c.want);
      });
    }
  }
  it("文字列でなければ既定値", () => {
    expect(strc(5, 10, "x")).toBe("x");
    expect(strc(undefined, 10)).toBe("");
  });
  it("汎用の str は変えていない(UTF-16 単位のまま)", () => {
    expect(str(KITA.repeat(3), 4)).toBe(KITA.repeat(2));
    expect(str("a" + KITA, 2)).toBe("a\uD842"); // 従来どおり(関係のない欄は触らない)
  });
});

const sec = (type: string, props: Record<string, unknown>, variant?: string) => ({ id: "s1", type, variant, hidden: false, props });

describe("保存(正規化)と読み直し: 写真の説明・タイトル・説明", () => {
  for (const max of [ALT_MAX]) {
    for (const c of CASES(max)) {
      it(`写真の説明 ${max} 字: ${c.name}(ギャラリー・コンセプト・キャンペーン・流れ)`, () => {
        const doc = normalizeLpDoc({
          v: 1,
          sections: [
            sec("gallery", { images: [{ src: "/site-assets/00000000000000000000000000000001", caption: "", alt: c.input }] }),
            sec("concept", { image: "/site-assets/00000000000000000000000000000001", imageAlt: c.input }),
            sec("campaign", { image: "/site-assets/00000000000000000000000000000001", imageAlt: c.input }),
          ].map((s, i) => ({ ...s, id: `s${i}` })),
        });
        const [g, k, p] = doc.sections.map((s) => s.props as Record<string, unknown>);
        expect((g.images as { alt: string }[])[0].alt).toBe(c.want);
        expect(k.imageAlt).toBe(c.want);
        expect(p.imageAlt).toBe(c.want);
        // 読み直し(保存した値をもう一度正規化しても同じ)
        expect(normalizeLpDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
      });
    }
  }
  for (const [key, max] of [["title", 70], ["description", 200]] as const) {
    for (const c of CASES(max)) {
      it(`${key} ${max} 字: ${c.name}`, () => {
        const doc = normalizeLpDoc({ v: 1, meta: { [key]: c.input }, sections: [] });
        expect(doc.meta[key]).toBe(c.want);
        expect(wellFormed(doc.meta[key])).toBe(true);
        expect(normalizeLpDoc(JSON.parse(JSON.stringify(doc))).meta[key]).toBe(c.want);
      });
    }
  }
});
