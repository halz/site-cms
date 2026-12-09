// 「数字で見る」の数字の大きさ(core/stat-fit.ts): いちばん長い数字の字数から、列に収まる大きさを決める
import { describe, expect, it } from "vitest";
import { LP_STYLE_IDS, resolveTheme } from "../style";
import { NUM_K, STAT_FLOOR, STAT_GAP, STAT_PAD, STAT_UNIT_MIN, STAT_UNIT_MIN_SINGLE, STAT_UNIT_RATIO, statBase, statSizePx, statVars, statWidthOf, widestStat } from "../stat-fit";

describe("数字の幅の内訳", () => {
  it("数字は 1・「,」「.」は 0.5・「+」は 1.1・「%」は 1.9(英数字は k の倍数)。全角(◯)は 1em。単位は字数", () => {
    expect(statWidthOf("92", "")).toEqual({ latin: 2, wide: 0, unit: 0 });
    expect(statWidthOf("1,200", "件")).toEqual({ latin: 4.5, wide: 0, unit: 1 });
    expect(statWidthOf("98.5", "%")).toEqual({ latin: 3.5, wide: 0, unit: 1 });
    expect(statWidthOf("100+", "")).toEqual({ latin: 4.1, wide: 0, unit: 0 });
    expect(statWidthOf("12%", "")).toEqual({ latin: 3.9, wide: 0, unit: 0 });
    expect(statWidthOf("◯", "")).toEqual({ latin: 0, wide: 1, unit: 0 });
    expect(statWidthOf("◯,◯◯◯", "円")).toEqual({ latin: 0.5, wide: 4, unit: 1 });
  });
  it("前後の空白は数えない。空の数字は 0", () => {
    expect(statWidthOf("  8  ", "  ")).toEqual({ latin: 1, wide: 0, unit: 0 });
    expect(statWidthOf("", "")).toEqual({ latin: 0, wide: 0, unit: 0 });
  });
  it("いちばん広い数字を選ぶ(数字が空の項目は数えない。全部空なら null)", () => {
    const w = widestStat([{ value: "2", unit: "" }, { value: "1,200", unit: "件" }, { value: "", unit: "ああああああ" }, { value: "92", unit: "" }]);
    expect(w).toEqual({ latin: 4.5, wide: 0, unit: 1 });
    expect(widestStat([{ value: " ", unit: "件" }])).toBeNull();
    expect(widestStat([])).toBeNull();
  });
  it("CSS に渡す値: 英数字(k の倍数)・全角(em)・単位の字数(空のときは 1 字ぶんの既定)", () => {
    expect(statVars([{ value: "◯,◯◯◯", unit: "円" }])).toEqual({ "--lp-stat-latin": 0.5, "--lp-stat-wide": 4, "--lp-stat-unit": 1 });
    expect(statVars([{ value: "123456", unit: "万円" }])).toEqual({ "--lp-stat-latin": 6, "--lp-stat-wide": 0, "--lp-stat-unit": 2 });
    expect(statVars([])).toEqual({ "--lp-stat-latin": 1, "--lp-stat-wide": 0, "--lp-stat-unit": 0 });
  });
});

