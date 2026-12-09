// スカスカ防止(後半 = P6b)の後半を、本物の Chromium で確かめる:
//  ・折り返しと 1 行の長さ(text-wrap: balance / pretty・word-break: auto-phrase・--lp-measure)。従来方式には付かない
//  ・「数字で見る」の数字の大きさ: 幅 320・390・1100・1920 × 数字 2・92・100・1,200・98.5・◯・◯◯◯ で、はみ出さない。短い数字は、スタイルの大きさのまま
//  ・強調色の帯が 3 つ以上のときの知らせ(編集画面): 3 つ目を付けた瞬間だけ、そのセクションの設定パネルに出る
// 測った大きさは、STAT_SIZE_OUT(ファイルの名前)があれば JSON で書き出す(PR の表に使う)
import { writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { expect, openEditor, resetPage, test } from "./fixtures";
import { install, preview, sec } from "./rhythm-docs";

const THEME = (style: string, font = "style") => ({ style, color: { kind: "style" }, density: "normal", font });

// ---- 折り返しと 1 行の長さ ----

test.describe("折り返しと 1 行の長さ", () => {
  const page1 = () => [
    sec("hero", "h", "center"),
    sec("concept", "c1", "center", { heading: "とても長い見出しの文章を入れて、二行以上に折り返す確認をします", body: "あ".repeat(260) }),
    sec("reasons", "r1", "cards", { heading: "選ばれる理由", lead: "い".repeat(200), items: Array.from({ length: 3 }, (_, i) => ({ title: `理由 ${i + 1}`, body: "う".repeat(70) })) }),
  ];
  const read = (page: Page) =>
    page.evaluate(() => {
      const root = document.querySelector<HTMLElement>("[data-lp-root]")!;
      const css = (el: Element | null) => {
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { wrap: cs.getPropertyValue("text-wrap-style") || cs.getPropertyValue("text-wrap"), brk: cs.wordBreak, maxW: cs.maxWidth, w: el.getBoundingClientRect().width, fs: parseFloat(cs.fontSize) };
      };
      const h2 = root.querySelector("[data-lp-root] h2");
      const body = root.querySelector(".lp-body");
      const lead = [...root.querySelectorAll(".lp-lead")].find((e) => e.closest("section")?.querySelector("h2")?.textContent === "選ばれる理由") ?? null;
      const card = root.querySelector("section li p");
      return { h2: css(h2), body: css(body), lead: css(lead), card: css(card), overflowX: document.documentElement.scrollWidth - window.innerWidth, supportsPhrase: CSS.supports("word-break", "auto-phrase"), supportsBalance: CSS.supports("text-wrap", "balance"), supportsPretty: CSS.supports("text-wrap", "pretty") };
    });

  test("新方式: 見出しは balance・本文と要約とカードの文章は pretty・文節で折る。本文・要約の 1 行は 40em まで", async ({ page }) => {
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      await install("styleAll", page1(), THEME(style));
      for (const width of [390, 1100]) {
        await preview(page, "styleAll", width);
        const r = await read(page);
        if (r.supportsBalance) expect(r.h2?.wrap, `${style} ${width}: 見出し`).toBe("balance");
        if (r.supportsPretty) for (const k of ["body", "lead", "card"] as const) expect(r[k]?.wrap, `${style} ${width}: ${k}`).toBe("pretty");
        if (r.supportsPhrase) for (const k of ["h2", "body", "lead", "card"] as const) expect(r[k]?.brk, `${style} ${width}: ${k} の折り方`).toBe("auto-phrase");
        // 本文・要約の 1 行は、字の大きさの 40 倍(--lp-measure = 40em)まで
        for (const k of ["body", "lead"] as const) expect(r[k]!.w, `${style} ${width}: ${k} の幅`).toBeLessThanOrEqual(r[k]!.fs * 40 + 0.5);
        expect(r.overflowX, `${style} ${width}: 横にはみ出さない`).toBeLessThanOrEqual(0);
      }
    }
  });

  test("従来方式(スタイルなし)には付かない", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", page1(), { style: undefined, font: "sans" });
    await preview(page, "styleAll", 1100);
    const r = await read(page);
    // (従来の見出しには、もともと text-balance と auto-phrase が付いている(section-kit の balance)。ここで確かめるのは、新方式のスタイルの規則が付かないこと)
    // (従来方式には lp-body・lp-lead の印が無いので、ある欄だけ見る)
    expect(r.card, "カードの文章").not.toBeNull();
    for (const k of ["body", "lead", "card"] as const) {
      const x = r[k];
      if (!x) continue;
      expect(x.brk, k).toBe("normal");
      expect(x.maxW, `${k}: 1 行の最大幅(--lp-measure)は付かない`).not.toBe(`${x.fs * 40}px`);
    }
  });
});

