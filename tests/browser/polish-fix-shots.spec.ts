// P8 の前の修正(PR #23 の直し)の確認用の画像。POLISH_FIX_SHOTS にフォルダーを渡したときだけ書き出す(普通の実行では、全部スキップ)。
//  F8 札の行(白・灰のお店 × 5 スタイル × 幅 390・1100)  F11 空欄の案内(5 種類の地 × 5 スタイル × お店の色)  F13 消えたリンク(濃い帯・灰/橙の強調色の帯)
//  F1 stats の最悪の入力  F6 表の見出し  F10 札の列(幅 390)  F4 年表(縦)の年と、従来方式の年表
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { DEFAULT_LP_THEME } from "@/lp/core/doc";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { openEditor, resetPage, test } from "./fixtures";
import { FREEZE, PIXEL, THEME } from "./industry-docs";
import { timelineSec, workItem, worksSec } from "./industry-b-docs";
import { install, preview, sec } from "./rhythm-docs";

const SHOTS = process.env.POLISH_FIX_SHOTS;
test.skip(!SHOTS, "確認用の画像は POLISH_FIX_SHOTS があるときだけ");
test.describe.configure({ mode: "serial" });

const WHITE = { kind: "brand", hex: "#ffffff" } as const;
const GRAY = { kind: "brand", hex: "#808080" } as const;
const ORANGE = { kind: "brand", hex: "#fb8c00" } as const;
const NAVY = { kind: "brand", hex: "#1f3a68" } as const;
const out = (name: string) => {
  mkdirSync(SHOTS!, { recursive: true });
  return `${SHOTS}/${name}.png`;
};
const freeze = (page: Page) => page.addStyleTag({ content: FREEZE });

// ---- 1. F8 ----
for (const [cname, color] of [["white", WHITE], ["gray", GRAY]] as const) {
  for (const style of LP_STYLE_IDS) {
    for (const width of [390, 1100]) {
      test(`F8 ${cname} ${style} ${width}`, async ({ page }) => {
        await resetPage("styleAll");
        await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "wg")], THEME(style, color));
        await preview(page, "styleAll", width);
        await freeze(page);
        await page.locator(".lp-wf-in + label").nth(1).click();
        await page.locator(".lp-wf").first().screenshot({ path: out(`F8-chip-row-${cname}-${style}-w${width}-after`) });
      });
    }
  }
}

// ---- 2. F11 ----
const F11_COLORS = [["gray", GRAY], ["orange", ORANGE], ["navy", NAVY], ["white", WHITE]] as const;
for (const style of LP_STYLE_IDS) {
  for (const [cname, color] of F11_COLORS) {
    test(`F11 ${style} ${cname}`, async ({ page }) => {
      await page.setViewportSize({ width: 1100, height: 900 });
      await resetPage("style");
      const empty = { heading: "", body: "", eyebrow: "" };
      const btn = { kind: "url", label: "", url: "" };
      await install("style", [
        sec("hero", "h", "photo", { eyebrow: "", title: "", lead: "", button: btn, image: PIXEL }),
        sec("concept", "c1", "center", empty), sec("concept", "c2", "center", empty), sec("concept", "c3", "center", empty),
        sec("cta", "b", "band", { ...empty, button: btn }), sec("stats", "n", "band", { heading: "", eyebrow: "", items: [{ value: "1", unit: "年", label: "営業", caption: "" }] }),
        sec("cta", "s", "split", { ...empty, button: btn }),
      ], THEME(style, color));
      await openEditor(page, "style");
      const grounds = (await page.evaluate(`(() => {
        const inv = document.querySelector("[data-lp-root]")?.getAttribute("data-lp-accent-band") === "inv";
        const r = {};
        for (const id of ["h", "c1", "c2", "c3", "b", "n", "s"]) {
          const el = document.querySelector('[data-section-id="' + id + '"]'); if (!el) continue;
          const s = el.matches('[class*="bg-(--lp-accent)"]') ? el : el.querySelector('section[class*="bg-(--lp-accent)"]') || el.closest('section[class*="bg-(--lp-accent)"]');
          const g = id === "h" ? "photo-veil" : s ? (inv ? "inverse-band" : "accent-band") : el.querySelector('[data-lp-band="b"]') || el.closest('[data-lp-band="b"]') || el.matches('[data-lp-band="b"]') ? "surface" : "normal";
          if (!(g in r)) r[g] = id;
        }
        return r;
      })()`)) as Record<string, string>;
      for (const [g, id] of Object.entries(grounds)) {
        await page.locator(`[data-section-id="${id}"]`).screenshot({ path: out(`F11-placeholder-${g}-${style}-${cname}-after`) });
      }
    });
  }
}

