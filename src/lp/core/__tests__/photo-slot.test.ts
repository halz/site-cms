// 写真の保存待ちのあいだに、項目の追加・削除・並べ替え、親(カテゴリ)の動き、セクションの移動・削除・複製、元に戻すが入っても、
// 別の項目へ写真が入らないこと。入れ先は、待っているあいだに起きた「操作」を当てはめて追いかける(core/track.ts。中身の照合はしない)。
// 追いかけられなければ「入れない」(null)。Sim は、editor.tsx の update と同じ手順(opsFor で記録 → resolveSlot で当てはめる)
import { describe, expect, it } from "vitest";
import { type LpDoc, type LpSection, LP_LIST_MAX, newSection, starterDoc } from "../doc";
import {
  addListItem,
  addListItems,
  commit,
  duplicateSection,
  getSectionProp,
  type History,
  initHistory,
  insertSection,
  moveListItem,
  moveSection,
  moveSectionTo,
  photoAddNotice,
  placePhotos,
  redo,
  removeListItem,
  removeSection,
  setSectionProp,
  setVariant,
  undo,
} from "../edit";
import { type DocOp, opsFor, type PhotoSlot, placeHints, resolveSlot } from "../track";

const sec = (type: Parameters<typeof newSection>[0], id: string) => newSection(type, id) as LpSection;
const docOf = (...sections: LpSection[]): LpDoc => ({ ...starterDoc(), sections });
const get = (d: LpDoc, id: string, path: string) => getSectionProp(d.sections.find((s) => s.id === id)!, path);
const url = (n: string) => `/site-assets/${n}`;
/** ギャラリー: A, B, C の 3 枚(写真は /site-assets/a・b・c) */
const gallery = (names = ["a", "b", "c"]): LpDoc => names.reduce((d, n, i) => addListItem(d, "g", "images", i, { src: url(n), caption: n.toUpperCase() }), docOf(sec("hero", "h"), sec("gallery", "g")));
const srcs = (d: LpDoc) => (get(d, "g", "images") as { src: string }[]).map((x) => x.src.replace("/site-assets/", ""));

type Hints = readonly DocOp[] | undefined;
class Sim {
  h: History;
  log: DocOp[] = [];
  constructor(doc: LpDoc) {
    this.h = initHistory(doc);
  }
  get doc() {
    return this.h.present;
  }
  /** editor.tsx の apply と同じ: 変更を記録する。hints = 呼び出し側の申告(省略 = 申告なし) */
  apply(fn: (d: LpDoc) => LpDoc, hints: Hints = [], key: string | null = null) {
    const next = commit(this.h, fn(this.h.present), key, this.log.length + 1);
    this.record(next, hints);
  }
  /** 元に戻す・やり直す(申告できない変更) */
  undo() {
    this.record(undo(this.h), undefined);
  }
  redo() {
    this.record(redo(this.h), undefined);
  }
  private record(next: History, hints: Hints) {
    if (next === this.h) return;
    this.log.push(...opsFor(this.h.present, next.present, hints));
    this.h = next;
  }
  // direct-edit.tsx と同じ申告
  add(sectionId: string, list: string, index: number, item?: unknown) {
    this.apply((d) => addListItem(d, sectionId, list, index, item), [{ k: "list-add", sectionId, list, index, n: 1 }]);
  }
  remove(sectionId: string, list: string, index: number) {
    this.apply((d) => removeListItem(d, sectionId, list, index), [{ k: "list-remove", sectionId, list, index }]);
  }
  move(sectionId: string, list: string, from: number, to: number) {
    this.apply((d) => moveListItem(d, sectionId, list, from, to), [{ k: "list-move", sectionId, list, from, to }]);
  }
  /** 文字の入力(canvas・サイドバー): 並びを変えない */
  type(sectionId: string, path: string, v: string) {
    this.apply((d) => setSectionProp(d, sectionId, path, v), [{ k: "leaf", sectionId }], `${sectionId}:${path}`);
  }
  /** 写真を選んだ時点の控え */
  slot(sectionId: string, path: string): PhotoSlot {
    return { target: { sectionId, path }, seq: this.log.length };
  }
  at(slot: PhotoSlot) {
    const t = resolveSlot(slot, this.log.slice(slot.seq));
    return t ? t.path : null;
  }
}
/** 保存が終わったときの入れ方(direct-edit.tsx の runUpload と同じ: 入れ先を当てはめ → placePhotos → placeHints を申告)。入れられなければ null */
function place(sim: Sim, slot: PhotoSlot, urls: string[]) {
  const t = resolveSlot(slot, sim.log.slice(slot.seq));
  if (!t) return null;
  const box: { v: ReturnType<typeof placePhotos> } = { v: null };
  const before = sim.h;
  const next = commit(before, (() => {
    box.v = placePhotos(before.present, t.sectionId, t.path, urls);
    return box.v ? box.v.doc : before.present;
  })(), null, 0);
  if (next !== before) {
    sim.log.push(...opsFor(before.present, next.present, placeHints(t.sectionId, box.v)));
    sim.h = next;
  }
  return box.v;
}

