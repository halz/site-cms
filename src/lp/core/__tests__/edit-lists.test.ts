// 画面の上での直接編集の純関数(core/edit.ts): 一覧の項目の足す・外す・動かす、写真の差し替え、セクションの移動
import { describe, expect, it } from "vitest";
import { type LpDoc, type LpSection, LP_LIST_MAX, LP_SECTION_TYPES, newSection, normalizeProps, sectionDef, starterDoc } from "../doc";
import { addListItem, addListItems, getSectionProp, listInstances, moveListItem, moveSectionTo, removeListItem, setSectionPhoto } from "../edit";
import { sampleHash, sampleLeft } from "../sample";

const docOf = (...sections: LpSection[]): LpDoc => ({ ...starterDoc(), sections });
const sec = (type: Parameters<typeof newSection>[0], id: string) => newSection(type, id) as LpSection;
const get = (d: LpDoc, id: string, path: string) => getSectionProp(d.sections.find((s) => s.id === id)!, path);
const titles = (d: LpDoc, id: string, path = "items") => (get(d, id, path) as { title: string }[]).map((x) => x.title);

/** 一覧を n 件にそろえ、タイトルを A, B, C… にした doc */
const reasons = (n: number): LpDoc => {
  const base = docOf(sec("reasons", "r"));
  const items = Array.from({ length: n }, (_, i) => ({ title: String.fromCharCode(65 + i), body: "" }));
  return { ...base, sections: [{ ...base.sections[0], props: { ...base.sections[0].props, items } } as LpSection] };
};

describe("一覧の定義(def.ts の lists)", () => {
  it("どの定義の一覧も、既定の内容の中に配列としてあり、上限は LP_LIST_MAX の値", () => {
    const maxes = new Set<number>(Object.values(LP_LIST_MAX));
    for (const type of LP_SECTION_TYPES) {
      const def = sectionDef(type);
      for (const l of def.lists ?? []) {
        // 入れ子("categories.*.rows")は、最初の項目でたどる
        const v = l.path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k === "*" ? 0 : k], def.defaults());
        expect(Array.isArray(v), `${type}.${l.path}`).toBe(true);
        expect(maxes.has(l.max), `${type}.${l.path}`).toBe(true);
        if (l.create) expect(l.create()).toBeTypeOf("object");
        else expect(l.photo, `${type}.${l.path}`).toBeTruthy();
      }
    }
  });

  it("新しい項目は、保存するときの正規化を通っても消えない(空の項目を足せる)", () => {
    for (const type of LP_SECTION_TYPES) {
      for (const l of sectionDef(type).lists ?? []) {
        if (!l.create || l.path.includes("*")) continue;
        const props = normalizeProps(type, { ...(sectionDef(type).defaults() as object), [l.path]: [l.create()] });
        expect((props as unknown as Record<string, unknown[]>)[l.path], `${type}.${l.path}`).toHaveLength(1);
      }
    }
  });
});

