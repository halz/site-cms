// 業種向けセクション(P7b: 施工事例 works・年表 timeline)の見た目を、本物の Chromium で確かめる:
//  ・2 種類 × 3 デザイン案 × 5 スタイル × 幅 320・390・1100・1920: 横にはみ出さない・重ならない・箱の外に出ない
//  ・文字の色: 白・黄・オレンジ・紺のお店の色とプリセット 8 色で、本文・札・番号・絞り込みの札(選んだ状態も)が地と 4.5 以上
//  ・列数: 項目の数 1〜最大で、実際の並びが core/columns.ts の列数と同じ(施工事例は絞り込み前の件数で決まる)。余った段は中央
//  ・見出しの型(WORKS・HISTORY と章の番号)・0 件・従来方式(スタイルなし)のページでも崩れない
// 写真(INDUSTRY_SHOTS にフォルダーを渡すと、2 種類 × 3 デザイン案 × 5 スタイル × 幅 390・1100 の画像を書き出す。PR の確認用)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { timelinePhotoCols, timelineStoryCols, timelineVerticalCols, worksCompareCols, worksGridCols } from "@/lp/core/columns";
import { LP_PRESET_IDS, LP_STYLE_IDS } from "@/lp/core/style";
import { timelineChars } from "@/lp/sections/industry/timeline/def";
import { WORKS_INITIAL } from "@/lp/sections/industry/works/def";
import { expect, resetPage, test } from "./fixtures";
import { FREEZE, THEME, WIDTHS } from "./industry-docs";
import { matrixB, measureB, NAMES_B, timelineSec, tlItem, workItem, worksSec } from "./industry-b-docs";
import { install, preview, sec } from "./rhythm-docs";

test.describe("2 種類 × 3 デザイン案 × 5 スタイル × 幅 320・390・1100・1920", () => {
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 横にはみ出さない・重ならない`, async ({ page }, info) => {
      test.setTimeout(180_000);
      await resetPage("styleAll");
      await install("styleAll", [sec("hero", "h", "center"), ...matrixB()], THEME(style));
      const shots = process.env.INDUSTRY_SHOTS;
      if (shots) mkdirSync(shots, { recursive: true });
      for (const width of WIDTHS) {
        await preview(page, "styleAll", width);
        await page.addStyleTag({ content: FREEZE });
        const r = await measureB(page);
        expect(r.overflowX, `${style} 幅 ${width}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
        expect(r.sections, `${style} 幅 ${width}: 6 セクション`).toHaveLength(6);
        for (const s of r.sections) {
          expect(s.right, `${style} 幅 ${width} ${s.id}: 右にはみ出さない`).toBeLessThanOrEqual(width + 0.5);
          expect(s.overlap, `${style} 幅 ${width} ${s.id}: 重ならない`).toEqual([]);
          expect(s.clipped, `${style} 幅 ${width} ${s.id}: 文字が箱からはみ出さない`).toEqual([]);
        }
        if (shots && (width === 390 || width === 1100)) {
          await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important}" });
          const secs = page.locator("[data-lp-root] section.lp-ind");
          for (let i = 0; i < NAMES_B.length; i++) await secs.nth(i).screenshot({ path: join(shots, `${NAMES_B[i]}-${style}-${width}.png`) });
        }
      }
      info.annotations.push({ type: "確認", description: `${style}: 6 セクション × 4 幅` });
    });
  }
});

// ---- 文字の色 ----

