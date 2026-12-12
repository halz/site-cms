// 「未入力」と「見本の文」の一覧(core/needs.ts)
import { describe, expect, it } from "vitest";
import { type LpDoc, type LpSection, starterDoc } from "../doc";
import { fieldName, needsFix } from "../needs";
import { sampleHash } from "../sample";
import { SECTION_DEFS } from "@/lp/sections/defs";

const faq = (items: { q: string; a: string }[], extra: Partial<LpSection> = {}): LpSection => ({ id: "f1", type: "faq", variant: "list", hidden: false, props: { heading: "よくある質問", items }, ...extra }) as LpSection;
const price = (rows: { name: string; price: string; desc?: string }[]): LpSection =>
  ({ id: "p1", type: "price", variant: "list", hidden: false, props: { heading: "料金", categories: [{ name: "基本", note: "", rows: rows.map((r) => ({ from: false, unit: "", duration: "", desc: "", tag: "", photo: null, photoAlt: "", ...r })) }] } }) as LpSection;
const doc = (sections: LpSection[], hashes: Record<string, string> = {}): LpDoc => ({ ...starterDoc(), sections, sample: { template: "t", hashes } });

describe("needsFix: 未入力", () => {
  it("recommended の場所が空なら数える(空白だけも空)。入っていれば数えない", () => {
    const r = needsFix(doc([faq([{ q: "営業時間は？", a: "" }, { q: "  ", a: "10 時からです。" }])]));
    expect(r.empty.map((i) => i.path)).toEqual(["items.0.a", "items.1.q"]);
    expect(r.empty.map((i) => i.name)).toEqual(["答え 1", "質問 2"]);
    expect(r.empty[0]).toMatchObject({ kind: "empty", sectionId: "f1", sectionLabel: "よくある質問" });
  });

  it("まるごと空の項目は数えない(足したばかりの空の行)", () => {
    expect(needsFix(doc([faq([{ q: "", a: "" }])])).empty).toEqual([]);
    expect(needsFix(doc([price([{ name: "", price: "" }])])).empty).toEqual([]);
  });

  it("入れ子の一覧(料金表の行)も、その行にほかの内容があれば数える", () => {
    const r = needsFix(doc([price([{ name: "カット", price: "" }, { name: "", price: "3,000円" }, { name: "", price: "", desc: "説明だけ" }, { name: "パーマ", price: "5,000円" }])]));
    expect(r.empty.map((i) => [i.path, i.name])).toEqual([
      ["categories.0.rows.0.price", "価格 1"],
      ["categories.0.rows.1.name", "品名 2"],
      ["categories.0.rows.2.name", "品名 3"],
      ["categories.0.rows.2.price", "価格 3"],
    ]);
  });

  it("隠したセクションは数えない", () => {
    expect(needsFix(doc([faq([{ q: "x", a: "" }], { hidden: true })])).empty).toEqual([]);
  });

  it("選択肢の値(kind)だけが入っている項目は、空の項目として数えない(人の紹介の SNS の種類)", () => {
    const people = { id: "pe", type: "people", variant: "cards", hidden: false, props: { heading: "スタッフ", items: [{ name: "", role: "", bio: "", facts: ["", "", ""], photo: null, photoAlt: "", links: [{ kind: "instagram", url: "" }, { kind: "x", url: "" }] }, { name: "", role: "店長", bio: "", facts: ["", "", ""], photo: null, photoAlt: "", links: [{ kind: "instagram", url: "" }, { kind: "x", url: "" }] }] } } as unknown as LpSection;
    expect(needsFix(doc([people])).empty.map((i) => i.path)).toEqual(["items.1.name"]);
  });

  it("メインビジュアルのキャッチコピー", () => {
    const hero = { id: "h", type: "hero", variant: "center", hidden: false, props: { eyebrow: "", title: "", lead: "x", button: { label: "予約", kind: "booking", url: "" }, image: null } } as unknown as LpSection;
    expect(needsFix(doc([hero])).empty.map((i) => [i.path, i.name])).toEqual([["title", "キャッチコピー"]]);
  });
});

describe("needsFix: 見本の文・並び", () => {
  const A = "はい。ご不明な点は、お気軽におたずねください。";
  it("sampleLeft と同じ結果を、セクション名・項目名つきで返す。ページの上から順", () => {
    const d = doc([faq([{ q: "営業は◯時から？", a: A }, { q: "", a: "あり" }])], { "f1.items.0.a": sampleHash(A) });
    const r = needsFix(d);
    expect(r.sample.map((i) => [i.path, i.name])).toEqual([["items.0.q", "質問 1"], ["items.0.a", "答え 1"]]);
    expect(r.empty.map((i) => i.path)).toEqual(["items.1.q"]);
    expect(r.all.map((i) => `${i.kind}:${i.path}`)).toEqual(["empty:items.1.q", "sample:items.0.q", "sample:items.0.a"]);
    expect(r.sampleHasFigure).toBe(true);
  });
  it("見本の文に数字も「◯」も無ければ sampleHasFigure は false。数字は全角でも", () => {
    expect(needsFix(doc([faq([{ q: "質問ですか？質問ですか？", a: A }])], { "f1.items.0.a": sampleHash(A) })).sampleHasFigure).toBe(false);
    const B = "営業は１０時からです。ご来店をお待ちしています。";
    expect(needsFix(doc([faq([{ q: "x", a: B }])], { "f1.items.0.a": sampleHash(B) })).sampleHasFigure).toBe(true);
  });
  it("0 件", () => {
    const r = needsFix(doc([faq([{ q: "質問", a: "答え" }])]));
    expect(r).toMatchObject({ empty: [], sample: [], all: [], sampleHasFigure: false });
  });
});

describe("fieldName / recommended の登録", () => {
  it("名前が決まっていない場所は、最後の語から。一覧の中は番号つき", () => {
    expect(fieldName("faq", "heading")).toBe("見出し");
    expect(fieldName("concept", "body")).toBe("本文");
    expect(fieldName("reasons", "items.2.title")).toBe("見出し 3");
    expect(fieldName("x", "unknown")).toBe("文章");
  });
  it("recommended は、どの種類でも * を含む場所の書き方で、既定の内容の中の文字の場所に当たる", () => {
    for (const [type, def] of Object.entries(SECTION_DEFS)) {
      for (const p of def.recommended ?? []) {
        expect(p, type).toMatch(/^[A-Za-z0-9_.*]+$/);
      }
    }
    expect(Object.entries(SECTION_DEFS).filter(([, d]) => d.recommended).map(([t, d]) => [t, d.recommended])).toMatchInlineSnapshot(`
      [
        [
          "hero",
          [
            "title",
          ],
        ],
        [
          "faq",
          [
            "items.*.q",
            "items.*.a",
          ],
        ],
        [
          "price",
          [
            "categories.*.rows.*.name",
            "categories.*.rows.*.price",
          ],
        ],
        [
          "people",
          [
            "items.*.name",
          ],
        ],
      ]
    `);
  });
});
