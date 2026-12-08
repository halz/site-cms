// style-reference.json を作る(design/reference の参考実装 color.mjs・styles.mjs・css.mjs で期待値を計算する)。アプリのコードではない。
// 使い方: node gen-style-reference.mjs <design/reference のフォルダー> <出力する JSON>
//   例: node gen-style-reference.mjs /path/to/site-cms/design/reference src/lp/core/__tests__/fixtures/style-reference.json
// 参考実装の値が変わったとき(デザイン仕様の更新)だけ、作り直してテストの差を確かめる
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";

const dir = resolve(process.argv[2]);
const load = (f) => import(pathToFileURL(join(dir, f)).href);
const { STYLES, PALETTES } = await load("styles.mjs");
const { finalizePalette, paletteFromBrand, checkPalette } = await load("color.mjs");
const { tokenVars } = await load("css.mjs");

const spec10 = ["#e53935", "#ffd400", "#f8bbd0", "#000000", "#9e9e9e", "#3b82f6", "#2e7d32", "#fb8c00", "#81d4fa", "#7e57c2"];
const extra = ["#ffffff", "#fefefe", "#010101", "#ffff00", "#00ffff", "#ff00ff", "#ff0000", "#00ff00", "#0000ff", "#808080", "#f0f8ff", "#fffff0", "#111111", "#eeeeee", "#c0c0c0", "#444444", "#ff69b4", "#8b4513", "#ffe4b5", "#00008b", "#556b2f", "#ffdab9", "#7fffd4", "#dc143c", "#1a1a2e", "#fafafa", "#0a0a0a", "#f5f5dc", "#ffa500", "#6a0dad"];
const out = { _note: "design/reference(color.mjs・styles.mjs・css.mjs)で作った期待値。作り方は gen-style-reference.mjs の先頭", palettes: {}, brand: {}, tokens: {} };
for (const [k, p] of Object.entries(PALETTES)) out.palettes[k] = { raw: p, final: finalizePalette(p), rawFails: checkPalette({ ...p, accentText: p.accent, accentSoft: null }) };
for (const [sid, s] of Object.entries(STYLES)) {
  const base = finalizePalette(PALETTES[s.palette]);
  out.brand[sid] = {};
  for (const hex of [...spec10, ...extra]) out.brand[sid][hex] = paletteFromBrand(hex, base, s.tint);
  out.tokens[sid] = {};
  for (const d of ["tight", "normal", "airy"]) {
    for (const brand of [null, "#e53935", "#ffd400"]) {
      const v = tokenVars(sid, { density: d, brand });
      out.tokens[sid][`${d}|${brand ?? "-"}`] = Object.fromEntries(v.split(";").map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; }));
    }
  }
}
writeFileSync(process.argv[3], JSON.stringify(out));
console.log("ok", Object.keys(out.brand.minimal).length);
