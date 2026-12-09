// 「数字で見る」: 数字と単位は 1 行に収まる(P6b 2 回目 B-1・B-7)。
//  ・いちばん長い入力(数字 6 字 + 単位 2 字)× 2〜5 個 × 幅 320・390・1100・1920 × 5 スタイル × 書体 3 通り(スタイルの書体・端末のゴシック・端末の明朝):
//    はみ出さない・単位が 2 行目に落ちない(単位の中心が数字の行の中にある)。単位は 12px(1 つだけは 20px)より小さくならない
//  ・数字の長さがまちまち(2・1,200・98.5・12,345)なときは、セクション全体で 1 つの大きさ(いちばん広い数字で決める)
// 測った大きさは、STAT_STRICT_OUT(ファイルの名前)があれば JSON で書き出す(PR の表に使う)
import { writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { expect, resetPage, test } from "./fixtures";
import { install, preview, sec } from "./rhythm-docs";

const THEME = (style: string, font: string) => ({ style, color: { kind: "style" }, density: "normal", font });
const WIDTHS = [320, 390, 1100, 1920] as const;
const FONTS = ["style", "sans", "serif"] as const;
const NS = [2, 3, 4, 5] as const;
const items = (n: number, v: string, unit: string) => Array.from({ length: n }, (_, i) => ({ value: v, unit, label: `ラベル ${i + 1}`, caption: "" }));

type Row = { n: number; px: number; unitPx: number; over: number; unitInLine: boolean; sameSize: boolean };
/** どの「数字で見る」も、(セクションの項目数 n・数字の大きさ・単位の大きさ・はみ出し量・単位が数字と同じ行か)を読む */
async function measure(page: Page): Promise<Row[]> {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")]
      .filter((s) => s.querySelector(".lp-stat"))
      .map((s) => {
        const lis = [...s.querySelectorAll<HTMLElement>("li")];
        let over = -Infinity;
        let unitInLine = true;
        let unitPx = Infinity;
        const sizes = new Set<number>();
        for (const li of lis) {
          const p = li.querySelector<HTMLElement>(".lp-stat")!;
          const [v, u] = [p.children[0].getBoundingClientRect(), p.children[1].getBoundingClientRect()];
          const lr = li.getBoundingClientRect();
          over = Math.max(over, Math.max(v.right, u.right) - lr.right, lr.left - Math.min(v.left, u.left), p.scrollWidth - p.clientWidth);
          // 単位の中心が、数字の上端と下端の間(同じ行)にある。2 行目に落ちると、数字の下端より下になる
          const mid = u.top + u.height / 2;
          if (!(mid > v.top && mid < v.bottom && u.left >= v.right - 0.5)) unitInLine = false;
          unitPx = Math.min(unitPx, parseFloat(getComputedStyle(p.children[1]).fontSize));
          sizes.add(Math.round(parseFloat(getComputedStyle(p).fontSize) * 100) / 100);
        }
        return { n: lis.length, px: parseFloat(getComputedStyle(lis[0].querySelector(".lp-stat")!).fontSize), unitPx, over, unitInLine, sameSize: sizes.size === 1 };
      }),
  );
}

// 入力の上限: 数字は 6 字まで・単位は 2 字まで(stats の def)。幅がいちばん広くなる組み合わせ
const WORST: { name: string; v: string; unit: string }[] = [
  { name: "全角 6 字 + 単位 2 字", v: "◯◯◯◯◯◯", unit: "万円" },
  { name: "数字 5 字 + カンマ + 単位 2 字", v: "12,345", unit: "ヶ月" },
  { name: "%・+ を含む 6 字 + 単位 2 字", v: "+99.9%", unit: "kg" },
];

const strict: Record<string, number> = {};
test.afterAll(() => {
  if (process.env.STAT_STRICT_OUT && Object.keys(strict).length) writeFileSync(process.env.STAT_STRICT_OUT, JSON.stringify(strict, null, 1));
});