const w = (value: string, unit = "") => statWidthOf(value, unit);
const K = 0.6;
describe("数字の大きさ(px)", () => {
  const base = { k: K, num: 64, floor: 36 };
  it("短い数字(2・92)は、スタイルの大きさ(num)のまま(PC 4 列・幅 1100)", () => {
    for (const v of ["2", "92", "100"]) expect(statSizePx({ ...base, container: 1100, cols: 4, mode: "pc", w: w(v) })).toBe(64);
  });
  it("長い数字ほど小さくなる(単調)。収まる大きさを超えない", () => {
    const sizes = ["2", "92", "100", "1,200", "98.5", "12,345", "◯,◯◯◯"].map((v) => statSizePx({ ...base, container: 1100, cols: 4, mode: "pc", w: w(v, "件") }));
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThanOrEqual(64);
    expect(statSizePx({ ...base, container: 1100, cols: 4, mode: "pc", w: w("12,345", "件") })).toBeLessThan(statSizePx({ ...base, container: 1100, cols: 4, mode: "pc", w: w("92", "件") }));
  });
  it("収まることが下限より優先される: 幅が狭く長い数字は、下限(PC 36 / SP 30)を下回ってよい。数字と単位(単位は max(12px, 0.4 倍)+ 間隔 4px)が 1 行に収まる", () => {
    for (const container of [320, 390, 768, 1100, 1920]) {
      for (const [v, u] of [["2", ""], ["92", "件"], ["1,200", "件"], ["◯,◯◯◯", "円"], ["◯◯◯◯◯◯", "万円"], ["12,345,678", "万円"], ["123456", "ヶ月"]] as const) {
        for (const [mode, cols, floor] of [["sp", 2, 30], ["pc", 4, 36], ["pc", 5, 36], ["pc", 3, 36]] as const) {
          if (mode === "pc" && container < 768) continue;
          const width = w(v, u);
          const px = statSizePx({ container, cols, mode, w: width, k: K, num: 64, floor });
          const frame = mode === "pc" ? Math.min(container, 1024) - 96 : container - 48;
          const column = frame / cols - STAT_PAD;
          const need = statBase(width, K) * px + width.unit * Math.max(STAT_UNIT_MIN, STAT_UNIT_RATIO * px) + (u ? STAT_GAP : 0);
          expect(need, `${container} ${mode} ${cols} ${v}${u}`).toBeLessThanOrEqual(column + 1e-6);
        }
      }
    }
  });
  it("1 つだけのとき: 単位の下限は 20px で見込む", () => {
    const width = w("123456", "万円");
    for (const container of [320, 390, 1100]) {
      const px = statSizePx({ container, cols: 1, mode: container >= 768 ? "pc" : "sp", w: width, k: K, num: 88, floor: 36, single: true });
      const frame = (container >= 768 ? Math.min(container, 1024) - 96 : container - 48) - STAT_PAD;
      expect(statBase(width, K) * px + width.unit * Math.max(STAT_UNIT_MIN_SINGLE, STAT_UNIT_RATIO * px) + STAT_GAP, String(container)).toBeLessThanOrEqual(frame + 1e-6);
    }
  });
  it("単位の字数が増えるほど小さくなる(数字が同じなら)", () => {
    const at = (u: string) => statSizePx({ ...base, container: 390, cols: 2, mode: "sp", w: w("12,345", u) });
    expect(at("")).toBeGreaterThan(at("件"));
    expect(at("件")).toBeGreaterThan(at("万円"));
  });
  it("下限は、収まるときだけ効く(num が下限より小さい書体: 下限まで持ち上がる)", () => {
    expect(statSizePx({ container: 1100, cols: 4, mode: "pc", w: w("2"), k: K, num: 34, floor: 36 })).toBe(36);
    // 収まらないなら、下限でも持ち上げない
    expect(statSizePx({ container: 320, cols: 2, mode: "sp", w: w("12,345,678", "件"), k: K, num: 36, floor: 30 })).toBeLessThan(30);
  });
});

describe("書体ごとの数字の幅 k(--lp-num-k)と下限(トークン)", () => {
  const vars = (style: (typeof LP_STYLE_IDS)[number], font: "style" | "sans" | "serif") => resolveTheme({ palette: "linen", font, style }).vars;
  it("Web フォントを読むときは、スタイルの英字の書体ごとの値", () => {
    for (const id of LP_STYLE_IDS) expect(vars(id, "style")["--lp-num-k"], id).toBe(String(NUM_K.web[id]));
  });
  it("実測の数字の幅より大きい(余裕がある): Jost 0.575・Cormorant 0.466・Oswald 最大 0.518", () => {
    expect(NUM_K.web.minimal).toBeGreaterThan(0.575);
    expect(NUM_K.web.pop).toBeGreaterThan(0.589);
    expect(NUM_K.web.natural).toBeGreaterThan(0.466);
    expect(NUM_K.web.classic).toBeGreaterThan(0.466);
    expect(NUM_K.web.bold).toBeGreaterThan(0.518);
  });
  it("ページの書体が端末のゴシック・明朝のときは、端末の書体の値", () => {
    for (const id of LP_STYLE_IDS) for (const font of ["sans", "serif"] as const) expect(vars(id, font)["--lp-num-k"], `${id} ${font}`).toBe(String(NUM_K.device.page));
  });
  it("下限: PC 36px・スマホ 30px。Cormorant(ナチュラル・クラシック)は +4px", () => {
    for (const id of LP_STYLE_IDS) {
      const extra = id === "natural" || id === "classic" ? STAT_FLOOR.cormorantExtra : 0;
      const v = vars(id, "style");
      expect(v["--lp-stat-floor-pc"], id).toBe(`${STAT_FLOOR.pc + extra}px`);
      expect(v["--lp-stat-floor-sp"], id).toBe(`${STAT_FLOOR.sp + extra}px`);
    }
  });
  it("数字の字形(--lp-num-fig): Web フォントを読む Cormorant(ナチュラル・クラシック)だけ lining-nums。端末の書体のときは付けない", () => {
    for (const id of LP_STYLE_IDS) {
      const cormorant = id === "natural" || id === "classic";
      expect(vars(id, "style")["--lp-num-fig"], id).toBe(cormorant ? "lining-nums tabular-nums" : "tabular-nums");
      expect(vars(id, "sans")["--lp-num-fig"], `${id} sans`).toBe("tabular-nums");
    }
  });
});
