// 写真の保存待ちのあいだに、項目の並べ替え・削除・セクションの移動や削除・元に戻すが入っても、
// 別の項目へ写真が入らないこと(core/edit.ts の photoSlot・locatePhoto・placePhotos)。見分けられなくなったときは「入れない」(null)
import { describe, expect, it } from "vitest";
import { type LpDoc, type LpSection, LP_LIST_MAX, newSection, starterDoc } from "../doc";
import { addListItem, commit, getSectionProp, initHistory, locatePhoto, moveListItem, moveSectionTo, photoSlot, placePhotos, removeListItem, removeSection, setSectionProp, undo } from "../edit";

const sec = (type: Parameters<typeof newSection>[0], id: string) => newSection(type, id) as LpSection;
const docOf = (...sections: LpSection[]): LpDoc => ({ ...starterDoc(), sections });
const get = (d: LpDoc, id: string, path: string) => getSectionProp(d.sections.find((s) => s.id === id)!, path);
const url = (n: string) => `/site-assets/${n}`;
/** ギャラリー: A, B, C の 3 枚(写真は /site-assets/a・b・c) */
const gallery = (names = ["a", "b", "c"]): LpDoc => names.reduce((d, n, i) => addListItem(d, "g", "images", i, { src: url(n), caption: n.toUpperCase() }), docOf(sec("hero", "h"), sec("gallery", "g")));
const srcs = (d: LpDoc) => (get(d, "g", "images") as { src: string }[]).map((x) => x.src.replace("/site-assets/", ""));
const slotOf = (d: LpDoc, path = "images.0.src") => photoSlot(d, "g", path)!;