test.describe("「数字で見る」: 数字と単位は 1 行・はみ出さない", () => {
  for (const font of FONTS) {
    test(`いちばん長い入力 × 2〜5 個 × 幅 4 通り × 5 スタイル(書体: ${font})`, async ({ page }) => {
      test.setTimeout(540_000);
      await resetPage("styleAll");
      for (const style of LP_STYLE_IDS) {
        for (const w of WORST) {
          await install("styleAll", [sec("hero", "h", "center"), ...NS.map((n) => sec("stats", `s${n}`, "row", { heading: `${n} 個`, items: items(n, w.v, w.unit) }))], THEME(style, font));
          for (const width of WIDTHS) {
            await preview(page, "styleAll", width);
            const rows = await measure(page);
            expect(rows.length, `${style} ${font} ${width} ${w.name}: 4 つのセクション`).toBe(NS.length);
            for (const r of rows) {
              const tag = `${style} ${font} ${width}px ${w.name} ${r.n} 個`;
              expect(r.over, `${tag}: はみ出さない`).toBeLessThanOrEqual(0.5);
              expect(r.unitInLine, `${tag}: 単位が数字と同じ行(2 行目に落ちない)`).toBe(true);
              expect(r.unitPx, `${tag}: 単位は 12px 以上`).toBeGreaterThanOrEqual(11.99);
              expect(r.sameSize, `${tag}: どの項目も同じ大きさ`).toBe(true);
              const key = `${style} | ${font} | ${width} | ${w.name} | ${r.n} 個`;
              strict[key] = Math.round(r.px * 10) / 10;
            }
            const page0 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(page0, `${style} ${font} ${width} ${w.name}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
          }
        }
      }
    });
  }

  test("1 つだけのとき(数字 6 字 + 単位 2 字): 1 行・はみ出さない・単位は 20px 以上", async ({ page }) => {
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      for (const font of FONTS) {
        await install("styleAll", [sec("hero", "h", "center"), sec("stats", "s1", "row", { items: items(1, "◯◯◯◯◯◯", "万円") })], THEME(style, font));
        for (const width of WIDTHS) {
          await preview(page, "styleAll", width);
          const [r] = await measure(page);
          const tag = `${style} ${font} ${width}px 1 個`;
          expect(r.over, `${tag}: はみ出さない`).toBeLessThanOrEqual(0.5);
          expect(r.unitInLine, `${tag}: 単位が数字と同じ行`).toBe(true);
          expect(r.unitPx, `${tag}: 単位は 20px 以上`).toBeGreaterThanOrEqual(19.99);
          strict[`${style} | ${font} | ${width} | 1 個`] = Math.round(r.px * 10) / 10;
        }
      }
    }
  });
});

test.describe("数字の長さがまちまち(2・1,200・98.5・12,345)なとき", () => {
  const MIXED = [
    { value: "2", unit: "件", label: "ラベル 1", caption: "" },
    { value: "1,200", unit: "件", label: "ラベル 2", caption: "" },
    { value: "98.5", unit: "%", label: "ラベル 3", caption: "" },
    { value: "12,345", unit: "人", label: "ラベル 4", caption: "" },
  ];
  const mixedSizes: Record<string, number> = {};
  test.afterAll(() => {
    if (process.env.STAT_MIXED_OUT && Object.keys(mixedSizes).length) writeFileSync(process.env.STAT_MIXED_OUT, JSON.stringify(mixedSizes, null, 1));
  });

  test("1 つのセクションの中は、全部同じ大きさ(いちばん広い数字で決まる)。1 行・はみ出さない", async ({ page }) => {
    test.setTimeout(240_000);
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      await install("styleAll", [sec("hero", "h", "center"), sec("stats", "m4", "row", { items: MIXED }), sec("stats", "m3", "row", { items: MIXED.slice(0, 3) })], THEME(style, "style"));
      for (const width of [390, 1100]) {
        await preview(page, "styleAll", width);
        const rows = await measure(page);
        for (const r of rows) {
          const tag = `${style} ${width}px ${r.n} 個`;
          expect(r.sameSize, `${tag}: 全部同じ大きさ`).toBe(true);
          expect(r.over, `${tag}: はみ出さない`).toBeLessThanOrEqual(0.5);
          expect(r.unitInLine, `${tag}: 単位が数字と同じ行`).toBe(true);
          mixedSizes[`${style} | ${width} | ${r.n} 個`] = Math.round(r.px * 10) / 10;
        }
      }
    }
  });

  // PR の証拠画像: 4 列の並び(5 スタイル × 幅 390・1100)。STAT_IMG_DIR があるときだけ撮る
  test("4 列の画像(5 スタイル × 幅 390・1100)", async ({ page }) => {
    const dir = process.env.STAT_IMG_DIR;
    test.skip(!dir, "STAT_IMG_DIR を指定したときだけ撮る");
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      await install("styleAll", [sec("hero", "h", "center"), sec("stats", "m4", "row", { heading: "数字で見る", items: MIXED })], THEME(style, "style"));
      for (const width of [390, 1100]) {
        await preview(page, "styleAll", width);
        await page.evaluate(() => document.fonts.ready);
        await page.locator("[data-lp-root] [data-lp-k~='sec']").filter({ has: page.locator(".lp-stat") }).first().screenshot({ path: `${dir}/stats-4col-${style}-${width}.png`, animations: "disabled" });
      }
    }
  });
});
