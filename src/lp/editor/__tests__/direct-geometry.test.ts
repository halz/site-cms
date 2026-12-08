import { describe, expect, it } from "vitest";
import { autoScrollSpeed, nearestBoundary, containsPoint, distanceToRect, dragStarted, finalIndex, innermostAt, insertionFor, isGrid, outsideBy, type Rect, toolbarPlace, placeFloating, visibleFrame, overlaps, chipRect } from "../direct-geometry";

const R = (left: number, top: number, w: number, h: number): Rect => ({ left, top, right: left + w, bottom: top + h });
const column = [R(0, 0, 100, 40), R(0, 50, 100, 40), R(0, 100, 100, 40)];
const grid = [R(0, 0, 100, 40), R(110, 0, 100, 40), R(0, 50, 100, 40), R(110, 50, 100, 40)];

describe("四角", () => {
  it("距離・含む・いちばん内側", () => {
    expect(distanceToRect(R(0, 0, 10, 10), 5, 5)).toBe(0);
    expect(distanceToRect(R(0, 0, 10, 10), 13, 14)).toBe(5);
    expect(containsPoint(R(0, 0, 10, 10), 10, 10)).toBe(true);
    expect(innermostAt([R(0, 0, 100, 100), R(10, 10, 20, 20)], 15, 15)).toBe(1);
    expect(innermostAt([R(0, 0, 100, 100), R(10, 10, 20, 20)], 50, 50)).toBe(0);
    expect(innermostAt([R(0, 0, 10, 10)], 50, 50)).toBe(-1);
  });
  it("グリッドか", () => {
    expect(isGrid(column)).toBe(false);
    expect(isGrid(grid)).toBe(true);
    expect(isGrid([R(0, 0, 10, 10)])).toBe(false);
  });
});

describe("挿入位置", () => {
  it("縦の一覧: 上半分は前・下半分は後ろ。横線", () => {
    const a = insertionFor(column, 50, 10)!;
    expect(a).toMatchObject({ index: 0, vertical: false, y1: 0, x1: 0, x2: 100 });
    const b = insertionFor(column, 50, 30)!;
    expect(b).toMatchObject({ index: 1, y1: 40 });
    expect(insertionFor(column, 50, 115)).toMatchObject({ index: 2 });
    expect(insertionFor(column, 50, 135)).toMatchObject({ index: 3, y1: 140 });
    // 一覧の外(上・下)でも、いちばん近いところ
    expect(insertionFor(column, 50, -30)).toMatchObject({ index: 0 });
    expect(insertionFor(column, 50, 400)).toMatchObject({ index: 3 });
  });
  it("グリッド: 左半分は前・右半分は後ろ。縦線(項目の高さいっぱい)", () => {
    expect(insertionFor(grid, 20, 10)).toMatchObject({ index: 0, vertical: true, x1: 0, y1: 0, y2: 40 });
    expect(insertionFor(grid, 90, 10)).toMatchObject({ index: 1, x1: 100 });
    expect(insertionFor(grid, 130, 60)).toMatchObject({ index: 3, x1: 110 });
    expect(insertionFor(grid, 200, 70)).toMatchObject({ index: 4, x1: 210 });
  });
  it("空の一覧は null", () => {
    expect(insertionFor([], 0, 0)).toBeNull();
  });
  it("動かしたあとの位置", () => {
    // 0 番を 2 番の前(挿入位置 2)へ → 動かしたあとは 1 番目
    expect(finalIndex(0, 2)).toBe(1);
    expect(finalIndex(0, 1)).toBe(0); // 同じ位置
    expect(finalIndex(0, 0)).toBe(0);
    expect(finalIndex(2, 0)).toBe(0);
    expect(finalIndex(2, 3)).toBe(2); // 同じ位置
    expect(finalIndex(1, 4)).toBe(3);
  });
});

