// 「サンプルのまま」の数え方(core/sample.ts)と、doc.sample の読み込み
import { describe, expect, it } from "vitest";
import { type LpDoc, type LpSection, normalizeLpDoc, starterDoc } from "../doc";
import { setSectionProp } from "../edit";
import { normalizeSample, sampleHash, sampleLeft, stringLeaves } from "../sample";

const faq = (id: string, items: { q: string; a: string }[]): LpSection => ({ id, type: "faq", variant: "list", hidden: false, props: { heading: "よくある質問", items } }) as LpSection;
const doc = (sections: LpSection[], hashes: Record<string, string> = {}): LpDoc => ({ ...starterDoc(), sections, sample: { template: "t", hashes } });

const A = "はい。ご不明な点は、お気軽におたずねください。";
const B = "お電話、またはこのページのボタンから承ります。";
const sec = () => faq("f1", [{ q: "はじめてでも大丈夫ですか？", a: A }, { q: "予約はどうすればよいですか？", a: B }]);
const hashes = { "f1.items.0.a": sampleHash(A), "f1.items.1.a": sampleHash(B) };

describe("sampleHash", () => {
  it("同じ文章は同じ指紋・違う文章は違う指紋(36 進の短い文字)", () => {
    expect(sampleHash(A)).toBe(sampleHash(A));
    expect(sampleHash(A)).not.toBe(sampleHash(`${A}。`));
    expect(sampleHash("")).toMatch(/^[0-9a-z]{1,8}$/);
    expect(sampleHash(A)).toMatch(/^[0-9a-z]{1,8}$/);
  });
});

describe("sampleLeft", () => {
  it("指紋と同じ文章を数える", () => {
    const r = sampleLeft(doc([sec()], hashes));
    expect(r.total).toBe(2);
    expect(r.items.map((i) => [i.sectionId, i.path])).toEqual([["f1", "items.0.a"], ["f1", "items.1.a"]]);
    expect(r.items[0].excerpt).toBe("はい。ご不明な点は、お気軽におたずねくだ…");
  });

  it("1 文字でも変えたら数えない・空にしても数えない", () => {
    const s = sec();
    const changed = setSectionProp(doc([s], hashes), "f1", "items.0.a", `${A}！`);
    expect(sampleLeft(changed).total).toBe(1);
    const emptied = setSectionProp(changed, "f1", "items.1.a", "");
    expect(sampleLeft(emptied).total).toBe(0);
  });

  it("全角の「◯」が残っている文章は、指紋が無くても数える。半角の○や、数字だけの文章は数えない", () => {
    const s = faq("f1", [{ q: "営業は◯時からです", a: "◯◯円です" }, { q: "営業は○時から", a: "10 時から" }]);
    expect(sampleLeft(doc([s])).total).toBe(2);
    expect(sampleLeft({ sections: [s], sample: undefined }).total).toBe(2); // 見本から作っていないページでも
  });

  it("◯ を消せば外れる", () => {
    const d = doc([faq("f1", [{ q: "営業は◯時からです", a: "x" }])]);
    expect(sampleLeft(d).total).toBe(1);
    expect(sampleLeft(setSectionProp(d, "f1", "items.0.q", "営業は 10 時からです")).total).toBe(0);
  });

  it("項目の入れ替え・削除のあとも、残った見本の文章を数える。足した項目も、自分で書いた文章は数えない", () => {
    const base = doc([sec()], hashes);
    const swapped = { ...base, sections: [faq("f1", [{ q: "b", a: B }, { q: "a", a: A }])] };
    expect(sampleLeft(swapped).total).toBe(2);
    const removed = { ...base, sections: [faq("f1", [{ q: "b", a: B }])] };
    expect(sampleLeft(removed).total).toBe(1);
    const added = { ...base, sections: [faq("f1", [{ q: "q", a: A }, { q: "q", a: B }, { q: "新しい質問", a: "自分で書いた答えです。ここは見本ではありません。" }])] };
    expect(sampleLeft(added).total).toBe(2);
  });

  it("足した項目でも、見本の文章をそのまま写したものは数える(同じ欄の指紋と照合する)", () => {
    const base = doc([sec()], hashes);
    const copied = { ...base, sections: [faq("f1", [{ q: "a", a: A }, { q: "b", a: B }, { q: "足した質問", a: A }])] };
    expect(sampleLeft(copied).total).toBe(3);
  });

  it("別のセクションの同じ文章は数えない(見本の欄ごとに照合する)", () => {
    const base = doc([sec(), faq("f2", [{ q: "a", a: A }])], hashes);
    const r = sampleLeft(base);
    expect(r.items.every((i) => i.sectionId === "f1")).toBe(true);
    expect(r.total).toBe(2);
  });

  it("複製したセクション(新しい ID)は、指紋が無いので、見本の文章でも数えない。「◯」が残っていれば数える", () => {
    const dup = faq("f9", [{ q: "a", a: A }]);
    expect(sampleLeft(doc([sec(), dup], hashes)).items.filter((i) => i.sectionId === "f9")).toEqual([]);
    const withMark = faq("f9", [{ q: "営業は◯時から", a: A }]);
    expect(sampleLeft(doc([sec(), withMark], hashes)).items.filter((i) => i.sectionId === "f9").map((i) => i.path)).toEqual(["items.0.q"]);
  });

  it("ちょうど「◯」1 文字だけの文字は数えない(前後の空白は無視)。「◯」を含むほかの文字は、見本から作ったページかどうかに関わらず数える", () => {
    const mark = faq("f1", [{ q: "◯", a: " ◯ " }, { q: "　◯\n", a: "◯◯" }, { q: "◯ あり", a: "あり ◯" }]);
    const r = sampleLeft({ sections: [mark], sample: undefined });
    expect(r.items.map((i) => i.path)).toEqual(["items.1.a", "items.2.q", "items.2.a"]);
    expect(sampleLeft(doc([mark])).total).toBe(3);
  });

  it("非表示のセクションは数えない(公開されないため)", () => {
    const s = { ...sec(), hidden: true };
    expect(sampleLeft(doc([s], hashes)).total).toBe(0);
  });

  it("doc.sample が無い・壊れているページは、◯ が無ければ 0", () => {
    expect(sampleLeft({ sections: [sec()], sample: undefined }).total).toBe(0);
  });
});