// ---- 3. F13 ----
const DEAD = `[生きている](page:3)と[消えた](page:999)です`;
for (const [cname, color] of [["navy-dark-band", NAVY], ["gray-accent-band", GRAY], ["orange-accent-band", ORANGE]] as const) {
  for (const style of ["natural", "pop"] as const) {
    test(`F13 ${cname} ${style}`, async ({ page }) => {
      await page.setViewportSize({ width: 1100, height: 900 });
      await resetPage("rich");
      await install("rich", [sec("hero", "h", "center"), sec("concept", "c1", "center", { heading: "見出し", body: DEAD }), sec("cta", "b", "band", { heading: "ご予約", body: DEAD })], THEME(style, color));
      await openEditor(page, "rich");
      await page.locator('[data-section-id="b"]').screenshot({ path: out(`F13-dead-link-${cname}-${style}-after`) });
      await page.locator('[data-section-id="c1"]').screenshot({ path: out(`F13-dead-link-light-ground-${cname}-${style}-after`) });
    });
  }
}

// ---- 4. F1 ----
const statsSec = (id: string, n: number, value: string, unit: string) => sec("stats", id, "row", { items: Array.from({ length: n }, (_, i) => ({ value, unit, label: `ラベル ${i + 1}`, caption: "" })) });
const F1_SECS = [statsSec("a", 5, "12", "年"), statsSec("b", 2, "1,280", "件"), statsSec("c", 5, "MMMMMM", "万円"), statsSec("d", 2, "WWWWWW", "ヶ月"), statsSec("e", 5, "◯◯◯◯◯◯", "万円"), statsSec("f", 2, "😀😀😀😀😀😀", "万円"), statsSec("g", 5, "⬳⬳⬳⬳⬳⬳", "万円"), statsSec("i", 2, "⬳⬳⬳⬳⬳⬳", "万円")];
for (const [width, styles] of [[390, LP_STYLE_IDS], [1100, ["pop", "minimal", "classic", "bold"]]] as const) {
  for (const style of styles) {
    test(`F1 ${style} ${width}`, async ({ page }) => {
      await resetPage("styleAll");
      await install("styleAll", F1_SECS, THEME(style));
      await preview(page, "styleAll", width);
      await freeze(page);
      await page.screenshot({ path: out(`F1-stats-${style}-w${width}-after`), fullPage: true });
    });
  }
}
for (const style of LP_STYLE_IDS) {
  test(`F1 ⬳ ${style} 320`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [statsSec("g", 5, "⬳⬳⬳⬳⬳⬳", "万円"), statsSec("i", 2, "⬳⬳⬳⬳⬳⬳", "万円")], THEME(style));
    await preview(page, "styleAll", 320);
    await freeze(page);
    await page.screenshot({ path: out(`F1-stats-six-glyph-${style}-w320-after`), fullPage: true });
  });
}

// ---- 5. F6 ----
for (const style of ["natural", "minimal", "pop"] as const) {
  test(`F6 ${style}`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("table", 9, "wt")], THEME(style));
    await preview(page, "styleAll", 1100);
    await freeze(page);
    await page.locator(".lp-ind-wthead").first().scrollIntoViewIfNeeded();
    await page.evaluate(() => { const t = document.querySelector(".lp-ind-wthead")!.getBoundingClientRect().top; window.scrollBy(0, t - 200); });
    await page.screenshot({ path: out(`F6-works-table-header-${style}-w1100-after`) });
  });
}

// ---- 6. F10 ----
const tagName = (i: number, key: "A" | "B") => `${key === "A" ? "業種" : "種類"}${i + 1}の名前`;
const manyTags = () => Array.from({ length: 16 }, (_, i) => ({ ...workItem(i), tagA: tagName(i % 8, "A"), tagB: tagName(i % 8, "B") }));
for (const style of LP_STYLE_IDS) {
  test(`F10 ${style}`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "wg", { items: manyTags() })], THEME(style));
    await preview(page, "styleAll", 390);
    await freeze(page);
    await page.locator(".lp-wf").first().screenshot({ path: out(`F10-chip-row-${style}-w390-after`) });
  });
}

// ---- 7. F4 ----
const timeline = (page: Page) => page.locator("section").filter({ hasText: "T-timeline-vertical" }).first();
for (const style of LP_STYLE_IDS) {
  test(`F4 ${style}`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), timelineSec("vertical", 6)], THEME(style));
    await preview(page, "styleAll", 1100);
    await freeze(page);
    await timeline(page).screenshot({ path: out(`F4-timeline-vertical-${style}-w1100-after`) });
  });
}
test("F4 従来方式の年表", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), timelineSec("vertical", 6)], { ...DEFAULT_LP_THEME, style: undefined, color: undefined, density: undefined });
  await preview(page, "styleAll", 1100);
  await freeze(page);
  await timeline(page).screenshot({ path: out(`F4-timeline-vertical-legacy-w1100-${process.env.POLISH_FIX_TAG ?? "after"}`) });
});