describe("addListItem", () => {
  it("指定の位置に空の項目を足す。ほかの項目と元の doc は変わらない", () => {
    const d = reasons(3);
    const e = addListItem(d, "r", "items", 1);
    expect(titles(e, "r")).toEqual(["A", "", "B", "C"]);
    expect(titles(d, "r")).toEqual(["A", "B", "C"]);
    expect(titles(addListItem(d, "r", "items", 3), "r")).toEqual(["A", "B", "C", ""]);
    expect(titles(addListItem(d, "r", "items", 0), "r")).toEqual(["", "A", "B", "C"]);
  });

  it("項目を渡せば、それを入れる", () => {
    const e = addListItem(reasons(1), "r", "items", 1, { title: "新", body: "本文" });
    expect(get(e, "r", "items.1.body")).toBe("本文");
  });

  it("上限に達していたら何もしない", () => {
    const d = reasons(LP_LIST_MAX.reasons);
    expect(addListItem(d, "r", "items", 0)).toBe(d);
    const e = addListItem(reasons(LP_LIST_MAX.reasons - 1), "r", "items", 0);
    expect((get(e, "r", "items") as unknown[]).length).toBe(LP_LIST_MAX.reasons);
  });

  it("範囲の外・小数・無い一覧・無いセクション・定義に無い場所は何もしない", () => {
    const d = reasons(2);
    expect(addListItem(d, "r", "items", -1)).toBe(d);
    expect(addListItem(d, "r", "items", 3)).toBe(d);
    expect(addListItem(d, "r", "items", 0.5)).toBe(d);
    expect(addListItem(d, "r", "nope", 0)).toBe(d);
    expect(addListItem(d, "zz", "items", 0)).toBe(d);
    expect(addListItem(d, "r", "heading", 0)).toBe(d);
  });

  it("入れ子の一覧(料金表のカテゴリの中の行)にも足せる。上限は一覧ごと", () => {
    const d = docOf(sec("price", "p"));
    const rows = (x: LpDoc, c: number) => get(x, "p", `categories.${c}.rows`) as unknown[];
    const before = rows(d, 0).length;
    const e = addListItem(d, "p", "categories.0.rows", 1);
    expect(rows(e, 0)).toHaveLength(before + 1);
    expect(get(e, "p", "categories.0.rows.1.name")).toBe("");
    // 行の上限
    let f = d;
    for (let i = 0; i < LP_LIST_MAX.priceRows + 3; i++) f = addListItem(f, "p", "categories.0.rows", 0);
    expect(rows(f, 0)).toHaveLength(LP_LIST_MAX.priceRows);
    // カテゴリを足すと、行が 1 つ入った新しいカテゴリになる
    const g = addListItem(d, "p", "categories", 1);
    expect(rows(g, 1)).toHaveLength(1);
    // 無いカテゴリの行には足さない
    expect(addListItem(d, "p", "categories.9.rows", 0)).toBe(d);
  });

  it("項目だけを足せない一覧(ギャラリー)は、写真を渡したときだけ足せる。空の写真は足さない", () => {
    const d = docOf(sec("gallery", "g"));
    expect(addListItem(d, "g", "images", 0)).toBe(d);
    expect(addListItem(d, "g", "images", 0, { src: "", caption: "" })).toBe(d);
    const e = addListItems(d, "g", "images", 0, [
      { src: "/site-assets/a", caption: "" },
      { src: "/site-assets/b", caption: "" },
    ]);
    expect((get(e, "g", "images") as { src: string }[]).map((x) => x.src)).toEqual(["/site-assets/a", "/site-assets/b"]);
  });

  it("まとめて足すときは、上限に入る分だけ", () => {
    const d = reasons(LP_LIST_MAX.reasons - 2);
    const e = addListItems(d, "r", "items", 0, [{ title: "x", body: "" }, { title: "y", body: "" }, { title: "z", body: "" }]);
    expect(titles(e, "r").slice(0, 2)).toEqual(["x", "y"]);
    expect(titles(e, "r")).toHaveLength(LP_LIST_MAX.reasons);
  });
});

describe("removeListItem", () => {
  it("外す。範囲の外は何もしない。最後の 1 件も外せる", () => {
    const d = reasons(3);
    expect(titles(removeListItem(d, "r", "items", 1), "r")).toEqual(["A", "C"]);
    expect(removeListItem(d, "r", "items", 3)).toBe(d);
    expect(removeListItem(d, "r", "items", -1)).toBe(d);
    expect(titles(removeListItem(reasons(1), "r", "items", 0), "r")).toEqual([]);
  });

  it("入れ子の行を外す", () => {
    const d = docOf(sec("price", "p"));
    const n = (get(d, "p", "categories.0.rows") as unknown[]).length;
    const e = removeListItem(d, "p", "categories.0.rows", 0);
    expect(get(e, "p", "categories.0.rows")).toHaveLength(n - 1);
    expect(get(e, "p", "categories.1.rows")).toEqual(get(d, "p", "categories.1.rows"));
  });
});

describe("moveListItem", () => {
  it("動かしたあとの位置へ。件数は変わらない", () => {
    const d = reasons(4);
    expect(titles(moveListItem(d, "r", "items", 0, 2), "r")).toEqual(["B", "C", "A", "D"]);
    expect(titles(moveListItem(d, "r", "items", 3, 0), "r")).toEqual(["D", "A", "B", "C"]);
    expect(titles(moveListItem(d, "r", "items", 1, 2), "r")).toEqual(["A", "C", "B", "D"]);
  });

  it("範囲の外・同じ位置は何もしない", () => {
    const d = reasons(3);
    expect(moveListItem(d, "r", "items", 1, 1)).toBe(d);
    expect(moveListItem(d, "r", "items", 0, 3)).toBe(d);
    expect(moveListItem(d, "r", "items", -1, 1)).toBe(d);
    expect(moveListItem(d, "r", "items", 0, 1.5)).toBe(d);
  });

  it("入れ子の行を並べ替える", () => {
    const d = docOf(sec("price", "p"));
    const names = (x: LpDoc) => (get(x, "p", "categories.0.rows") as { name: string }[]).map((r) => r.name);
    const e = moveListItem(d, "p", "categories.0.rows", 0, 2);
    expect(names(e)).toEqual([names(d)[1], names(d)[2], names(d)[0]]);
  });

  it("「サンプルのまま」の数は、並べ替えても変わらない", () => {
    const A = "はい。ご不明な点は、お気軽におたずねください。";
    const B = "お電話、またはこのページのボタンから承ります。";
    const base = docOf({ id: "f1", type: "faq", variant: "list", hidden: false, props: { heading: "よくある質問", items: [{ q: "はじめてでも大丈夫ですか？", a: A }, { q: "予約はどうすればよいですか？", a: B }, { q: "営業は◯時から", a: "x" }] } } as LpSection);
    const d: LpDoc = { ...base, sample: { template: "t", hashes: { "f1.items.0.a": sampleHash(A), "f1.items.1.a": sampleHash(B) } } };
    const total = sampleLeft(d).total;
    expect(total).toBe(3);
    for (const [from, to] of [[0, 2], [2, 0], [1, 0]]) expect(sampleLeft(moveListItem(d, "f1", "items", from, to)).total).toBe(total);
    expect(sampleLeft(removeListItem(d, "f1", "items", 0)).total).toBe(total - 1);
  });
});