type Rgba = { r: number; g: number; b: number; a: number };
test.describe("文字の色(札・番号・本文・絞り込みの札)が、地と 4.5 以上", () => {
  const COLORS: ({ kind: "preset"; id: string } | { kind: "brand"; hex: string } | { kind: "style" })[] = [{ kind: "style" }, ...LP_PRESET_IDS.map((id) => ({ kind: "preset" as const, id })), ...["#ffffff", "#ffd400", "#fb8c00", "#1f3a68"].map((hex) => ({ kind: "brand" as const, hex }))];
  const read = (page: Page) =>
    page.evaluate(() => {
      const parse = (c: string) => {
        const n = (c.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
        const k = c.startsWith("color(") ? 1 : 255;
        return { r: n[0] / k, g: n[1] / k, b: n[2] / k, a: n.length > 3 ? n[3] : 1 };
      };
      const bgOf = (el: Element) => {
        for (let e: Element | null = el; e; e = e.parentElement) {
          const c = parse(getComputedStyle(e).backgroundColor);
          if (c.a > 0.99) return c;
        }
        return { r: 1, g: 1, b: 1, a: 1 };
      };
      const out: { where: string; fg: Rgba; bg: Rgba }[] = [];
      for (const s of document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind-works, [data-lp-root] section.lp-ind-timeline")) {
        const tag = `${s.className.match(/lp-ind-(\w+)/)?.[1] ?? ""}/${s.querySelector("h2")?.textContent ?? ""}`;
        const walker = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!el || !n.textContent?.trim() || el.closest("h2, [data-lp-k~='head']")) continue; // 見出しは別のテスト(head-align・style)で測っている
          const r = el.getBoundingClientRect();
          if (el.getClientRects().length === 0 || r.width <= 1 || r.height <= 1) continue; // 見えない(絞り込みで隠れた・読み上げ専用)
          out.push({ where: `${tag}: ${n.textContent.trim().slice(0, 12)}`, fg: parse(getComputedStyle(el).color), bg: bgOf(el) });
        }
        // 絞り込みの札の ✓(選んでいる札の ::before)
        for (const l of s.querySelectorAll<HTMLElement>(".lp-wf-in:checked + label")) if (l.getClientRects().length) out.push({ where: `${tag}: ✓`, fg: parse(getComputedStyle(l, "::before").color), bg: bgOf(l) });
      }
      return out;
    });
  const lum = (c: Rgba) => {
    const f = (x: number) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a: Rgba, b: Rgba) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 全 6 セクション × 色 13 通り × 状態 3 つ(初期・ほかの事例を開く・業種で絞る)`, async ({ page }) => {
      test.setTimeout(300_000);
      await resetPage("styleAll");
      let n = 0;
      let min = 99;
      for (const color of COLORS) {
        await install("styleAll", [sec("hero", "h", "center"), ...matrixB()], THEME(style, color));
        await preview(page, "styleAll", 1100);
        await page.addStyleTag({ content: FREEZE });
        const states = [
          async () => {},
          async () => page.evaluate(() => document.querySelectorAll<HTMLElement>(".lp-wf-more").forEach((l) => l.click())),
          async () => page.evaluate(() => document.querySelectorAll<HTMLElement>(".lp-works").forEach((w) => w.querySelector<HTMLElement>(".lp-wf-in:not([data-f=all]) + label")?.click())),
        ];
        for (const [si, go] of states.entries()) {
          await go();
          for (const r of await read(page)) {
            const c = ratio(r.fg, r.bg);
            expect(c, `${style} ${JSON.stringify(color)} 状態 ${si} ${r.where}: 文字と地の差`).toBeGreaterThanOrEqual(4.5);
            min = Math.min(min, c);
            n++;
          }
        }
      }
      expect(n).toBeGreaterThan(13 * 6 * 5);
      test.info().annotations.push({ type: "最小のコントラスト", description: `${min.toFixed(2)}(${n} か所)` });
    });
  }
});

// ---- 列数 ----

type Case = { name: string; section: ReturnType<typeof sec>; sel: string; cols: number; visible: number; flow: boolean };
const caseList = (): Case[] => {
  const cs: Case[] = [];
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  // 施工事例: 並びは絞り込み前の件数 n で決まる。最初に見えるのは WORKS_INITIAL まで(絞り込みの札が出るとき = 5 件以上で札の値が 2 つ以上)
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 12]) {
    const vis = n >= 5 ? Math.min(n, WORKS_INITIAL.grid) : n;
    cs.push({ name: `works/grid ${n}`, section: worksSec("grid", n, `wg${n}`), sel: ".lp-ind-wlist", cols: worksGridCols(n), visible: vis, flow: true });
    const visC = n >= 5 ? Math.min(n, WORKS_INITIAL.compare) : n;
    cs.push({ name: `works/compare ${n}`, section: worksSec("compare", n, `wc${n}`), sel: ".lp-ind-wlist", cols: worksCompareCols(n), visible: visC, flow: true });
  }
  // 札のない事例は絞り込みの札は出ないが、最初の件数(グリッド 6)と「ほかの事例も見る」は効く(仕様 2.4)。並びの列数は、件数 n(絞り込み前)で決まる
  for (const n of [6, 13, 24]) {
    cs.push({ name: `works/grid(札なし) ${n}`, section: worksSec("grid", n, `wn${n}`, { items: range(n).map((i) => workItem(i, { photo: true, tags: false })) }), sel: ".lp-ind-wlist", cols: worksGridCols(n), visible: Math.min(n, WORKS_INITIAL.grid), flow: true });
  }
  // 年表
  for (const n of [1, 2, 8, 9, 13, 16]) cs.push({ name: `timeline/vertical ${n}`, section: timelineSec("vertical", n, `tv${n}`), sel: ".lp-ind-tl-wrap", cols: timelineVerticalCols(n), visible: n, flow: false });
  for (const [n, long] of [[3, true], [5, true], [6, false], [6, true], [10, true], [16, true]] as const) {
    const items = range(n).map((i) => tlItem(i, { long }));
    cs.push({ name: `timeline/story ${n}${long ? "(長い)" : "(短い)"}`, section: timelineSec("story", n, `ts${n}${long ? "l" : "s"}`, { items }), sel: ".lp-ind-story", cols: timelineStoryCols(n, timelineChars(items)), visible: n, flow: false });
  }
  for (const n of [1, 2, 4, 5, 6, 7, 16]) cs.push({ name: `timeline/photo ${n}`, section: timelineSec("photo", n, `tp${n}`), sel: n >= 5 ? ".lp-ind-flex" : ".lp-ind-tzl", cols: timelinePhotoCols(n), visible: n, flow: n >= 5 });
  return cs;
};

test.describe("項目の数で変わる列数(幅 1100・390・320)", () => {
  test("実際の並びが列数の関数と同じ。余った段は中央。スマホでもはみ出さない", async ({ page }) => {
    test.setTimeout(240_000);
    await resetPage("styleAll");
    const all = caseList();
    for (let from = 0; from < all.length; from += 22) {
      const cs = all.slice(from, from + 22);
      await install("styleAll", [sec("hero", "h", "center"), ...cs.map((c) => c.section)], THEME("natural"));
      for (const width of [1100, 390, 320]) {
        await preview(page, "styleAll", width);
        await page.addStyleTag({ content: FREEZE });
        const got = await page.evaluate((sels) => {
          const secs = [...document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind")];
          return secs.map((s, i) => {
            const el = s.querySelector<HTMLElement>(sels[i]);
            if (!el) return null;
            const declared = Number((el.matches("[data-lp-cols]") ? el : el.closest("[data-lp-cols]"))?.getAttribute("data-lp-cols"));
            // 並びの項目(li)。縦の年表は 2 つの ol の中。見えているものだけ
            const kids = [...el.querySelectorAll<HTMLElement>(":scope > li, :scope > ol > li")].filter((c) => c.getClientRects().length > 0);
                        const top0 = Math.round(kids[0].getBoundingClientRect().top);
            const first = kids.filter((c) => Math.abs(Math.round(c.getBoundingClientRect().top) - top0) <= 2);
            const lastTop = Math.round(kids[kids.length - 1].getBoundingClientRect().top);
            const last = kids.filter((c) => Math.abs(Math.round(c.getBoundingClientRect().top) - lastTop) <= 2);
            const box = el.getBoundingClientRect();
            return {
              declared,
              first: first.length,
              count: kids.length,
              columns: first.length,
              minW: Math.min(...kids.map((c) => c.getBoundingClientRect().width)),
              right: Math.max(...kids.map((c) => c.getBoundingClientRect().right)),
              boxLeft: box.left,
              boxRight: box.right,
              lastL: Math.min(...last.map((c) => c.getBoundingClientRect().left)),
              lastR: Math.max(...last.map((c) => c.getBoundingClientRect().right)),
            };
          });
        }, cs.map((c) => c.sel));
        expect(got).toHaveLength(cs.length);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `幅 ${width}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
        cs.forEach((c, i) => {
          const g = got[i];
          const why = `幅 ${width}・${c.name}`;
          expect(g, `${why}: 並べる箱がある`).not.toBeNull();
          if (!g) return;
          expect(g.declared, `${why}: 印の列数`).toBe(c.cols);
          expect(g.count, `${why}: 見えている個数`).toBe(c.visible);
          expect(g.right, `${why}: 右にはみ出さない`).toBeLessThanOrEqual(g.boxRight + 1);
          expect(g.minW, `${why}: 幅が小さすぎない`).toBeGreaterThanOrEqual(width <= 390 ? 100 : 160);
          if (width < 768) {
            expect(g.columns, `${why}: スマホは 1 列`).toBe(1);
          } else if (width === 1100) {
            expect(g.columns, `${why}: 列の数(列数 ${c.cols})`).toBe(Math.min(c.cols, c.visible));
            // 余った段(並べる箱が flex のもの)は、箱の中央
            if (c.flow && c.visible > c.cols && c.visible % c.cols) expect(Math.abs(g.lastL - g.boxLeft - (g.boxRight - g.lastR)), `${why}: 最後の段は中央`).toBeLessThanOrEqual(2);
          }
        });
      }
    }
  });
});

