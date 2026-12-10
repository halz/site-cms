// 「数字で見る」の数字の大きさ(core/stat-fit.ts): いちばん長い数字の字数から、列に収まる大きさを決める
import { describe, expect, it } from "vitest";
import { LP_STYLE_IDS, resolveTheme } from "../style";
import { EMOJI_EM, WIDE_LATIN_EM, NUM_K, STAT_BORDER, STAT_FLOOR, STAT_GAP, STAT_PAD, STAT_UNIT_MIN, STAT_UNIT_MIN_SINGLE, STAT_UNIT_RATIO, STAT_SLOTS, SYMBOL_EM, SYMBOL_WIDE_EM, WIDE_EM, WIDE_SYMBOLS, symbolEm, statBase, statCandidates, statFitOf, statSizePx, statVars, statWidthOf } from "../stat-fit";

describe("P8 の前の修正 F1: W・M・w・m と絵文字の幅の見積もり", () => {
  it("W・M・w・m は k の倍数ではなく 0.9em(wide)で数える。ほかの英字は今のまま(k × 1.5)", () => {
    expect(statWidthOf("WWWWWW", "")).toEqual({ latin: 0, wide: 5.4, unit: 0 });
    expect(statWidthOf("MMMMMM", "")).toEqual({ latin: 0, wide: 5.4, unit: 0 });
    expect(statWidthOf("wm", "")).toEqual({ latin: 0, wide: 1.8, unit: 0 });
    expect(statWidthOf("AB1", "")).toEqual({ latin: 4, wide: 0, unit: 0 });
    expect(WIDE_LATIN_EM).toBe(0.9);
  });
  it("絵文字(U+1F000〜1FAFF)は 1.25em。数字にも単位にも使う。全角の字・範囲の外は 1em のまま", () => {
    expect(symbolEm("😀".codePointAt(0)!)).toBe(EMOJI_EM);
    expect(symbolEm("🍣".codePointAt(0)!)).toBe(1.25);
    expect(statWidthOf("😀😀😀😀😀😀", "万円")).toEqual({ latin: 0, wide: 7.5, unit: 2 });
    expect(statWidthOf("12", "🍣")).toEqual({ latin: 2, wide: 0, unit: 1.25 });
    expect(symbolEm("万".codePointAt(0)!)).toBe(WIDE_EM);
  });
  it("最悪の入力(W 6 字 + 単位 2 字)は、幅 320 の 2 列では、数字 14px で 1 行に入らない(単位は下の行へ)。短い数字は、これまでの大きさのまま", () => {
    const w = statWidthOf("WWWWWW", "万円");
    const fit = statSizePx({ container: 320, cols: 2, mode: "sp", w, k: NUM_K.web.minimal, num: 40, floor: STAT_FLOOR.sp });
    expect(fit).toBeLessThan(14.5); // 計算上の fit。CSS は max(14px, …) で 14px までにとどめる
    const avail = (320 - 48) / 2 - STAT_PAD - STAT_BORDER - STAT_GAP;
    expect(14 * statBase(w, NUM_K.web.minimal) + STAT_UNIT_MIN * w.unit).toBeGreaterThan(avail);
    const short = statSizePx({ container: 1100, cols: 4, mode: "pc", w: statWidthOf("1,200", "件"), k: NUM_K.web.minimal, num: 56, floor: STAT_FLOOR.pc });
    expect(short).toBeGreaterThanOrEqual(36);
  });
});