describe("ドラッグの判定", () => {
  it("しきい値: マウス 4px・タッチ 6px", () => {
    expect(dragStarted(3, 0, false)).toBe(false);
    expect(dragStarted(0, 4, false)).toBe(true);
    expect(dragStarted(4, 0, true)).toBe(false);
    expect(dragStarted(3, 5.2, true)).toBe(true);
  });
  it("端の自動スクロール: 端に近いほど速く・最大", () => {
    expect(autoScrollSpeed(300, 0, 600, 56, 18)).toBe(0);
    expect(autoScrollSpeed(10, 0, 600, 56, 18)).toBeLessThan(0);
    expect(autoScrollSpeed(590, 0, 600, 56, 18)).toBeGreaterThan(0);
    expect(autoScrollSpeed(0, 0, 600, 56, 18)).toBe(-18);
    expect(autoScrollSpeed(-50, 0, 600, 56, 18)).toBe(-18);
    expect(autoScrollSpeed(600, 0, 600, 56, 18)).toBe(18);
    expect(Math.abs(autoScrollSpeed(40, 0, 600, 56, 18))).toBeLessThan(Math.abs(autoScrollSpeed(10, 0, 600, 56, 18)));
  });
  it("外へ 24px 以上出たらやめる", () => {
    const box = R(0, 0, 100, 100);
    expect(outsideBy(box, 110, 50, 24)).toBe(false);
    expect(outsideBy(box, 125, 50, 24)).toBe(true);
    expect(outsideBy(box, 50, -30, 24)).toBe(true);
  });
});

describe("道具の置き場", () => {
  const frame = R(0, 0, 800, 2000);
  it("対象の上・右端に揃える", () => {
    expect(toolbarPlace(R(100, 200, 300, 80), { w: 200, h: 44 }, frame)).toEqual({ left: 200, top: 152, flipped: false });
  });
  it("上に余裕が無ければ下へ反転", () => {
    expect(toolbarPlace(R(100, 20, 300, 80), { w: 200, h: 44 }, frame)).toEqual({ left: 200, top: 104, flipped: true });
  });
  it("左右は frame の中に収める", () => {
    expect(toolbarPlace(R(0, 200, 100, 80), { w: 200, h: 44 }, frame).left).toBe(4);
    expect(toolbarPlace(R(700, 200, 300, 80), { w: 200, h: 44 }, frame).left).toBe(596);
  });
});

describe("道具の置き場を決める枠(見えている範囲)", () => {
  it("セクションの上端が画面の上にはみ出していれば、見えている上端で決める(上端の項目の道具は、下へ反転する)", () => {
    const section = R(0, -500, 800, 2000); // 上へ 500px はみ出している
    const scroller = R(0, 60, 800, 700); // 画面の見える範囲(上のバーの下)
    const frame = visibleFrame(section, scroller);
    expect(frame).toEqual({ left: 0, right: 800, top: 60, bottom: 760 });
    // 項目の上端は 70(見える範囲の 10px 下): 上に道具(44)を置くと 22 になりバーの下に隠れる → 下へ
    expect(toolbarPlace(R(100, 70, 300, 80), { w: 200, h: 44 }, section).flipped).toBe(false); // セクションの枠で決めると、上に置いてしまう
    expect(toolbarPlace(R(100, 70, 300, 80), { w: 200, h: 44 }, frame).flipped).toBe(true);
    // 十分に下にある項目は、上のまま
    expect(toolbarPlace(R(100, 300, 300, 80), { w: 200, h: 44 }, frame).flipped).toBe(false);
  });
  it("背の高い項目(上端は見える範囲の上・下端は下に出る)は、項目の内側の、見える範囲の上端のすぐ下に置く(上にも下にも、画面の外にならない)", () => {
    const frame = R(0, 60, 320, 430); // 見える範囲 60〜490
    const p = toolbarPlace(R(10, -200, 300, 1200), { w: 200, h: 44 }, frame);
    expect(p.top).toBe(64);
    expect(p.top).toBeGreaterThanOrEqual(frame.top);
    expect(p.top + 44).toBeLessThanOrEqual(frame.bottom);
    // 上端が見える範囲のすぐ下なら、項目の内側(項目の上端 + 4)
    expect(toolbarPlace(R(10, 70, 300, 1200), { w: 200, h: 44 }, frame).top).toBe(74);
    // 下に収まるなら、下の外側のまま
    expect(toolbarPlace(R(10, 70, 300, 100), { w: 200, h: 44 }, frame).top).toBe(174);
  });
  it("測れなければ、セクションのまま。セクションが見える範囲より小さければ、セクションの枠", () => {
    const section = R(0, 100, 800, 300);
    expect(visibleFrame(section, null)).toBe(section);
    expect(visibleFrame(section, R(0, 0, 800, 1000))).toEqual(section);
  });
});