// ---- 一覧表 ----

test.describe("施工事例(一覧表)", () => {
  test("本物の表: 見出しの行・行の見出し。PC は横に仕様を並べ、スマホは縦に積む。空の仕様の欄はスマホで出さない", async ({ page }) => {
    await resetPage("styleAll");
    const items = [workItem(0), { ...workItem(1), spec: ["お客様 2", "", "", "3 日"] }, workItem(2)];
    await install("styleAll", [sec("hero", "h", "center"), worksSec("table", 3, "wt", { items })], THEME("natural"));
    await preview(page, "styleAll", 1100);
    await page.addStyleTag({ content: FREEZE });
    const table = page.locator("table.lp-ind-wtable");
    await expect(table.locator("thead th[scope=col]")).toHaveText(["事例", "お客様", "エリア", "内容", "工期"]);
    await expect(table.locator("tbody th[scope=row]")).toHaveCount(3);
    // PC: 見出しの行が見え、1 行 = 横に並ぶ
    const pc = await page.evaluate(() => {
      const t = document.querySelector("table.lp-ind-wtable")!;
      const head = t.querySelector("thead")!.getBoundingClientRect();
      const rows = [...t.querySelectorAll("tbody tr")].map((r) => {
        const cells = [...r.children].filter((c) => c.getClientRects().length > 0).map((c) => c.getBoundingClientRect());
        return { tops: new Set(cells.map((c) => Math.round(c.top))).size, n: cells.length };
      });
      return { headH: head.height, rows };
    });
    expect(pc.headH, "PC は見出しの行が見える").toBeGreaterThan(10);
    for (const r of pc.rows) expect(r.tops, "PC は 1 行に並ぶ").toBe(1);
    // スマホ: 見出しの行は見えず(読み上げ用に残る)・1 行 = 縦に積む。空の欄は出ない
    await preview(page, "styleAll", 390);
    await page.addStyleTag({ content: FREEZE });
    const sp = await page.evaluate(() => {
      const t = document.querySelector("table.lp-ind-wtable")!;
      const head = t.querySelector("thead")!.getBoundingClientRect();
      const row2 = [...t.querySelectorAll("tbody tr")][1];
      return { headW: head.width, headH: head.height, shown2: [...row2.querySelectorAll("td")].filter((c) => c.getClientRects().length > 0 && c.getBoundingClientRect().height > 1).length };
    });
    expect(sp.headW <= 1 || sp.headH <= 1, "スマホは見出しの行が見えない").toBe(true);
    expect(sp.shown2, "空の欄(エリア・内容)はスマホで出ない").toBe(2);
  });
});