describe("setSectionPhoto", () => {
  it("写真を差し替える・外す(入れ子の場所も)", () => {
    const d = docOf(sec("hero", "h"), sec("flow", "f"));
    const e = setSectionPhoto(d, "h", "image", "/site-assets/abc");
    expect(get(e, "h", "image")).toBe("/site-assets/abc");
    expect(get(setSectionPhoto(e, "h", "image", null), "h", "image")).toBeNull();
    const f = setSectionPhoto(d, "f", "steps.0.image", "https://example.com/a.jpg");
    expect(get(f, "f", "steps.0.image")).toBe("https://example.com/a.jpg");
  });

  it("ギャラリーの写真は差し替えられる。外すと項目ごと消えるので、ここでは外さない", () => {
    const d = addListItem(docOf(sec("gallery", "g")), "g", "images", 0, { src: "/site-assets/a", caption: "c" });
    const e = setSectionPhoto(d, "g", "images.0.src", "/site-assets/b");
    expect(get(e, "g", "images.0.src")).toBe("/site-assets/b");
    expect(get(e, "g", "images.0.caption")).toBe("c");
    expect(setSectionPhoto(d, "g", "images.0.src", null)).toBe(d);
  });

  it("写真でない場所・写真として使えない値・無い場所は何もしない", () => {
    const d = docOf(sec("hero", "h"));
    expect(setSectionPhoto(d, "h", "title", "/site-assets/abc")).toBe(d);
    expect(setSectionPhoto(d, "h", "image", "javascript:alert(1)")).toBe(d);
    expect(setSectionPhoto(d, "h", "image", "")).toBe(d);
    expect(setSectionPhoto(d, "h", "nope", "/site-assets/abc")).toBe(d);
    expect(setSectionPhoto(d, "zz", "image", "/site-assets/abc")).toBe(d);
  });
});

describe("moveSectionTo", () => {
  const d = docOf(sec("hero", "a"), sec("concept", "b"), sec("faq", "c"), sec("cta", "d"));
  const ids = (x: LpDoc) => x.sections.map((s) => s.id).join("");
  it("動かしたあとの位置へ", () => {
    expect(ids(moveSectionTo(d, "a", 2))).toBe("bcad");
    expect(ids(moveSectionTo(d, "d", 0))).toBe("dabc");
    expect(ids(moveSectionTo(d, "b", 3))).toBe("acdb");
  });
  it("同じ位置・範囲の外・無い id は何もしない", () => {
    expect(moveSectionTo(d, "a", 0)).toBe(d);
    expect(moveSectionTo(d, "a", 4)).toBe(d);
    expect(moveSectionTo(d, "a", -1)).toBe(d);
    expect(moveSectionTo(d, "zz", 1)).toBe(d);
  });
});

describe("listInstances", () => {
  it("入れ子の一覧を、番号つきの場所にほどく(外側が先)", () => {
    const d = docOf(sec("price", "p"));
    const list = listInstances(d.sections[0]);
    const cats = (get(d, "p", "categories") as { rows: unknown[] }[]).length;
    expect(list.map((l) => l.path)).toEqual(["categories", ...Array.from({ length: cats }, (_, i) => `categories.${i}.rows`)]);
    expect(list[0].count).toBe(cats);
    expect(list[1].count).toBe((get(d, "p", "categories.0.rows") as unknown[]).length);
  });
  it("一覧を持たない種類は空", () => {
    expect(listInstances(sec("hero", "h"))).toEqual([]);
  });
  it("空の一覧も出る(件数 0)", () => {
    expect(listInstances(sec("gallery", "g"))).toEqual([expect.objectContaining({ path: "images", count: 0 })]);
  });
});
