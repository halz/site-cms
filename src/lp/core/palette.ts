// 配色・書体の値(従来の 5 配色・2 書体)。スタイルの仕組み(style.ts)からも読むので、doc.ts とは別のファイルに置く(doc.ts が同じ名前で再び出す)。
// 純粋なデータだけ。従来方式のページは、ここの値をそのまま使う(補正しない = 見た目を変えない)

export type LpPalette = {
  label: string;
  bg: string; // ページの地の色
  surface: string; // カード・帯の色
  fg: string; // 本文
  muted: string; // 補足の文字
  line: string; // 区切り線
  accent: string; // ボタン・強調
  accentFg: string; // ボタンの文字
};

export const LP_PALETTES = {
  linen: { label: "リネン（生成り × こげ茶）", bg: "#faf7f2", surface: "#f1ebe1", fg: "#2b2622", muted: "#756b61", line: "#e2d9cc", accent: "#6b4f3a", accentFg: "#ffffff" },
  mono: { label: "モノトーン（白 × 黒）", bg: "#ffffff", surface: "#f4f4f3", fg: "#161616", muted: "#6b6b6b", line: "#e4e4e2", accent: "#161616", accentFg: "#ffffff" },
  sage: { label: "セージ（淡い緑）", bg: "#f6f8f4", surface: "#e8eee4", fg: "#232a24", muted: "#627064", line: "#d6dfd2", accent: "#4d6b53", accentFg: "#ffffff" },
  rose: { label: "ローズ（ピンクベージュ）", bg: "#fbf6f4", surface: "#f4e8e4", fg: "#2e2424", muted: "#7c6765", line: "#ead8d3", accent: "#a8625f", accentFg: "#ffffff" },
  navy: { label: "ネイビー（白 × 紺）", bg: "#fbfcfd", surface: "#eef1f5", fg: "#162033", muted: "#5d6880", line: "#dbe1ea", accent: "#1f3a68", accentFg: "#ffffff" },
} as const satisfies Record<string, LpPalette>;

export type LpPaletteId = keyof typeof LP_PALETTES;
export const LP_PALETTE_IDS = Object.keys(LP_PALETTES) as LpPaletteId[];

export const LP_FONTS = {
  sans: { label: "ゴシック体", stack: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic UI", Meiryo, system-ui, sans-serif' },
  serif: { label: "明朝体", stack: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "MS PMincho", serif' },
} as const;
export type LpDeviceFontId = keyof typeof LP_FONTS;