describe("写真の場所を追いかける(保存待ちのあいだの変更)", () => {
  it("何も動かなければ、選んだ場所にそのまま入る", () => {
    const d = gallery();
    const slot = slotOf(d, "images.1.src");
    expect(locatePhoto(d, slot)).toBe("images.1.src");
    expect(srcs(placePhotos(d, slot, [url("x")])!.doc)).toEqual(["a", "x", "c"]);
  });

  it("並べ替え: A(先頭)を選んだあとに A を 2 番目へ動かすと、動いた先の A に入る(B の写真は消えない)", () => {
    const d = gallery();
    const slot = slotOf(d);
    const moved = moveListItem(d, "g", "images", 0, 1); // B, A, C
    expect(locatePhoto(moved, slot)).toBe("images.1.src");
    const out = placePhotos(moved, slot, [url("x")])!;
    expect(srcs(out.doc)).toEqual(["b", "x", "c"]);
    expect(out.path).toBe("images.1.src");
    // 動かしたのが別の項目でも同じ(B を先頭の前へ → B, A, C)
    const other = moveListItem(d, "g", "images", 1, 0);
    expect(srcs(placePhotos(other, slot, [url("x")])!.doc)).toEqual(["b", "x", "c"]);
  });

  it("削除: 前の項目を消すと番号がずれても、同じ写真に入る。別の項目を消しても同じ", () => {
    const d = gallery();
    const slot = slotOf(d, "images.2.src"); // C
    const afterB = removeListItem(d, "g", "images", 1); // A, C
    expect(srcs(placePhotos(afterB, slot, [url("x")])!.doc)).toEqual(["a", "x"]);
    const afterA = removeListItem(d, "g", "images", 0); // B, C
    expect(srcs(placePhotos(afterA, slot, [url("x")])!.doc)).toEqual(["b", "x"]);
  });

  it("選んだ項目そのものを消したら、見つからない(null)。入れない・doc は変わらない", () => {
    const d = gallery();
    const slot = slotOf(d, "images.1.src");
    const gone = removeListItem(d, "g", "images", 1);
    expect(locatePhoto(gone, slot)).toBeNull();
    expect(placePhotos(gone, slot, [url("x")])).toBeNull();
    expect(srcs(gone)).toEqual(["a", "c"]);
  });

  it("項目を足しても、同じ写真に入る(足した位置が前でも後ろでも)", () => {
    const d = gallery();
    const slot = slotOf(d, "images.1.src");
    const added = addListItem(d, "g", "images", 0, { src: url("n"), caption: "" }); // N, A, B, C
    expect(srcs(placePhotos(added, slot, [url("x")])!.doc)).toEqual(["n", "a", "x", "c"]);
  });

  it("文字の入力など、写真の並びを変えない変更は、そのまま入る(キャプションを打ちながら待てる)", () => {
    const d = gallery();
    const slot = slotOf(d, "images.1.src");
    const typed = setSectionProp(d, "g", "images.1.caption", "入力中");
    const out = placePhotos(typed, slot, [url("x")])!;
    expect(srcs(out.doc)).toEqual(["a", "x", "c"]);
    expect(get(out.doc, "g", "images.1.caption")).toBe("入力中");
  });

  it("セクションの移動は関係ない(id で探す)。セクションを削除したら null", () => {
    const d = gallery();
    const slot = slotOf(d, "images.1.src");
    const movedSection = moveSectionTo(d, "g", 0);
    expect(srcs(placePhotos(movedSection, slot, [url("x")])!.doc)).toEqual(["a", "x", "c"]);
    const removed = removeSection(d, "g");
    expect(locatePhoto(removed, slot)).toBeNull();
    expect(placePhotos(removed, slot, [url("x")])).toBeNull();
  });

  it("元に戻す: 待っているあいだに項目の削除を元に戻しても、同じ項目に入る。削除したままなら入れない", () => {
    const d = gallery();
    const slot = slotOf(d, "images.2.src"); // C
    let h = initHistory(d);
    h = commit(h, removeListItem(h.present, "g", "images", 0), null, 1); // 待っているあいだに A を削除 → B, C
    expect(srcs(placePhotos(h.present, slot, [url("x")])!.doc)).toEqual(["b", "x"]);
    h = undo(h); // A を戻す → A, B, C
    expect(srcs(placePhotos(h.present, slot, [url("x")])!.doc)).toEqual(["a", "b", "x"]);
    // 選んだ項目の追加(足した直後に写真を選んだ)を元に戻した → 項目が無い
    const base = gallery(["a", "b"]);
    let h2 = initHistory(base);
    h2 = commit(h2, addListItem(h2.present, "g", "images", 2, { src: url("c"), caption: "" }), null, 1);
    const slot2 = photoSlot(h2.present, "g", "images.2.src")!;
    expect(placePhotos(undo(h2).present, slot2, [url("x")])).toBeNull();
  });

  it("別の項目の説明を打っていても、同じ項目に入る。選んだ項目の説明を打ちながら並べ替えたときは、写真で追いかける", () => {
    const d = gallery();
    const slot = slotOf(d, "images.1.src"); // B
    const typedElsewhere = setSectionProp(d, "g", "images.0.caption", "別の項目に入力");
    expect(srcs(placePhotos(typedElsewhere, slot, [url("x")])!.doc)).toEqual(["a", "x", "c"]);
    const typedAndMoved = moveListItem(setSectionProp(d, "g", "images.1.caption", "入力中"), "g", "images", 1, 0); // B(入力中), A, C
    expect(locatePhoto(typedAndMoved, slot)).toBe("images.0.src");
  });

  it("まったく同じ中身の項目どうしは区別できないが、別の項目を壊さない(同じ中身のどれかに入る)。中身が違えば追いかける", () => {
    const same = gallery(["a", "a", "b"]); // A, A, B: 写真も説明も同じ 2 つ
    const slot = slotOf(same, "images.0.src");
    expect(locatePhoto(moveListItem(same, "g", "images", 0, 2), slot)).toMatch(/^images\.[01]\.src$/);
    const distinct = setSectionProp(same, "g", "images.1.caption", "2 つ目");
    expect(locatePhoto(moveListItem(distinct, "g", "images", 0, 2), slotOf(distinct, "images.0.src"))).toBe("images.2.src");
  });

  it("写真の無い項目(空の写真)も、項目の中身で追いかける。項目を消したら null", () => {
    const d = docOf(sec("flow", "f"));
    const slot = photoSlot(d, "f", "steps.1.image")!;
    expect(slot.was).toBeNull();
    expect(locatePhoto(d, slot)).toBe("steps.1.image");
    expect(locatePhoto(moveListItem(d, "f", "steps", 1, 0), slot)).toBe("steps.0.image");
    expect(locatePhoto(moveListItem(d, "f", "steps", 0, 2), slot)).toBe("steps.0.image");
    expect(locatePhoto(removeListItem(d, "f", "steps", 1), slot)).toBeNull();
    const placed = placePhotos(d, slot, [url("x")])!;
    expect(get(placed.doc, "f", "steps.1.image")).toBe(url("x"));
    // 空の写真の項目の説明を打ちながら待っても、同じ項目に入る
    const typed = setSectionProp(d, "f", "steps.1.title", "入力中");
    expect(locatePhoto(typed, slot)).toBe("steps.1.image");
  });

  it("入れ子の一覧(料金表の行の写真)も、行の並べ替えを追いかける", () => {
    const base = docOf(sec("price", "p"));
    const rows = get(base, "p", "categories.0.rows") as unknown[];
    const withPhotos = rows.reduce<LpDoc>((d, _, i) => setSectionProp(d, "p", `categories.0.rows.${i}.photo`, url(`r${i}`)), base);
    const slot = photoSlot(withPhotos, "p", "categories.0.rows.0.photo")!;
    const moved = moveListItem(withPhotos, "p", "categories.0.rows", 0, 1);
    expect(locatePhoto(moved, slot)).toBe("categories.0.rows.1.photo");
    expect(get(placePhotos(moved, slot, [url("x")])!.doc, "p", "categories.0.rows.1.photo")).toBe(url("x"));
  });

  it("一覧の中の写真でない場所(メインビジュアル)は、番号の追いかけが要らない。セクションがあればそのまま", () => {
    const d = docOf(sec("hero", "h"));
    const slot = photoSlot(d, "h", "image")!;
    expect(slot.list).toBeNull();
    expect(get(placePhotos(d, slot, [url("x")])!.doc, "h", "image")).toBe(url("x"));
    expect(photoSlot(d, "zz", "image")).toBeNull();
  });
});

