// 「未入力」と「見本の文」の一覧(core/needs.ts)
import { describe, expect, it } from "vitest";
import { type LpDoc, type LpSection, starterDoc } from "../doc";
import { fieldName, fieldNames, needsFix } from "../needs";
import { sampleHash } from "../sample";
import { SECTION_DEFS } from "@/lp/sections/defs";
import { buildTemplateDoc, LP_TEMPLATES } from "@/lp/templates";

const faq = (items: { q: string; a: string }[], extra: Partial<LpSection> = {}): LpSection => ({ id: "f1", type: "faq", variant: "list", hidden: false, props: { heading: "よくある質問", items }, ...extra }) as LpSection;
const price = (rows: { name: string; price: string; desc?: string }[]): LpSection =>
  ({ id: "p1", type: "price", variant: "list", hidden: false, props: { heading: "料金", categories: [{ name: "基本", note: "", rows: rows.map((r) => ({ from: false, unit: "", duration: "", desc: "", tag: "", photo: null, photoAlt: "", ...r })) }] } }) as LpSection;
const doc = (sections: LpSection[], hashes: Record<string, string> = {}): LpDoc => ({ ...starterDoc(), sections, sample: { template: "t", hashes } });

describe("needsFix: 未入力", () => {
  it("recommended の場所が空なら数える(空白だけも空)。入っていれば数えない", () => {
    const r = needsFix(doc([faq([{ q: "営業時間は？", a: "" }, { q: "  ", a: "10 時からです。" }])]));
    expect(r.empty.map((i) => i.path)).toEqual(["items.0.a", "items.1.q"]);
    expect(r.empty.map((i) => i.name)).toEqual(["営業時間は？ › 答え", "質問 2"]);
    expect(r.empty[0]).toMatchObject({ kind: "empty", sectionId: "f1", sectionLabel: "よくある質問" });
  });

  it("まるごと空の項目は数えない(足したばかりの空の行)", () => {
    expect(needsFix(doc([faq([{ q: "", a: "" }])])).empty).toEqual([]);
    expect(needsFix(doc([price([{ name: "", price: "" }])])).empty).toEqual([]);
  });

  it("入れ子の一覧(料金表の行)も、その行にほかの内容があれば数える", () => {
    const r = needsFix(doc([price([{ name: "カット", price: "" }, { name: "", price: "3,000円" }, { name: "", price: "", desc: "説明だけ" }, { name: "パーマ", price: "5,000円" }])]));
    expect(r.empty.map((i) => [i.path, i.name])).toEqual([
      ["categories.0.rows.0.price", "カット › 価格"],
      ["categories.0.rows.1.name", "メニュー 2"],
      ["categories.0.rows.2.name", "メニュー 3"],
      ["categories.0.rows.2.price", "メニュー 3 › 価格"],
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
    expect(r.sample.map((i) => [i.path, i.name])).toEqual([["items.0.q", "質問 1"], ["items.0.a", "営業は◯時から？ › 答え"]]);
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

// 一覧の中の欄の名前(D1): どのメニュー・どの人の値かが名前で分かり、1 つのセクションの中で同じ名前が 2 つ出ない
describe("fieldNames: 一覧の中の項目の名前", () => {
  const sec = (type: string, props: unknown): LpSection => ({ id: "s", type, variant: "list", hidden: false, props }) as unknown as LpSection;
  const row = (name: string, p: string, extra: Record<string, unknown> = {}) => ({ from: false, name, price: p, unit: "", duration: "", desc: "", tag: "", photo: null, photoAlt: "", ...extra });
  const cat = (name: string, rows: unknown[]) => ({ name, note: "", rows });
  const namesOf = (section: LpSection) => [...fieldNames(section)].map(([path, name]) => `${path}=${name}`);

  it("料金表: 行は、カテゴリをまたいで通し番号。同じ名前のメニューは番号で見分ける", () => {
    const s = sec("price", { heading: "料金", categories: [cat("カット", [row("カット", "4,000円"), row("カット", "")]), cat("パーマ", [row("", "5,000円")])] });
    const n = fieldNames(s);
    expect(n.get("categories.0.name")).toBe("カテゴリ 1");
    expect(n.get("categories.0.rows.0.price")).toBe("カット 1 › 価格");
    expect(n.get("categories.0.rows.1.price")).toBe("カット 2 › 価格");
    expect(n.get("categories.0.rows.0.name")).toBe("メニュー 1");
    expect(n.get("categories.1.rows.0.name")).toBe("メニュー 3");
    expect(n.get("categories.1.rows.0.price")).toBe("メニュー 3 › 価格");
    expect(n.get("categories.0.rows.0.duration")).toBe("カット 1 › 所要時間");
  });
  it("スタッフ: 名前が空なら「スタッフ N」。写真の説明・ひとこと・SNS も、誰の欄か分かる", () => {
    const s = sec("people", { heading: "スタッフ", items: [{ name: "山田", role: "店長", bio: "紹介", facts: ["経験 5 年", ""], photoAlt: "山田の写真", links: [{ kind: "instagram", url: "u" }] }, { name: "", role: "", bio: "紹介 2", facts: [], photoAlt: "", links: [] }] });
    const n = fieldNames(s);
    expect(n.get("items.0.name")).toBe("スタッフ 1");
    expect(n.get("items.0.role")).toBe("山田 › 肩書");
    expect(n.get("items.0.bio")).toBe("山田 › 紹介文");
    expect(n.get("items.0.photoAlt")).toBe("山田 › 写真の説明");
    expect(n.get("items.0.facts.1")).toBe("山田 › ひとこと 2");
    expect(n.get("items.1.bio")).toBe("スタッフ 2 › 紹介文");
  });
  it("長い名前は 16 文字で切る。空白は 1 つにまとめる", () => {
    const s = sec("faq", { heading: "質問", items: [{ q: "とても  長い質問で、十六文字を超えてしまう場合はどうなりますか？", a: "x" }] });
    expect(fieldNames(s).get("items.0.a")).toBe("とても 長い質問で、十六文字を超… › 答え");
  });
  it("12 の雛形のどのセクションでも、名前は 1 つのセクションの中で重ならず、一覧の中の欄の名前が「文章」にならない", () => {
    let leaves = 0;
    for (const t of LP_TEMPLATES) {
      for (const section of buildTemplateDoc(t).sections) {
        const n = fieldNames(section);
        const values = [...n.values()];
        expect(new Set(values).size, `${t.id} ${section.type}: ${namesOf(section).join(" / ")}`).toBe(values.length);
        for (const [path, name] of n) {
          leaves++;
          if (/\.\d+\./.test(path)) expect(name, `${t.id} ${section.type} ${path}`).not.toContain("文章");
        }
      }
    }
    expect(leaves).toBeGreaterThan(200);
  });
  it("ギャラリーの写真(画像のある 1 件)は「写真 N › 写真の説明」。「文章」にならない", () => {
    const s = sec("gallery", { heading: "ギャラリー", images: [{ src: "a", alt: "席" }, { src: "b", alt: "" }] });
    const n = fieldNames(s);
    expect(n.get("images.0.alt")).toBe("写真 1 › 写真の説明");
    expect(n.get("images.1.alt")).toBe("写真 2 › 写真の説明");
    expect([...n.values()].some((x) => x.includes("文章"))).toBe(false);
    expect(new Set(n.values()).size).toBe(n.size);
  });
  it("同じ内容を何度呼んでも同じ名前(キャッシュ)。値を変えた新しい props では作り直す", () => {
    const s = sec("faq", { heading: "質問", items: [{ q: "A", a: "x" }] });
    expect(fieldNames(s)).toBe(fieldNames(s));
    const t = { ...s, props: { heading: "質問", items: [{ q: "B", a: "x" }] } } as LpSection;
    expect(fieldNames(t).get("items.0.a")).toBe("B › 答え");
  });
});