describe("写真の入れ先を、起きた操作で追いかける", () => {
  it("何も起きなければ、選んだ場所にそのまま入る", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.1.src");
    expect(sim.at(slot)).toBe("images.1.src");
    expect(srcs(place(sim, slot, [url("x")])!.doc)).toEqual(["a", "x", "c"]);
  });

  it("並べ替え: A(先頭)を選んだあとに A を 2 番目へ動かすと、動いた先の A に入る(B の写真は消えない)", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.0.src");
    sim.move("g", "images", 0, 1); // B, A, C
    expect(sim.at(slot)).toBe("images.1.src");
    place(sim, slot, [url("x")]);
    expect(srcs(sim.doc)).toEqual(["b", "x", "c"]);
  });

  it("並べ替え: 別の項目を動かして、選んだ項目の番号がずれても追いかける(前へ・後ろへ・間をまたぐ)", () => {
    for (const [from, to, expected] of [[2, 0, 1], [1, 0, 1], [0, 2, 0], [2, 1, 2], [1, 2, 1]] as const) {
      // 選んだ項目 = 番号 1(B)。動かしたあと B がどこにあるかを、元の内容で確かめる
      const sim = new Sim(gallery());
      const slot = sim.slot("g", "images.1.src");
      sim.move("g", "images", from, to);
      const where = srcs(sim.doc).indexOf("b");
      expect(sim.at(slot), `${from}→${to}`).toBe(`images.${where}.src`);
      void expected;
    }
  });

  it("削除: 前の項目を消すと番号がずれても、同じ写真に入る。別の項目を消しても同じ", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.2.src"); // C
    sim.remove("g", "images", 1);
    expect(sim.at(slot)).toBe("images.1.src");
    place(sim, slot, [url("x")]);
    expect(srcs(sim.doc)).toEqual(["a", "x"]);
  });

  it("選んだ項目そのものを消したら、入れない(null)。doc は変わらない", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.1.src");
    sim.remove("g", "images", 1);
    expect(sim.at(slot)).toBeNull();
    const before = sim.doc;
    expect(place(sim, slot, [url("x")])).toBeNull();
    expect(sim.doc).toBe(before);
    expect(srcs(sim.doc)).toEqual(["a", "c"]);
  });

  it("項目を足しても、同じ写真に入る(足した位置が前でも後ろでも。選んだ項目の位置への追加は、その項目を後ろへずらす)", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.1.src");
    sim.add("g", "images", 0, { src: url("n"), caption: "" }); // N, A, B, C
    expect(sim.at(slot)).toBe("images.2.src");
    sim.add("g", "images", 2, { src: url("m"), caption: "" }); // N, A, M, B, C: 選んだ B の位置(2)への追加 = B は後ろへ
    expect(sim.at(slot)).toBe("images.3.src");
    place(sim, slot, [url("x")]);
    expect(srcs(sim.doc)).toEqual(["n", "a", "m", "x", "c"]);
  });

  it("再現(Code reviewer): 選んだ項目を消して、同じ位置に別の項目を足す → 入れない(足した項目に入らない)", () => {
    const sim = new Sim(docOf(sec("flow", "f")));
    const slot = sim.slot("f", "steps.0.image");
    sim.remove("f", "steps", 0);
    sim.add("f", "steps", 0); // 同じ位置に、新しい空のステップ
    expect(sim.at(slot)).toBeNull();
    const before = sim.doc;
    expect(place(sim, slot, [url("x")])).toBeNull();
    expect(sim.doc).toBe(before);
    expect(get(sim.doc, "f", "steps.0.image")).toBeNull(); // 足した空の項目は、空のまま
  });

  it("元に戻す・やり直すが入ったら、入れない(戻した結果と追いかけ済みの状態を対応づけられないため)", () => {
    const sim = new Sim(docOf(sec("flow", "f")));
    const slot = sim.slot("f", "steps.0.image");
    sim.remove("f", "steps", 0);
    sim.add("f", "steps", 0);
    sim.undo(); // 足したのを戻す
    expect(sim.at(slot)).toBeNull();
    sim.undo(); // 削除を戻す(選んだ時点の内容に戻っても、入れない)
    expect(sim.at(slot)).toBeNull();
    sim.redo();
    expect(sim.at(slot)).toBeNull();
    // 元に戻す・やり直したあとに選んだ写真は、新しく追いかける
    const fresh = sim.slot("f", "steps.0.image");
    sim.move("f", "steps", 0, 1);
    expect(sim.at(fresh)).toBe("steps.1.image");
  });

  it("再現(QA): 削除 → 足す → 動かす(先頭へ) → 入れない", () => {
    const sim = new Sim(docOf(sec("people", "p")));
    const slot = sim.slot("p", "items.0.photo");
    sim.remove("p", "items", 0);
    sim.add("p", "items", 1); // 下に足す
    sim.move("p", "items", 1, 0); // 先頭へ
    expect(sim.at(slot)).toBeNull();
  });

  it("文字を打っても、そのまま入る(キャプション・ほかの項目の入力・見出し)。打ちながら動かしても、操作で追う", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.1.src");
    sim.type("g", "images.1.caption", "入力中");
    sim.type("g", "images.0.caption", "別の項目");
    sim.type("g", "heading", "見出し");
    expect(sim.at(slot)).toBe("images.1.src");
    sim.move("g", "images", 1, 0); // 入力した B が先頭へ
    sim.type("g", "images.0.caption", "もっと入力");
    expect(sim.at(slot)).toBe("images.0.src");
    place(sim, slot, [url("x")]);
    expect(srcs(sim.doc)).toEqual(["x", "a", "c"]);
    expect(get(sim.doc, "g", "images.0.caption")).toBe("もっと入力");
  });

  it("まったく同じ中身の項目が並んでいても、中身ではなく操作で追う: 動かした項目に入る", () => {
    const sim = new Sim(gallery(["a", "a", "b"])); // A, A, B: 写真も説明も同じ 2 つ
    const slot0 = sim.slot("g", "images.0.src");
    const slot1 = sim.slot("g", "images.1.src");
    sim.move("g", "images", 0, 2); // A(0 番)を後ろへ → A, B, A'
    expect(sim.at(slot0)).toBe("images.2.src");
    expect(sim.at(slot1)).toBe("images.0.src");
    sim.type("g", "images.2.caption", "打った"); // 動かした項目に打つ
    expect(sim.at(slot0)).toBe("images.2.src");
  });

  it("セクションの移動・複製・追加・非表示は、入れ先に関係しない。削除は入れない", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.1.src");
    sim.apply((d) => moveSectionTo(d, "g", 0));
    sim.apply((d) => moveSection(d, "g", 1));
    sim.apply((d) => duplicateSection(d, "g", "g2"));
    sim.apply((d) => insertSection(d, 0, "faq", "q"));
    sim.apply((d) => setVariant(d, "g", "grid"));
    expect(sim.at(slot)).toBe("images.1.src");
    place(sim, slot, [url("x")]);
    expect(srcs(sim.doc)).toEqual(["a", "x", "c"]); // 複製(g2)は変わらない
    expect(((get(sim.doc, "g2", "images") as { src: string }[])[1]).src).toBe(url("b"));
    const slot2 = sim.slot("g", "images.0.src");
    sim.apply((d) => removeSection(d, "g"));
    expect(sim.at(slot2)).toBeNull();
    expect(place(sim, slot2, [url("y")])).toBeNull();
  });

  it("確実に書き換えられない変更(AI の反映・履歴の復元・並びをまとめて置き換える・申告と形が違う書き換え)は、そのセクションの入れ先を無くす。ほかのセクションは変わらない", () => {
    const d0 = docOf(sec("gallery", "g"), sec("flow", "f"));
    const sim = new Sim(d0);
    const g = sim.slot("g", "images.0.src");
    const f = sim.slot("f", "steps.0.image");
    // AI の反映: セクションを丸ごと置き換える(申告なし)
    const next = { ...sec("gallery", "g"), props: { ...(d0.sections[0].props as object) } } as LpSection;
    sim.apply((d) => ({ ...d, sections: d.sections.map((s) => (s.id === "g" ? next : s)) }));
    expect(sim.at(g)).toBeNull();
    expect(sim.at(f)).toBe("steps.0.image");
    // サイドバーの、一覧をまとめて置き換える書き換え(申告なし)
    const steps = (get(sim.doc, "f", "steps") as unknown[]).slice().reverse();
    sim.apply((d) => setSectionProp(d, "f", "steps", steps));
    expect(sim.at(f)).toBeNull();
    // 申告(leaf)と形が違う書き換え(一覧の長さが変わった)は、確かめて、入れない側へ
    const sim2 = new Sim(docOf(sec("flow", "f")));
    const slot = sim2.slot("f", "steps.0.image");
    sim2.apply((d) => removeListItem(d, "f", "steps", 1), [{ k: "leaf", sectionId: "f" }]);
    expect(sim2.at(slot)).toBeNull();
    // 履歴の復元(文書ごと置き換える。申告なし)は、すべて入れない
    const sim3 = new Sim(docOf(sec("gallery", "g"), sec("flow", "f")));
    const a = sim3.slot("g", "images.0.src");
    const b = sim3.slot("f", "steps.0.image");
    const restored = docOf(sec("gallery", "g"), sec("flow", "f"));
    sim3.apply(() => restored);
    expect(sim3.at(a)).toBeNull();
    expect(sim3.at(b)).toBeNull();
  });

  it("入れ子の一覧(料金表): 親のカテゴリを動かすと、動いた先の行へ(再現 ①)。親を消したら入れない。ほかのカテゴリの行を消す・足すと番号がずれる", () => {
    const row = (name: string, photo: string | null) => ({ name, price: "¥1,000", from: false, unit: "", duration: "", desc: "", tag: "", photo, photoAlt: "" });
    const cat = (name: string, rows: ReturnType<typeof row>[]) => ({ name, note: "", rows });
    const base = setSectionProp(docOf(sec("price", "p")), "p", "categories", [cat("A", [row("a1", url("pa")), row("a2", url("pa2"))]), cat("B", [row("b1", url("pb"))])]);
    const mk = () => new Sim(base);
    // 再現 ①
    let sim = mk();
    let slot = sim.slot("p", "categories.0.rows.0.photo");
    sim.move("p", "categories", 0, 1); // B, A
    expect(sim.at(slot)).toBe("categories.1.rows.0.photo");
    place(sim, slot, [url("x")]);
    expect(get(sim.doc, "p", "categories.1.rows.0.photo")).toBe(url("x"));
    expect(get(sim.doc, "p", "categories.0.rows.0.photo")).toBe(url("pb")); // B の行は変わらない
    // 親を消す・前のカテゴリを消す
    sim = mk();
    slot = sim.slot("p", "categories.1.rows.0.photo"); // B の行
    sim.remove("p", "categories", 0); // A を消す → B が先頭
    expect(sim.at(slot)).toBe("categories.0.rows.0.photo");
    sim.remove("p", "categories", 0); // B を消す
    expect(sim.at(slot)).toBeNull();
    // 同じカテゴリの前の行を消す・足す
    sim = mk();
    slot = sim.slot("p", "categories.0.rows.1.photo");
    sim.remove("p", "categories.0.rows", 0);
    expect(sim.at(slot)).toBe("categories.0.rows.0.photo");
    sim.add("p", "categories.0.rows", 0);
    expect(sim.at(slot)).toBe("categories.0.rows.1.photo");
    // 別のカテゴリの行の操作は、関係しない
    sim.move("p", "categories", 0, 1); // B, A
    sim.add("p", "categories.0.rows", 0); // B に行を足す
    expect(sim.at(slot)).toBe("categories.1.rows.1.photo");
    // 親を動かしながら、行の文字を打っても追いかける
    sim.type("p", "categories.1.rows.1.name", "入力");
    expect(sim.at(slot)).toBe("categories.1.rows.1.photo");
  });

  it("同じ中身の行が別のカテゴリにあっても(中身では区別できない)、操作で追うので、動かした方に入る", () => {
    const row = { name: "同じ", price: "¥1", from: false, unit: "", duration: "", desc: "", tag: "", photo: url("same"), photoAlt: "" };
    const base = setSectionProp(docOf(sec("price", "p")), "p", "categories", [
      { name: "A", note: "", rows: [row] },
      { name: "B", note: "", rows: [row] },
    ]);
    const sim = new Sim(base);
    const slot = sim.slot("p", "categories.0.rows.0.photo");
    sim.move("p", "categories", 0, 1);
    expect(sim.at(slot)).toBe("categories.1.rows.0.photo");
  });

  it("保存待ちが 2 枚同時: それぞれが自分の項目を追いかける。片方が先に入ったあとの追加(ギャラリー)で、もう片方がずれる", () => {
    const sim = new Sim(gallery());
    const a = sim.slot("g", "images.0.src");
    const c = sim.slot("g", "images.2.src");
    sim.move("g", "images", 0, 1); // B, A, C
    expect(sim.at(a)).toBe("images.1.src");
    expect(sim.at(c)).toBe("images.2.src");
    // A の保存が先に終わる(3 枚落とした: 1 枚目は A の差し替え、残り 2 枚は A の後ろへ)
    const placed = place(sim, a, [url("x"), url("y"), url("z")])!;
    expect(placed.added).toBe(2);
    expect(srcs(sim.doc)).toEqual(["b", "x", "y", "z", "c"]);
    expect(sim.at(c)).toBe("images.4.src"); // C は、足された 2 枚の後ろへずれた
    place(sim, c, [url("w")]);
    expect(srcs(sim.doc)).toEqual(["b", "x", "y", "z", "w"]);
  });

  it("ギャラリーの複数ドロップの途中で並びが変わる: 差し替え + 追加は、動いた先の項目に入る。項目を消したなら、1 枚も入れない", () => {
    const sim = new Sim(gallery());
    const slot = sim.slot("g", "images.0.src");
    sim.move("g", "images", 0, 2); // B, C, A
    sim.type("g", "images.2.caption", "打った");
    const placed = place(sim, slot, [url("x"), url("y")])!;
    expect(placed).toMatchObject({ path: "images.2.src", added: 1 });
    expect(srcs(sim.doc)).toEqual(["b", "c", "x", "y"]);
    const sim2 = new Sim(gallery());
    const slot2 = sim2.slot("g", "images.0.src");
    sim2.remove("g", "images", 0);
    expect(place(sim2, slot2, [url("x"), url("y")])).toBeNull();
    expect(srcs(sim2.doc)).toEqual(["b", "c"]);
  });

  it("写真の無い項目(空の写真)も、操作で追う。項目を消したら入れない", () => {
    const sim = new Sim(docOf(sec("flow", "f")));
    const slot = sim.slot("f", "steps.1.image");
    sim.move("f", "steps", 1, 0);
    expect(sim.at(slot)).toBe("steps.0.image");
    sim.type("f", "steps.0.title", "入力中");
    place(sim, slot, [url("x")]);
    expect(get(sim.doc, "f", "steps.0.image")).toBe(url("x"));
    expect(get(sim.doc, "f", "steps.0.title")).toBe("入力中");
  });

  it("一覧の中の写真でない場所(メインビジュアル)は、番号の追いかけが要らない。セクションがあればそのまま", () => {
    const sim = new Sim(docOf(sec("hero", "h")));
    const slot = sim.slot("h", "image");
    sim.type("h", "title", "入力");
    sim.apply((d) => moveSectionTo(d, "h", 0));
    place(sim, slot, [url("x")]);
    expect(get(sim.doc, "h", "image")).toBe(url("x"));
  });
});

