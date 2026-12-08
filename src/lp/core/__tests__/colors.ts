// 配色のテストが使う「お店の色」の一覧(純関数のテストと、本物の Chromium で描いて確かめるテストで同じ一覧を使う)。
// 仕様の 10 色(design/design-spec.md の見本の色)と、極端な色(真っ白・真っ黒・黄・シアン・灰など)。
import { LP_PRESET_IDS, type LpColor } from "../style";

export const SPEC_10 = ["#e53935", "#ffd400", "#f8bbd0", "#000000", "#9e9e9e", "#3b82f6", "#2e7d32", "#fb8c00", "#81d4fa", "#7e57c2"];
export const EXTREMES = ["#ffffff", "#fefefe", "#fafafa", "#f5f5dc", "#fffff0", "#ffff00", "#00ffff", "#000000", "#010101", "#0a0a0a", "#111111", "#808080", "#c0c0c0", "#eeeeee", "#444444", "#ff00ff", "#00ff00", "#0000ff", "#ff0000", "#8b4513", "#1a1a2e"];

/** 色の決め方の全部: スタイルの標準色 1 + プリセット 8 + お店の色(SPEC_10 + EXTREMES = 31)= 40 通り */
export const ALL_COLORS: LpColor[] = [{ kind: "style" }, ...LP_PRESET_IDS.map((id) => ({ kind: "preset" as const, id })), ...[...SPEC_10, ...EXTREMES].map((hex) => ({ kind: "brand" as const, hex }))];
