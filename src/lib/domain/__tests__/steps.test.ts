import { describe, expect, it } from "vitest";
import { fitSteps, lineSteps, moveBoundary, normalizeSteps, reservationSegments, stepsDuration, stepsOf } from "../steps";

describe("stepsOf", () => {
  it("steps があればそれを使う", () => {
    expect(stepsOf({ durationMin: 90, steps: [{ name: "塗布", durationMin: 30, free: false }, { name: "放置", durationMin: 60, free: true }] })).toEqual([
      { name: "塗布", durationMin: 30, free: false },
      { name: "放置", durationMin: 60, free: true },
    ]);
  });
  it("旧形式の放置時間から 施術 → 放置 → 仕上げ を組み立てる", () => {
    expect(stepsOf({ durationMin: 90, processStartMin: 30, processMin: 30 })).toEqual([
      { name: "施術", durationMin: 30, free: false },
      { name: "放置", durationMin: 30, free: true },
      { name: "仕上げ", durationMin: 30, free: false },
    ]);
  });
  it("放置が無ければ 1 工程", () => {
    expect(stepsOf({ durationMin: 60 })).toEqual([{ name: "施術", durationMin: 60, free: false }]);
    expect(stepsOf({ durationMin: 60, processStartMin: 50, processMin: 30 })).toEqual([{ name: "施術", durationMin: 60, free: false }]);
  });
});

describe("normalizeSteps", () => {
  it("名前の無い行・不正な分数を捨てる", () => {
    expect(normalizeSteps([{ name: " 塗布 ", durationMin: 30, free: "yes" }, { name: "", durationMin: 10 }, { name: "x", durationMin: -5 }, null])).toEqual([
      { name: "塗布", durationMin: 30, free: false },
    ]);
    expect(normalizeSteps("x")).toEqual([]);
  });
});

describe("reservationSegments", () => {
  const color = { name: "カラー", durationMin: 90, steps: [{ name: "塗布", durationMin: 30, free: false }, { name: "放置", durationMin: 45, free: true }, { name: "仕上げ", durationMin: 15, free: false }] };
  const cut = { name: "カット", durationMin: 60 };
  it("メニューを続けて並べ、終了で切る", () => {
    const seg = reservationSegments([cut, color], 600, 740);
    expect(seg.map((s) => [s.name, s.startMin, s.endMin, s.free])).toEqual([
      ["施術", 600, 660, false],
      ["塗布", 660, 690, false],
      ["放置", 690, 735, true],
      ["仕上げ", 735, 740, false],
    ]);
    expect(stepsDuration(color.steps)).toBe(90);
  });
});

describe("moveBoundary", () => {
  const steps = [{ name: "a", durationMin: 30, free: false }, { name: "b", durationMin: 60, free: true }, { name: "c", durationMin: 15, free: false }];
  it("境界を動かすと隣り合う 2 工程の分数が入れ替わり、全体は変わらない", () => {
    const r = moveBoundary(steps, 0, 12);
    expect(r.map((s) => s.durationMin)).toEqual([40, 50, 15]);
    expect(stepsDuration(r)).toBe(105);
  });
  it("0 分未満にはならない", () => {
    expect(moveBoundary(steps, 1, 100).map((s) => s.durationMin)).toEqual([30, 75, 0]);
    expect(moveBoundary(steps, 0, -100).map((s) => s.durationMin)).toEqual([0, 90, 15]);
  });
  it("端の境界は無視", () => {
    expect(moveBoundary(steps, 2, 10)).toBe(steps);
  });
});

describe("lineSteps / fitSteps", () => {
  const menu = { durationMin: 90, steps: [{ name: "塗布", durationMin: 30, free: false }, { name: "放置", durationMin: 60, free: true }] };
  it("個別に調整していない行はメニューの現在の工程に追従する", () => {
    const line = { durationMin: 90, steps: [{ name: "施術", durationMin: 90, free: false }], stepsCustom: false, menu };
    expect(lineSteps(line).map((s) => s.name)).toEqual(["塗布", "放置"]);
  });
  it("個別に調整した行は保存した工程を使う", () => {
    const line = { durationMin: 90, steps: [{ name: "施術", durationMin: 50, free: false }, { name: "放置", durationMin: 40, free: true }], stepsCustom: true, menu };
    expect(lineSteps(line).map((s) => s.durationMin)).toEqual([50, 40]);
  });
  it("メニューの工程の合計が行の所要時間と違うときは最後の工程で合わせる", () => {
    expect(fitSteps(menu.steps, 120).map((s) => s.durationMin)).toEqual([30, 90]);
    expect(fitSteps(menu.steps, 45).map((s) => s.durationMin)).toEqual([30, 15]);
    expect(fitSteps(menu.steps, 20).map((s) => s.durationMin)).toEqual([20]);
  });
  it("メニューが無い行は旧形式か 1 工程", () => {
    expect(lineSteps({ durationMin: 60, processStartMin: 20, processMin: 30 }).map((s) => s.name)).toEqual(["施術", "放置", "仕上げ"]);
  });
});