describe("数字の幅の内訳", () => {
  it("数字は 1・「,」「.」は 0.5・「+」は 1.1・「%」は 1.9(英数字は k の倍数)。全角(漢字・全角数字)は 1em・記号(◯)は SYMBOL_EM(1.2em)。単位は字数", () => {
    expect(statWidthOf("92", "")).toEqual({ latin: 2, wide: 0, unit: 0 });
    expect(statWidthOf("1,200", "件")).toEqual({ latin: 4.5, wide: 0, unit: 1 });
    expect(statWidthOf("98.5", "%")).toEqual({ latin: 3.5, wide: 0, unit: 1 });
    expect(statWidthOf("100+", "")).toEqual({ latin: 4.1, wide: 0, unit: 0 });
    expect(statWidthOf("12%", "")).toEqual({ latin: 3.9, wide: 0, unit: 0 });
    expect(statWidthOf("◯", "")).toEqual({ latin: 0, wide: SYMBOL_EM, unit: 0 });
    expect(statWidthOf("１２万", "")).toEqual({ latin: 0, wide: 3 * WIDE_EM, unit: 0 });
    expect(statWidthOf("◯,◯◯◯", "円")).toEqual({ latin: 0.5, wide: 4.8, unit: 1 });
  });
  it("記号の幅: ふつうの記号(◯・○・●・★)は SYMBOL_EM(1.2em)のまま。実測で広い記号(⬳・⩶・⭐)は SYMBOL_WIDE_EM(1.8em)。範囲の外は 1em", () => {
    for (const ch of ["◯", "○", "●", "★", "☆", "♪", "→", "⇪"]) expect(symbolEm(ch.codePointAt(0)!), ch).toBe(SYMBOL_EM);
    for (const ch of ["⬳", "⩶", "⭐", "⬛", "⌫", "⟶", "☎"]) expect(symbolEm(ch.codePointAt(0)!), ch).toBe(SYMBOL_WIDE_EM);
    for (const ch of ["万", "あ", "A", "１", "！"]) expect(symbolEm(ch.codePointAt(0)!), ch).toBe(WIDE_EM);
    expect(SYMBOL_WIDE_EM).toBeGreaterThan(SYMBOL_EM);
    // 並べた範囲は、小さい順・重ならない・記号の範囲(U+2190〜2BFF)の中
    WIDE_SYMBOLS.forEach(([a, b], i) => {
      expect(a).toBeLessThanOrEqual(b);
      expect(a).toBeGreaterThanOrEqual(0x2190);
      expect(b).toBeLessThanOrEqual(0x2bff);
      if (i) expect(a).toBeGreaterThan(WIDE_SYMBOLS[i - 1][1]);
    });
  });
  it("広い記号は、値(wide)にも単位(unit)にも広く見積もる。ふつうの単位(万円・年間・件)は 1 字 1em のまま", () => {
    expect(statWidthOf("⬳⬳⬳⬳⬳⬳", "年間")).toEqual({ latin: 0, wide: 6 * SYMBOL_WIDE_EM, unit: 2 });
    expect(statWidthOf("123456", "⬳⬳")).toEqual({ latin: 6, wide: 0, unit: 2 * SYMBOL_WIDE_EM });
    expect(statWidthOf("1", "◯")).toEqual({ latin: 1, wide: 0, unit: SYMBOL_EM });
    expect(statWidthOf("1", "万円")).toEqual({ latin: 1, wide: 0, unit: 2 });
    expect(statWidthOf("1", "kg")).toEqual({ latin: 1, wide: 0, unit: 2 });
  });
  it("前後の空白は数えない。空の数字は 0", () => {
    expect(statWidthOf("  8  ", "  ")).toEqual({ latin: 1, wide: 0, unit: 0 });
    expect(statWidthOf("", "")).toEqual({ latin: 0, wide: 0, unit: 0 });
  });
  it("見る項目(statCandidates): 他の項目に「どの値も以下」で負ける項目と、空の数字の項目は捨てる", () => {
    const w = statCandidates([{ value: "2", unit: "" }, { value: "1,200", unit: "件" }, { value: "", unit: "ああああああ" }, { value: "92", unit: "" }]);
    expect(w).toEqual([{ latin: 4.5, wide: 0, unit: 1 }]);
    expect(statCandidates([{ value: " ", unit: "件" }])).toEqual([]);
    expect(statCandidates([])).toEqual([]);
    // 同じ項目は 1 つにまとめる
    expect(statCandidates([{ value: "92", unit: "件" }, { value: "92", unit: "件" }])).toHaveLength(1);
  });
  it("どれが厳しいか分からない項目(単位なしの長い数字と、単位つきの短い数字)は、両方残す。順番を入れ替えても同じ", () => {
    const a = { value: "◯◯◯◯◯◯", unit: "" };
    const b = { value: "◯◯◯◯◯", unit: "年間" };
    expect(statCandidates([a, b])).toHaveLength(2);
    expect(statCandidates([b, a])).toEqual(statCandidates([a, b]));
  });
  it("5 つ以上残るときは、後ろをまとめた 1 つ(各値の最大)にする。まとめた項目は、元のどれより厳しい", () => {
    const items = [
      { value: "12345", unit: "" },
      { value: "1234", unit: "年" },
      { value: "123", unit: "年間" },
      { value: "◯◯◯◯◯", unit: "" },
      { value: "◯◯◯◯", unit: "年" },
      { value: "◯◯◯", unit: "年間" },
    ];
    const all = items.map((i) => statWidthOf(i.value, i.unit));
    const cands = statCandidates(items);
    expect(cands).toHaveLength(STAT_SLOTS);
    // どの項目の fit も、見る項目の fit の最小値以上(= 見る項目の最小値は安全側)
    for (const k of [0.46, 0.55, 0.7]) for (const avail of [60, 100, 140, 200, 400]) {
      const strict = Math.min(...cands.map((c) => statFitOf(c, avail, k)));
      for (const x of all) expect(strict, `k=${k} A=${avail}`).toBeLessThanOrEqual(statFitOf(x, avail, k) + 1e-9);
    }
  });
  it("見る項目の fit の最小値 = 全項目の fit の最小値(4 項目以下に絞れるとき)。乱数の組み合わせで確かめる", () => {
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
    const pool = ["2", "92", "1,200", "98.5", "12,345", "◯◯◯◯◯◯", "◯◯◯◯◯", "◯,◯◯◯", "+99.9%", "¥8,888"];
    const units = ["", "件", "年間", "%", "万円", "ヶ月"];
    for (let t = 0; t < 400; t++) {
      const items = Array.from({ length: 2 + rnd(7) }, () => ({ value: pool[rnd(pool.length)], unit: units[rnd(units.length)] }));
      const all = items.map((i) => statWidthOf(i.value, i.unit));
      const cands = statCandidates(items);
      for (const k of [0.46, 0.6, 0.69]) for (const avail of [50, 100, 180, 300]) {
        const truth = Math.min(...all.map((x) => statFitOf(x, avail, k)));
        const seen = Math.min(...cands.map((c) => statFitOf(c, avail, k)));
        expect(seen).toBeLessThanOrEqual(truth + 1e-9); // 安全側(大きくなりすぎない)
        if (cands.length < STAT_SLOTS || all.length <= STAT_SLOTS) expect(seen).toBeCloseTo(truth, 6); // まとめていないときは、ぴったり同じ
      }
    }
  });
  it("CSS に渡す値: 1 つ目は無印、2 つ目以降は -2・-3・-4(空のときは 1 字ぶんの既定)", () => {
    expect(statVars([{ value: "◯,◯◯◯", unit: "円" }])).toEqual({ "--lp-stat-latin": 0.5, "--lp-stat-wide": 4.8, "--lp-stat-unit": 1 });
    expect(statVars([{ value: "123456", unit: "万円" }])).toEqual({ "--lp-stat-latin": 6, "--lp-stat-wide": 0, "--lp-stat-unit": 2 });
    expect(statVars([])).toEqual({ "--lp-stat-latin": 1, "--lp-stat-wide": 0, "--lp-stat-unit": 0 });
    const two = statVars([{ value: "◯◯◯◯◯◯", unit: "" }, { value: "◯◯◯◯◯", unit: "年間" }]);
    expect(Object.keys(two).sort()).toEqual(["--lp-stat-latin", "--lp-stat-latin-2", "--lp-stat-unit", "--lp-stat-unit-2", "--lp-stat-wide", "--lp-stat-wide-2"]);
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
          const column = frame / cols - STAT_PAD - STAT_BORDER;
          const need = statBase(width, K) * px + width.unit * Math.max(STAT_UNIT_MIN, STAT_UNIT_RATIO * px) + (u ? STAT_GAP : 0);
          expect(need, `${container} ${mode} ${cols} ${v}${u}`).toBeLessThanOrEqual(column + 1e-6);
        }
      }
    }
  });
  it("単位の長さが違う項目が混ざるとき: 全項目の fit の最小値。単位なしの長い数字だけで決めない(幅 320・2 個)", () => {
    const a = statWidthOf("◯◯◯◯◯◯", "");
    const b = statWidthOf("◯◯◯◯◯", "年間");
    const both = statSizePx({ ...base, container: 320, cols: 2, mode: "sp", w: [a, b] });
    expect(both).toBeLessThan(statSizePx({ ...base, container: 320, cols: 2, mode: "sp", w: a }));
    expect(both).toBeCloseTo(statSizePx({ ...base, container: 320, cols: 2, mode: "sp", w: b }), 6);
    // 逆の並びでも同じ
    expect(statSizePx({ ...base, container: 320, cols: 2, mode: "sp", w: [b, a] })).toBe(both);
    // 実際に収まる: 数字 + 単位(max(12px, 0.4 倍)× 字数)が、列の中身の幅(136 − 32 = 104px。縦の細線 1px があるので実質 103px)以内(間隔 4px は、その幅の中に入る)
    for (const x of [a, b]) expect(statBase(x, K) * both + x.unit * Math.max(STAT_UNIT_MIN, STAT_UNIT_RATIO * both) + (x.unit ? STAT_GAP : 0)).toBeLessThanOrEqual(103 + 1e-6);
  });
  it("1 つだけのとき: 単位の下限は 20px で見込む", () => {
    const width = w("123456", "万円");
    for (const container of [320, 390, 1100]) {
      const px = statSizePx({ container, cols: 1, mode: container >= 768 ? "pc" : "sp", w: width, k: K, num: 88, floor: 36, single: true });
      const frame = (container >= 768 ? Math.min(container, 1024) - 96 : container - 48) - STAT_PAD - STAT_BORDER;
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