describe("ギャラリーの「写真を追加」(一覧そのものが入れ先): 保存待ちのあいだの変更で、追えなければ入れない", () => {
  const slotOf = (sim: Sim) => sim.slot("g", "images"); // direct-edit.tsx の addGallery と同じ控え(セクション + 一覧)
  it("一覧の中の項目の追加・削除・並べ替え・文字の入力・セクションの移動・複製は関係しない(末尾へ足す)", () => {
    const sim = new Sim(gallery());
    const slot = slotOf(sim);
    sim.move("g", "images", 0, 2);
    sim.remove("g", "images", 1);
    sim.add("g", "images", 0, { src: url("n"), caption: "" });
    sim.type("g", "heading", "見出し");
    sim.apply((d) => moveSectionTo(d, "g", 0));
    sim.apply((d) => duplicateSection(d, "g", "g2"));
    expect(sim.at(slot)).toBe("images");
  });
  it("元に戻す・やり直す(再現: 待ち中に見出しを編集して元に戻す)・セクションの削除・AI の反映・履歴の復元は、入れない", () => {
    const sim = new Sim(gallery());
    const slot = slotOf(sim);
    sim.type("g", "heading", "見出し");
    sim.undo();
    expect(sim.at(slot)).toBeNull();
    const sim2 = new Sim(gallery());
    const slot2 = slotOf(sim2);
    sim2.apply((d) => removeSection(d, "g"));
    expect(sim2.at(slot2)).toBeNull();
    const sim3 = new Sim(gallery());
    const slot3 = slotOf(sim3);
    const g = sim3.doc.sections.find((s) => s.id === "g")!;
    sim3.apply((d) => ({ ...d, sections: d.sections.map((s) => (s.id === "g" ? ({ ...g, props: { ...(g.props as object) } } as LpSection) : s)) }));
    expect(sim3.at(slot3)).toBeNull();
    const sim4 = new Sim(gallery());
    const slot4 = slotOf(sim4);
    sim4.apply((d) => ({ ...d, sections: [...d.sections] }));
    sim4.redo();
    expect(sim4.at(slot4)).toBe("images"); // 何も起きない redo は記録されない
  });
  it("別のセクションの変更は関係しない", () => {
    const sim = new Sim(docOf(sec("gallery", "g"), sec("flow", "f")));
    const slot = slotOf(sim);
    sim.remove("f", "steps", 0);
    sim.apply((d) => removeSection(d, "f"));
    expect(sim.at(slot)).toBe("images");
  });
});