describe("normalizeLpDoc の sample", () => {
  const ids = new Set(["f1"]);
  it("正しい値はそのまま・無くなったセクションの指紋は捨てる", () => {
    expect(normalizeSample({ template: "salon-airy", hashes: { ...hashes, "gone.heading": "abc" } }, ids)).toEqual({ template: "salon-airy", hashes });
  });
  it.each([undefined, null, 1, "x", [], {}, { template: "" }, { template: "t" }, { template: "t", hashes: [] }, { hashes: {} }])("壊れた値 %j は undefined", (v) => {
    expect(normalizeSample(v, ids)).toBeUndefined();
  });
  it("指紋の値が不正な項目・キーが不正な項目は捨てる", () => {
    expect(normalizeSample({ template: "t", hashes: { "f1.a": 1, "f1.b": "Z!", "nodot": "abc", "f1.c": "abc" } }, ids)).toEqual({ template: "t", hashes: { "f1.c": "abc" } });
  });
  it("sample の無い保存済みのページは、そのまま読める(キーも増えない)", () => {
    let n = 0;
    const d = starterDoc(() => `a${++n}`);
    const { sample: _omit, ...plain } = d;
    void _omit;
    expect(normalizeLpDoc(JSON.parse(JSON.stringify(plain)))).toEqual(plain);
    expect("sample" in normalizeLpDoc(plain)).toBe(false);
    expect(normalizeLpDoc({ ...plain, sample: 12 }).sample).toBeUndefined();
  });
  it("sample がある文書は、読み直しても変わらない", () => {
    let n = 0;
    const d = { ...starterDoc(() => `f${++n}`), sample: { template: "t", hashes: { "f1.heading": "abc" } } };
    const again = normalizeLpDoc(JSON.parse(JSON.stringify(d)));
    expect(again.sample).toEqual(d.sample);
  });
});

describe("stringLeaves", () => {
  it("入れ子の文字を、場所つきで拾う(一覧は番号)", () => {
    expect(stringLeaves({ a: "x", b: [{ c: "y", n: 1 }, "z"], d: null })).toEqual([{ path: "a", value: "x" }, { path: "b.0.c", value: "y" }, { path: "b.1", value: "z" }]);
  });
});