// ---- 見出しの型・0 件・従来方式 ----

test.describe("見出しの型(英字ラベル・章の番号)と、0 件", () => {
  const eyebrows = (page: Page) =>
    page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind")].map((s) => ({ type: s.className.match(/lp-ind-(\w+)/)?.[1] ?? "", label: s.querySelector(".lp-eyebrow")?.textContent ?? null, chn: s.style.getPropertyValue("--lp-chn").trim() || null })));
  const page1 = (over: Record<string, Record<string, unknown>> = {}) => [
    sec("hero", "h", "center"),
    sec("concept", "c1", "center", { heading: "コンセプト", body: "短い文章です。" }),
    worksSec("grid", 3, "w1", over.w1),
    timelineSec("vertical", 3, "t1", over.t1),
  ];
  test("空の英字ラベルは自動(WORKS・HISTORY)。力強いは連番・ほかは番号なし。eyebrow を書けばそれ", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", page1(), THEME("bold"));
    await preview(page, "styleAll", 1100);
    const rows = await eyebrows(page);
    expect(rows.map((r) => r.label)).toEqual(["WORKS", "HISTORY"]);
    expect(rows.map((r) => r.chn)).toEqual(["2", "3"]);
    await install("styleAll", page1({ w1: { eyebrow: "CASE" } }), THEME("natural"));
    await preview(page, "styleAll", 1100);
    expect((await eyebrows(page)).map((r) => r.label)).toEqual(["CASE", "HISTORY"]);
  });

  test("項目が 0 件(空の項目だけ)のセクションは公開ページに出ず、章の番号にも数えない", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", page1({ w1: { items: [{ title: "", tagA: "住宅", tagB: "", spec: ["", "", "", ""], image: null, imageBefore: null, no: "" }] }, t1: { items: [{ year: "2020", title: "", body: "", image: null }] } }), THEME("bold"));
    await preview(page, "styleAll", 1100);
    expect(await eyebrows(page)).toEqual([]);
    await install("styleAll", page1({ w1: { items: [] } }), THEME("bold"));
    await preview(page, "styleAll", 1100);
    const rows = await eyebrows(page);
    expect(rows.map((r) => r.type)).toEqual(["timeline"]);
    expect(rows.map((r) => r.chn)).toEqual(["2"]);
  });

  test("空の項目は出さず、残った個数で列数を決め直す(3 件のうち 1 件が空 → 2 件 = 2 列)", async ({ page }) => {
    await resetPage("styleAll");
    const items = [workItem(0), { ...workItem(1), title: "", tagA: "", tagB: "", spec: ["", "", "", ""] }, workItem(2)];
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 3, "w1", { items })], THEME("natural"));
    await preview(page, "styleAll", 1100);
    const r = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("section.lp-ind-works .lp-ind-wlist")!;
      return { cols: el.getAttribute("data-lp-cols"), kids: el.children.length };
    });
    expect(r).toEqual({ cols: "2", kids: 2 });
  });
});

