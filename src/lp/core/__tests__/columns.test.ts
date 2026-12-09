// 項目の数で変わる列数(core/columns.ts)の表。P6b のデザイナーの F1: 流れ(横・写真つき)の 5・6 個は 3 列(5 = 3+2、6 = 3+3。余りは左寄せのまま)
import { describe, expect, it } from "vitest";
import { flowCols } from "../columns";

describe("flowCols(流れ。横・写真つき)", () => {
  // n: 個数 → [横 wide, 写真 wide, 横 narrow(枠 768〜895), 写真 narrow]
  const TABLE: Record<number, [number, number, number, number]> = {
    1: [1, 1, 1, 1],
    2: [2, 2, 2, 2],
    3: [3, 3, 3, 3],
    4: [4, 2, 2, 2], // 4 個: 横は 4 列、写真つきは 2×2(いまのまま)
    5: [3, 3, 3, 3], // 5 = 3+2
    6: [3, 3, 3, 3], // 6 = 3+3
    7: [4, 4, 2, 2], // 7 個以上は 4 列(枠が狭いと 2 列)
    8: [4, 4, 2, 2],
  };
  it.each(Object.entries(TABLE))("%s 個", (n, [hw, pw, hn, pn]) => {
    expect(flowCols(Number(n), false, true)).toBe(hw);
    expect(flowCols(Number(n), true, true)).toBe(pw);
    expect(flowCols(Number(n), false, false)).toBe(hn);
    expect(flowCols(Number(n), true, false)).toBe(pn);
  });
});