describe("重なり・「＋ 追加」の見積り", () => {
  it("overlaps: 接するだけは重ならない。margin で広げると重なる", () => {
    expect(overlaps(R(0, 0, 10, 10), R(10, 0, 10, 10))).toBe(false);
    expect(overlaps(R(0, 0, 10, 10), R(10, 0, 10, 10), 4)).toBe(true);
    expect(overlaps(R(0, 0, 10, 10), R(5, 5, 10, 10))).toBe(true);
    expect(overlaps(R(0, 0, 10, 10), R(0, 40, 10, 10), 4)).toBe(false);
  });
  it("chipRect: 中心 cx に揃えた、文字数に応じた幅", () => {
    const a = chipRect(400, 100, 10, 32);
    expect((a.left + a.right) / 2).toBe(400);
    expect(a.top).toBe(100);
    expect(a.bottom).toBe(132);
    const b = chipRect(400, 100, 20, 32);
    expect(b.right - b.left).toBeGreaterThan(a.right - a.left);
  });
});

describe("セクションの境目", () => {
  const secs = [R(0, 0, 100, 100), R(0, 100, 100, 200), R(0, 300, 100, 100)];
  it("いちばん近い境目。掴んだものの前後は選ばない", () => {
    expect(nearestBoundary(secs, 90, [])).toEqual({ index: 1, y: 100 });
    expect(nearestBoundary(secs, 390, [])).toEqual({ index: 3, y: 400 });
    expect(nearestBoundary(secs, -50, [])).toEqual({ index: 0, y: 0 });
    // 1 番目(index 1)を掴んでいる: 境目 1 と 2 は同じ位置なので選ばない
    expect(nearestBoundary(secs, 150, [1, 2])).toMatchObject({ index: 0 });
    expect(nearestBoundary(secs, 290, [1, 2])).toMatchObject({ index: 3 });
  });
  it("空なら null", () => {
    expect(nearestBoundary([], 0, [])).toBeNull();
  });
});

describe("placeFloating(太字・リンクの道具の置き場)", () => {
  const frame = R(0, 0, 320, 400); // 見えている範囲(左 0・右 320・上 0・下 400)
  const tool = { w: 120, h: 62 };
  it("左右は frame の内側に収まる(右端・左端の文字でも)", () => {
    expect(placeFloating(R(300, 100, 20, 20), tool, frame, false).left).toBe(196);
    expect(placeFloating(R(0, 100, 20, 20), tool, frame, false).left).toBe(4);
    expect(placeFloating(R(150, 100, 20, 20), tool, frame, false).left).toBe(100);
  });
  it("タッチは下を先に、そうでなければ上を先に", () => {
    expect(placeFloating(R(100, 200, 20, 20), tool, frame, true)).toMatchObject({ side: "below", top: 228 });
    expect(placeFloating(R(100, 200, 20, 20), tool, frame, false)).toMatchObject({ side: "above", top: 130 });
  });
  it("下が frame の下端(下の編集パネル)に掛かるときは上に出す", () => {
    expect(placeFloating(R(100, 340, 20, 20), tool, frame, true)).toMatchObject({ side: "above", top: 270, fits: true });
  });
  it("上に収まらないときは下に出す(PC)", () => {
    expect(placeFloating(R(100, 20, 20, 20), tool, frame, false)).toMatchObject({ side: "below", top: 48 });
  });
  it("上にも下にも収まらないときは、frame の内側に押し込む", () => {
    const small = R(0, 100, 320, 120);
    const p = placeFloating(R(100, 130, 20, 60), tool, small, true);
    expect(p.side).toBe("inside");
    expect(p.top).toBeGreaterThanOrEqual(104);
    expect(p.top + tool.h).toBeLessThanOrEqual(216);
  });
  it("選んだ文字が見える範囲の外(下の編集パネルの裏)にあるとき: 上に出しても下端が範囲を越えるなら、範囲の内側に寄せる", () => {
    // 見える範囲は上端 0〜下端 300。文字は 376(範囲の下)。上に置くと 306〜368 で、上端は範囲の内側でも下端が越える
    const low = R(0, 0, 320, 300);
    const q = placeFloating(R(100, 376, 20, 20), tool, low, true);
    expect(q.side).toBe("inside");
    expect(q.top + tool.h).toBeLessThanOrEqual(296);
    expect(q.top).toBeGreaterThanOrEqual(4);
  });
  it("frame より大きいときは fits が false(スクロールで見せる)", () => {
    expect(placeFloating(R(100, 40, 20, 20), { w: 100, h: 500 }, frame, true).fits).toBe(false);
  });
});