test.describe("従来方式(スタイルなし)のページ", () => {
  test("はみ出さず、重ならず、番号は「No.」で出る。印(data-lp-k)は付かない", async ({ page }) => {
    test.setTimeout(120_000);
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), ...matrixB()], { style: undefined, font: "sans" });
    for (const width of WIDTHS) {
      await preview(page, "styleAll", width);
      await page.addStyleTag({ content: FREEZE });
      const r = await measureB(page);
      expect(r.overflowX, `幅 ${width}: 横スクロール`).toBeLessThanOrEqual(0);
      expect(r.sections).toHaveLength(6);
      for (const s of r.sections) {
        expect(s.right, `幅 ${width} ${s.id}`).toBeLessThanOrEqual(width + 0.5);
        expect(s.overlap, `幅 ${width} ${s.id}: 重ならない`).toEqual([]);
      }
    }
    await preview(page, "styleAll", 1100);
    const legacy = await page.evaluate(() => {
      const root = document.querySelector("[data-lp-root]")!;
      const no = root.querySelector<HTMLElement>(".lp-ind-wno");
      return { styled: root.hasAttribute("data-lp-style"), k: root.querySelectorAll("section.lp-ind [data-lp-k]").length, before: no ? getComputedStyle(no, "::before").content : "", filter: Boolean(root.querySelector(".lp-wf")) };
    });
    expect(legacy.styled).toBe(false);
    expect(legacy.k, "従来方式には役割の印が付かない").toBe(0);
    expect(legacy.before).toContain("No.");
    expect(legacy.filter, "従来方式でも絞り込みの札が出る").toBe(true);
    const shots = process.env.INDUSTRY_SHOTS;
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.addStyleTag({ content: FREEZE + ".sticky,[data-lp-root] header{position:static !important}" });
      const secs = page.locator("[data-lp-root] section.lp-ind");
      for (let i = 0; i < NAMES_B.length; i++) await secs.nth(i).screenshot({ path: join(shots, `legacy-${NAMES_B[i]}-1100.png`) });
    }
  });
});