describe("placePhotos: 複数枚を 1 回で入れる(1 操作 = 履歴 1 段)", () => {
  it("ギャラリーの写真の上に 3 枚を落とす: 1 枚目は差し替え、残りはその後ろ。元に戻す 1 回で、落とす前に戻る", () => {
    const d = gallery();
    let h = initHistory(d);
    const placed = placePhotos(h.present, slotOf(h.present, "images.1.src"), [url("x"), url("y"), url("z")])!;
    expect(placed).toMatchObject({ added: 2, skipped: 0, path: "images.1.src" });
    h = commit(h, placed.doc, null, 1);
    expect(srcs(h.present)).toEqual(["a", "x", "y", "z", "c"]);
    expect(h.past).toHaveLength(1); // 履歴は 1 段
    expect(srcs(undo(h).present)).toEqual(["a", "b", "c"]); // 1 回で、元の写真(B)も戻る
  });

  it("上限(24 枚)を超えるぶんは足さず、数を返す", () => {
    const names = Array.from({ length: LP_LIST_MAX.gallery - 1 }, (_, i) => `p${i}`);
    const d = gallery(names);
    const placed = placePhotos(d, slotOf(d, "images.0.src"), [url("x"), url("y"), url("z")])!;
    expect(placed.added).toBe(1);
    expect(placed.skipped).toBe(1);
    expect(srcs(placed.doc)).toHaveLength(LP_LIST_MAX.gallery);
    expect(srcs(placed.doc)[0]).toBe("x");
  });

  it("ギャラリーでない写真(メインビジュアル)に複数が渡されても、1 枚目だけ入れる(残りは足せない)", () => {
    const d = docOf(sec("hero", "h"));
    const placed = placePhotos(d, photoSlot(d, "h", "image")!, [url("x"), url("y")])!;
    expect(get(placed.doc, "h", "image")).toBe(url("x"));
    expect(placed).toMatchObject({ added: 0, skipped: 1 });
  });

  it("写真として使えない URL は、何も入れない(null)", () => {
    const d = gallery();
    expect(placePhotos(d, slotOf(d), ["javascript:alert(1)"])).toBeNull();
    expect(placePhotos(d, slotOf(d), [])).toBeNull();
  });
});