// ---- 「数字で見る」の数字の大きさ ----

const VALUES: { v: string; unit: string }[] = [
  { v: "2", unit: "件" },
  { v: "92", unit: "%" },
  { v: "100", unit: "件" },
  { v: "1,200", unit: "件" },
  { v: "98.5", unit: "%" },
  { v: "◯", unit: "件" },
  { v: "◯◯◯", unit: "件" },
];
const WIDTHS = [320, 390, 1100, 1920] as const;
const statItems = (n: number, v: string, unit: string) => Array.from({ length: n }, (_, i) => ({ value: v, unit, label: `ラベル ${i + 1}`, caption: "" }));
const sizes: Record<string, number> = {};
test.afterAll(() => {
  if (process.env.STAT_SIZE_OUT && Object.keys(sizes).length) writeFileSync(process.env.STAT_SIZE_OUT, JSON.stringify(sizes, null, 1));
});

test.describe("「数字で見る」の数字の大きさ", () => {
  test("幅 320・390・1100・1920 × 数字 7 通り × 5 スタイル × 2・4・5 個: 数字は枠からはみ出さない。短い数字はスタイルの大きさのまま", async ({ page }) => {
    test.setTimeout(420_000);
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      for (const { v, unit } of VALUES) {
        await install("styleAll", [sec("hero", "h", "center"), ...[2, 4, 5].map((n) => sec("stats", `s${n}`, "row", { heading: `${n} 個`, items: statItems(n, v, unit) }))], THEME(style));
        for (const width of WIDTHS) {
          await preview(page, "styleAll", width);
          const r = await page.evaluate(() => {
            const rootW = document.documentElement.scrollWidth - window.innerWidth;
            return {
              rootW,
              secs: [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")]
                .filter((s) => s.querySelector(".lp-stat"))
                .map((s) => {
                  const lis = [...s.querySelectorAll<HTMLElement>("li")];
                  const ps = lis.map((li) => li.querySelector<HTMLElement>(".lp-stat")!);
                  const rows = lis.map((li, i) => {
                    const lr = li.getBoundingClientRect();
                    const kids = [...ps[i].children].map((c) => c.getBoundingClientRect());
                    const right = Math.max(...kids.map((k) => k.right));
                    const left = Math.min(...kids.map((k) => k.left));
                    return { over: Math.max(right - lr.right, lr.left - left, ps[i].scrollWidth - ps[i].clientWidth), lines: new Set(kids.map((k) => Math.round(k.top))).size };
                  });
                  return { n: lis.length, px: parseFloat(getComputedStyle(ps[0]).fontSize), num: getComputedStyle(ps[0]).getPropertyValue("--lp-fs-num"), over: Math.max(...rows.map((x) => x.over)), lines: Math.max(...rows.map((x) => x.lines)) };
                }),
            };
          });
          expect(r.rootW, `${style} ${width} ${v}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
          for (const s of r.secs) {
            expect(s.over, `${style} ${width} ${v}${unit} ${s.n} 個: 数字が枠からはみ出さない`).toBeLessThanOrEqual(0.5);
            sizes[`${style} | ${width} | ${v}${unit} | ${s.n} 個`] = Math.round(s.px * 10) / 10;
          }
        }
      }
    }
    // 短い数字(2・92)は、長い数字(◯◯◯・1,200)より小さくならない。PC の 4 個で、「2」は幅 1100・1920 とも同じ大きさ(スタイルの大きさ)
    for (const style of LP_STYLE_IDS) {
      const at = (w: number, v: string, n: number) => sizes[`${style} | ${w} | ${v} | ${n} 個`];
      for (const w of WIDTHS) for (const n of [2, 4, 5]) expect(at(w, "2件", n), `${style} ${w} ${n}`).toBeGreaterThanOrEqual(at(w, "1,200件", n));
      expect(at(1100, "2件", 4), `${style}: 幅 1100 の「2」は、幅 1920 と同じ(上限の大きさ)`).toBeGreaterThanOrEqual(at(1920, "2件", 4) - 8);
      expect(at(1920, "2件", 4), `${style}: 4 個の「2」は 36px 以上(下限)`).toBeGreaterThanOrEqual(36);
      // 長い数字(全角 3 字 ◯◯◯件)は、5 個の並びで、短い数字より小さくなる(列に収めるため)。短い数字は、スタイルの大きさのまま
      if (style !== "bold") expect(at(1920, "◯◯◯件", 5), `${style}: 長い数字は、短い数字より小さい`).toBeLessThan(at(1920, "2件", 5));
      expect(at(1920, "◯◯◯件", 5), `${style}: 長い数字でも、収まる大きさ(36px 以上)`).toBeGreaterThanOrEqual(36);
    }
  });
});

// ---- 強調色の帯が 3 つ以上のときの知らせ ----

test.describe("強調色の帯が 3 つ以上のときの知らせ(編集画面)", () => {
  const stat = { items: [{ value: "12", unit: "年", label: "営業", caption: "" }] };
  const base = (extra: ReturnType<typeof sec>[] = []) => [sec("hero", "h", "center"), sec("stats", "a", "band", stat), sec("cta", "b", "band", { heading: "ご予約", body: "お待ちしています" }), sec("concept", "c1", "center", { heading: "コンセプト", body: "短い文章です。" }), sec("faq", "f", "list", { items: [{ q: "質問", a: "答え" }] }), ...extra];
  const NOTICE = "色の帯が 3 つ以上あります。強調したい所だけに絞ると、ページが引き締まります。";
  const notice = (page: Page) => page.locator("[data-lp-band-notice]");
  async function chooseVariant(page: Page, id: string, label: string) {
    await page.locator(`[data-section-id="${id}"]`).scrollIntoViewIfNeeded();
    await page.locator(`[data-section-id="${id}"] [contenteditable]`).first().click();
    await page.getByRole("button", { name: new RegExp(`^${label}`) }).first().click();
  }

  test("開いたとき(すでに 3 つ)は出ない。2 つのページで 3 つ目を付けた瞬間だけ出る。閉じられる。続けて 4 つ目を付けても出さない", async ({ page }) => {
    // 開いたとき: すでに 3 つある(テンプレートの初期状態と同じ)→ 出ない
    await resetPage("style");
    await install("style", [...base(), sec("campaign", "ca", "banner", { title: "冬のキャンペーン" })], THEME("natural"));
    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page, "style");
    await page.locator('[data-section-id="a"] [contenteditable]').first().click();
    await expect(page.locator("[data-lp-band-notice-region]")).toBeAttached();
    await expect(notice(page)).toHaveCount(0);

    // 2 つのページ: 3 つ目を付ける(キャンペーンを「色の帯」にする)
    await resetPage("style");
    await install("style", [...base(), sec("campaign", "ca", "card", { title: "冬のキャンペーン" }), sec("stats", "d", "row", stat)], THEME("natural"));
    await openEditor(page, "style");
    await chooseVariant(page, "ca", "色の帯");
    await expect(notice(page)).toBeVisible();
    await expect(notice(page)).toContainText(NOTICE);
    // 設定パネルの先頭(タブより上)・読み上げに伝わる(live region の中)
    const region = page.locator("[data-lp-band-notice-region]");
    await expect(region).toHaveAttribute("role", "status");
    await expect(region.locator("[data-lp-band-notice]")).toBeVisible();
    const order = await page.evaluate(() => {
      const n = document.querySelector("[data-lp-band-notice]")!;
      const tabs = document.querySelector('[role="tablist"]')!;
      return Boolean(n.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order, "知らせはタブの上(設定パネルの先頭)").toBe(true);
    // 公開ページ・プレビュー・ページ上には出ない(パネルの中だけ)。保存は止まらない
    await expect(page.locator("[data-lp-canvas]").getByText(NOTICE)).toHaveCount(0);
    await expect(page.getByText("下書きに保存済み")).toBeVisible({ timeout: 15_000 });
    // 閉じる
    await notice(page).getByRole("button", { name: "この知らせを閉じる" }).click();
    await expect(notice(page)).toHaveCount(0);
    // 続けて 4 つ目を付けても、出さない(同じページでは 1 回だけ)
    await chooseVariant(page, "d", "色の帯");
    await expect(notice(page)).toHaveCount(0);
  });

  test("写真の無い「写真の上」は色の帯なので数える(3 つ目で出る)。強調色は自動で変えない", async ({ page }) => {
    await resetPage("style");
    await install("style", [...base(), sec("stats", "p", "row", stat)], THEME("natural"));
    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page, "style");
    // 写真が無い「写真の上」は色の帯なので数える(3 つ目 = 出る)。写真のある帯は、ここでは作れないので、判定の純関数のテストで確かめる(p6b-notice-defaults.test.ts)
    const before = await page.evaluate(() => getComputedStyle(document.querySelector("[data-lp-root]")!).getPropertyValue("--lp-accent"));
    await chooseVariant(page, "p", "写真の上");
    await expect(notice(page)).toBeVisible();
    const after = await page.evaluate(() => getComputedStyle(document.querySelector("[data-lp-root]")!).getPropertyValue("--lp-accent"));
    expect(after, "強調色は自動で変わらない").toBe(before);
  });

  test("従来方式(スタイルなし)のページでは出さない", async ({ page }) => {
    await resetPage("style");
    await install("style", [...base(), sec("stats", "p", "row", stat)], { style: undefined, font: "sans" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page, "style");
    await chooseVariant(page, "p", "色の帯");
    await expect(notice(page)).toHaveCount(0);
  });
});