// ---- 確認用の画像(INDUSTRY_SHOTS があるときだけ): 項目の数ごとの列 ----

test.describe("確認用の画像: 項目の数ごとの列", () => {
  test("施工事例(グリッド・ビフォーアフター)と年表を、1・2・3・4・5・7 件で並べて書き出す", async ({ page }) => {
    const shots = process.env.INDUSTRY_SHOTS;
    test.skip(!shots, "確認用の画像は INDUSTRY_SHOTS があるときだけ");
    if (!shots) return;
    test.setTimeout(180_000);
    mkdirSync(shots, { recursive: true });
    const counts = [1, 2, 3, 4, 5, 7];
    const secs = [
      ...counts.map((n) => ({ name: `cols-works-grid-n${n}`, section: worksSec("grid", n, `g${n}`, { heading: `グリッド ${n} 件` }) })),
      ...[1, 2, 3, 4].map((n) => ({ name: `cols-works-compare-n${n}`, section: worksSec("compare", n, `c${n}`, { heading: `ビフォーアフター ${n} 件` }) })),
      ...[1, 2, 3, 5].flatMap((n) => ["vertical", "story", "photo"].map((v) => ({ name: `cols-timeline-${v}-n${n}`, section: timelineSec(v, n, `t${v}${n}`, { heading: `年表(${v}) ${n} 件` }) }))),
    ];
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), ...secs.map((x) => x.section)], THEME("natural"));
    await preview(page, "styleAll", 1100);
    await page.addStyleTag({ content: FREEZE + ".sticky,[data-lp-root] header{position:static !important}" });
    const loc = page.locator("[data-lp-root] section.lp-ind");
    await expect(loc).toHaveCount(secs.length);
    for (let i = 0; i < secs.length; i++) await loc.nth(i).screenshot({ path: join(shots, `${secs[i].name}.png`) });
  });
});