describe("placePhotos: 複数枚を 1 回で入れる(1 操作 = 履歴 1 段)", () => {
  it("ギャラリーの写真の上に 3 枚を落とす: 1 枚目は差し替え、残りはその後ろ。元に戻す 1 回で、落とす前に戻る", () => {
    const d = gallery();
    let h = initHistory(d);
    const placed = placePhotos(h.present, "g", "images.1.src", [url("x"), url("y"), url("z")])!;
    expect(placed).toMatchObject({ added: 2, skipped: 0, path: "images.1.src" });
    h = commit(h, placed.doc, null, 1);
    expect(srcs(h.present)).toEqual(["a", "x", "y", "z", "c"]);
    expect(h.past).toHaveLength(1); // 履歴は 1 段
    expect(srcs(undo(h).present)).toEqual(["a", "b", "c"]); // 1 回で、元の写真(B)も戻る
  });

  it("上限(24 枚)を超えるぶんは足さず、数を返す", () => {
    const names = Array.from({ length: LP_LIST_MAX.gallery - 1 }, (_, i) => `p${i}`);
    const d = gallery(names);
    const placed = placePhotos(d, "g", "images.0.src", [url("x"), url("y"), url("z")])!;
    expect(placed.added).toBe(1);
    expect(placed.skipped).toBe(1);
    expect(srcs(placed.doc)).toHaveLength(LP_LIST_MAX.gallery);
    expect(srcs(placed.doc)[0]).toBe("x");
  });

  it("ギャラリーでない写真(メインビジュアル)に複数が渡されても、1 枚目だけ入れる(残りは足せない)", () => {
    const d = docOf(sec("hero", "h"));
    const placed = placePhotos(d, "h", "image", [url("x"), url("y")])!;
    expect(get(placed.doc, "h", "image")).toBe(url("x"));
    expect(placed).toMatchObject({ added: 0, skipped: 1 });
  });

  it("写真として使えない URL は、何も入れない(null)", () => {
    const d = gallery();
    expect(placePhotos(d, "g", "images.0.src", ["javascript:alert(1)"])).toBeNull();
    expect(placePhotos(d, "g", "images.0.src", [])).toBeNull();
  });
});

