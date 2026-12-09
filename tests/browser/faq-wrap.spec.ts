// よくある質問の問い: 最後の行に「か？」(2 字以下)だけが残らない(P6b 2 回目 B-3)。
// 新方式の問い(lp-faq-q)は text-wrap: balance + word-break: auto-phrase。「すべて表示」「開いて読む」の両方 × 幅 320・390 × 5 スタイル。
// Q の印の位置(列の左端・問いの 1 行目の高さ)は変わらない
// 同じ折り返しの隙間が出うる他の文字(口コミの見出し・お知らせの題)は、測って報告だけする(直すのは問いだけ)
import type { Page } from "@playwright/test";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { expect, resetPage, test } from "./fixtures";
import { install, preview, sec } from "./rhythm-docs";

const THEME = (style: string) => ({ style, color: { kind: "style" }, density: "normal", font: "style" });
const QUESTIONS = [
  "はじめてでも大丈夫ですか？",
  "予約や問い合わせはどうすればよいですか？",
  "駐車場はありますか？",
  "キャンセルや日程の変更はできますか？",
  "支払いにクレジットカードや電子マネーは使えますか？",
  "お子さま連れやご年配の方でも、安心して利用できますか？",
  "当日の予約や急なご相談にも対応してもらえますか？",
  "初めて利用する場合、事前に準備しておくものはありますか？",
  "土日や祝日の夜遅い時間でも、ご予約はできますか？",
  "料金は事前に教えてもらえますか？",
  "ペットを連れて入ってもよろしいですか？",
  "ご予約の変更やキャンセルは、いつまでに連絡すればよいですか？",
  "アレルギーがあっても大丈夫ですか？",
  "一度に何名様まで予約できますか？",
];
const items = () => QUESTIONS.map((q) => ({ q, a: "はい、承ります。" }));

/** 各質問の最後の行の字数(Range で 1 字ずつの位置を読む)と、Q の印の位置 */
async function measure(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-lp-root] .lp-faq-q")].map((box) => {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const tops: number[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n as Text;
        for (let i = 0; i < t.length; i++) {
          const r = document.createRange();
          r.setStart(t, i);
          r.setEnd(t, i + 1);
          const rect = r.getClientRects()[0];
          if (rect && rect.width > 0) tops.push(Math.round(rect.top));
        }
      }
      const last = tops[tops.length - 1];
      const row = box.parentElement!; // 印と問いを並べる行
      const mark = row.firstElementChild as HTMLElement;
      const mr = mark.getBoundingClientRect();
      const br = box.getBoundingClientRect();
      return {
        text: box.textContent ?? "",
        lines: new Set(tops).size,
        lastChars: tops.filter((t) => t === last).length,
        markLeft: mr.left - row.getBoundingClientRect().left,
        markDy: mr.top - br.top,
        wrap: getComputedStyle(box).textWrapStyle,
        brk: getComputedStyle(box).wordBreak,
      };
    }),
  );
}

test.describe("よくある質問の問い: 最後の行が「か？」だけにならない(新方式)", () => {
  for (const variant of ["list", "accordion"] as const) {
    test(`${variant === "list" ? "すべて表示" : "開いて読む"}: 幅 320・390 × 5 スタイル × 質問 ${QUESTIONS.length} 通り(既定の 2 問も含む)`, async ({ page }) => {
      test.setTimeout(120_000);
      await resetPage("styleAll");
      for (const style of LP_STYLE_IDS) {
        await install("styleAll", [sec("hero", "h", "center"), sec("faq", "f", variant, { items: items() }), sec("faq", "g", variant)], THEME(style));
        for (const width of [320, 390]) {
          await preview(page, "styleAll", width);
          const rows = await measure(page);
          expect(rows.length, `${style} ${width}: 質問の数`).toBe(QUESTIONS.length + 2);
          for (const r of rows) {
            const tag = `${style} ${width}px 「${r.text}」`;
            if (r.lines >= 2) expect(r.lastChars, `${tag}: 最後の行は 3 字以上(${r.lines} 行)`).toBeGreaterThanOrEqual(3);
            expect(r.wrap, `${tag}: balance`).toBe("balance");
            expect(r.brk, `${tag}: 文節で折る`).toBe("auto-phrase");
            expect(r.markLeft, `${tag}: Q の印は列の左端`).toBeCloseTo(0, 0);
            expect(r.markDy, `${tag}: Q の印は 1 行目の高さ(上へずれない)`).toBeGreaterThanOrEqual(0);
            expect(r.markDy, `${tag}: Q の印は 1 行目の高さ`).toBeLessThanOrEqual(4);
          }
        }
      }
    });
  }

  test("従来方式(スタイルなし)の問いには、折り返しの指定を付けない(これまでの表示のまま)", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), sec("faq", "f", "list", { items: items() })], { style: undefined, font: "sans" });
    await preview(page, "styleAll", 390);
    expect(await page.locator(".lp-faq-q").count()).toBe(0);
  });
});
