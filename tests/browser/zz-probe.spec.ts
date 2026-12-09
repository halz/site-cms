import { writeFileSync } from "node:fs";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { resetPage, test } from "./fixtures";
import { install, preview, sec } from "./rhythm-docs";
const THEME = (style: string, font: string) => ({ style, color: { kind: "style" }, density: "normal", font });
test("probe", async ({ page }) => {
  test.setTimeout(300_000);
  await resetPage("styleAll");
  const max: Record<number, number> = {};
  const byCombo: Record<string, number> = {};
  for (const style of LP_STYLE_IDS) for (const font of ["style", "sans", "serif"]) {
    await install("styleAll", [sec("hero", "h", "center"), sec("stats", "s1", "row", { items: [{ value: "12", unit: "年", label: "a", caption: "" }, { value: "12", unit: "年", label: "b", caption: "" }] })], THEME(style, font));
    await preview(page, "styleAll", 390);
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => {
      const p = document.querySelector<HTMLElement>("[data-lp-root] .lp-stat")!;
      const out: Record<number, number> = {};
      for (const el of [p.children[0], p.children[1]]) {
        const s = getComputedStyle(el);
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.font = `${s.fontStyle} ${s.fontWeight} 100px ${s.fontFamily}`;
        for (let c = 0x2190; c <= 0x2bff; c++) {
          const w = ctx.measureText(String.fromCodePoint(c)).width / 100;
          out[c] = Math.max(out[c] ?? 0, w);
        }
      }
      return out;
    });
    for (const [k, v] of Object.entries(r)) { max[+k] = Math.max(max[+k] ?? 0, v); }
    byCombo[`${style}|${font}`] = Math.max(...Object.values(r));
  }
  const wide = Object.entries(max).filter(([, v]) => v > 1.0).map(([k, v]) => `${(+k).toString(16)}:${v.toFixed(3)}`);
  console.log("PROBE-WIDE " + wide.join(" "));
  console.log("PROBE-COMBO " + JSON.stringify(byCombo));
  if (process.env.PROBE_OUT) writeFileSync(process.env.PROBE_OUT, JSON.stringify({ max, byCombo }));
});