// ---- 写真を入れたあとの通知: 枚数は実際に入った数。上限のため入らなかった分は、その数と理由を同じ通知で。1 枚も入らなければ「追加しました」と言わない ----
describe("写真を入れたあとの通知(photoAddNotice)", () => {
  const MAX = LP_LIST_MAX.gallery;
  const n = (done: number, leftOut: number, failed: string | null = null, verb: "追加" | "入れ" = "追加") => photoAddNotice({ done, leftOut, failed, max: MAX, verb });
  it("全部入る: 入った枚数。元に戻すを付ける", () => {
    expect(n(2, 0)).toEqual({ text: "2 枚の写真を追加しました", undo: true });
    expect(n(3, 0, null, "入れ")).toEqual({ text: "3 枚の写真を入れました", undo: true });
  });
  it("一部だけ入る: 入った数 + 入らなかった数と理由(同じ通知)。元に戻すを付ける", () => {
    expect(n(1, 1)).toEqual({ text: `1 枚の写真を追加しました。上限（${MAX} 枚）のため、1 枚は入れていません`, undo: true });
  });
  it("1 枚も入らない: 「追加しました」と言わない。元に戻すも付けない", () => {
    const r = n(0, 2);
    expect(r.text).toBe(`上限（${MAX} 枚）のため、写真を追加できませんでした（2 枚）`);
    expect(r.text).not.toContain("しました");
    expect(r.undo).toBe(false);
  });
  it("保存できなかった写真があるとき: 入った数も合わせて知らせる。何も入らなければ、保存の失敗だけ", () => {
    expect(n(1, 0, "通信")).toEqual({ text: "1 枚の写真を追加しました。保存できなかった写真があります（通信）", undo: true });
    expect(n(0, 0, "通信")).toEqual({ text: "写真を保存できませんでした（通信）", undo: false });
  });
  it("上限の数が分からない(複数ドロップ)ときは「ギャラリーの上限」", () => {
    expect(photoAddNotice({ done: 2, leftOut: 1, failed: null, verb: "入れ" }).text).toBe("2 枚の写真を入れました。ギャラリーの上限のため、1 枚は入れていません");
  });

  /** direct-edit.tsx の addGallery と同じ数え方: 完了時の一覧の長さの増え分 = 実際に入った数 */
  const complete = (d: LpDoc, urls: string[], asked: number, taken: number) => {
    const len = srcs(d).length;
    const out = addListItems(d, "g", "images", len, urls.map((src) => ({ src, caption: "" })));
    const added = srcs(out).length - len;
    return { out, added, notice: photoAddNotice({ done: added, leftOut: asked - taken + (urls.length - added), failed: null, max: MAX, verb: "追加" }) };
  };
  it("再現(QA): 22 枚のギャラリーで 2 枚の追加を待つ間に、別の写真が先に入って空きが 1 枚に減る → 1 枚だけ入り、通知も 1 枚(元に戻す 1 回で、その 1 枚だけが戻る)", () => {
    const base = gallery(Array.from({ length: MAX - 2 }, (_, i) => `p${i}`)); // 22 枚。追加を始めたとき、空きは 2
    expect(MAX - srcs(base).length).toBe(2);
    // 待っている間に、別の写真(複数ドロップなど)が先に 1 枚入って、空きが 1 に減る
    let h = commit(initHistory(base), addListItem(base, "g", "images", MAX - 2, { src: url("early"), caption: "" }), null, 1);
    const before = h.present;
    const r = complete(before, [url("n1"), url("n2")], 2, 2);
    expect(r.added).toBe(1);
    expect(r.notice.text).toBe(`1 枚の写真を追加しました。上限（${MAX} 枚）のため、1 枚は入れていません`);
    expect(r.notice.text).not.toContain("2 枚の写真を追加しました");
    h = commit(h, r.out, null, 2);
    expect(srcs(h.present)).toHaveLength(MAX);
    expect(h.past).toHaveLength(2); // 先に入れた 1 手 + この追加の 1 手
    expect(srcs(undo(h).present)).toEqual(srcs(before)); // 戻るのは、実際に入った 1 枚だけ(先に入れた分は残る)
  });
  it("待ち中に空きが 0 になる: 1 枚も入らない(文書は変わらない)。通知は「追加しました」ではない", () => {
    const full = gallery(Array.from({ length: MAX }, (_, i) => `p${i}`));
    const r = complete(full, [url("n1"), url("n2")], 2, 2);
    expect(r.added).toBe(0);
    expect(r.out).toBe(full);
    expect(r.notice.text).toBe(`上限（${MAX} 枚）のため、写真を追加できませんでした（2 枚）`);
    expect(r.notice.undo).toBe(false);
  });
  it("空きが足りている: 全部入る。選んだ枚数が空きより多かった(最初から切り詰めた)分は、入れていない数に数える", () => {
    const d = gallery(Array.from({ length: MAX - 3 }, (_, i) => `p${i}`));
    const ok = complete(d, [url("n1"), url("n2")], 2, 2);
    expect(ok.added).toBe(2);
    expect(ok.notice).toEqual({ text: "2 枚の写真を追加しました", undo: true });
    const cut = complete(d, [url("a1"), url("a2"), url("a3")], 5, 3); // 5 枚選んで、空き 3 で 3 枚だけ保存した
    expect(cut.added).toBe(3);
    expect(cut.notice.text).toBe(`3 枚の写真を追加しました。上限（${MAX} 枚）のため、2 枚は入れていません`);
  });
  it("写真の上への複数ドロップ(placePhotos): 空きが足りなければ、差し替えた 1 枚 + 足せた数だけを入れた数にする。通知も同じ", () => {
    const d = gallery(Array.from({ length: MAX - 1 }, (_, i) => `p${i}`)); // 空き 1
    const placed = placePhotos(d, "g", "images.0.src", [url("x"), url("y"), url("z")])!;
    expect(placed).toMatchObject({ added: 1, skipped: 1 });
    const urlsN = 3;
    expect(photoAddNotice({ done: urlsN - placed.skipped, leftOut: placed.skipped, failed: null, verb: "入れ" })).toEqual({ text: "2 枚の写真を入れました。ギャラリーの上限のため、1 枚は入れていません", undo: true });
    const full = gallery(Array.from({ length: MAX }, (_, i) => `p${i}`)); // 空き 0: 差し替えだけ入る
    const p2 = placePhotos(full, "g", "images.0.src", [url("x"), url("y")])!;
    expect(p2).toMatchObject({ added: 0, skipped: 1 });
    expect(photoAddNotice({ done: 2 - p2.skipped, leftOut: p2.skipped, failed: null, verb: "入れ" }).text).toBe("1 枚の写真を入れました。ギャラリーの上限のため、1 枚は入れていません");
  });
});
