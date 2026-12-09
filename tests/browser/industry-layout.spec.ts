// 業種向けセクション(P7a: サービス一覧 service・注意事項 notes・対応エリア area・取引先 clients)の見た目を、本物の Chromium で確かめる:
//  ・4 種類 × 3 デザイン案 × 5 スタイル × 幅 320・390・1100・1920: 横にはみ出さない・重ならない・箱の外に出ない
//  ・文字の色: 白・黄・オレンジ・紺のお店の色とプリセット 8 色で、本文・札・マークの文字が地と 4.5 以上
//  ・列数: 項目の数 1〜最大で、実際の並び(1 段目の個数)が core/columns.ts の列数と同じ。余った段は中央
//  ・見出しの型: 英字ラベルの自動補い(SERVICE・NOTICE・AREA・CLIENTS)と章の番号。項目 0 = 出ない・数えない
//  ・従来方式(スタイルなし)のページでも崩れない
// 写真(INDUSTRY_SHOTS にフォルダーを渡すと、4 種類 × 3 デザイン案 × 5 スタイル × 幅 390・1100 の画像を書き出す。PR の確認用)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { areaListCols, areaTierCols, clientsCols, notesBoxCols, notesCardCols, serviceCols, serviceListCols } from "@/lp/core/columns";
import { LP_PRESET_IDS, LP_STYLE_IDS } from "@/lp/core/style";
import { expect, openDb, resetPage, test } from "./fixtures";
import { pageDoc } from "./docs";
import { clientItem, FREEZE, group, matrix, noteItem, PIXEL, svcItem, THEME, TYPES, VARIANTS, WIDTHS } from "./industry-docs";
import { install, preview, sec } from "./rhythm-docs";

/** 業種向けのセクション(クラス lp-ind)ごとの、はみ出し・重なりの測定 */
async function measure(page: Page) {
  return page.evaluate(() => {
    const out: { id: string; right: number; boxRight: number; overlap: string[]; clipped: string[] }[] = [];
    for (const s of document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind")) {
      const box = s.getBoundingClientRect();
      const wrapRight = Math.min(box.right, document.documentElement.clientWidth);
      let right = 0;
      for (const el of s.querySelectorAll<HTMLElement>("*")) {
        if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") continue;
        right = Math.max(right, el.getBoundingClientRect().right);
      }
      // 同じ並びの兄弟(li)が重ならない
      const overlap: string[] = [];
      for (const list of s.querySelectorAll<HTMLElement>("ul, ol, .lp-ind-arows, .lp-ind-kinds")) {
        const kids = [...list.children].filter((c) => (c as HTMLElement).offsetParent !== null).map((c) => c.getBoundingClientRect());
        for (let i = 0; i < kids.length; i++)
          for (let j = i + 1; j < kids.length; j++) {
            const a = kids[i];
            const b = kids[j];
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap.push(`${list.className}:${i}/${j}`);
          }
      }
      // 文字が自分の箱からはみ出さない(横)
      const clipped: string[] = [];
      for (const el of s.querySelectorAll<HTMLElement>("li, summary, h3, p, span")) {
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline" && el.clientWidth > 0) clipped.push(`${el.tagName}.${el.className}`.slice(0, 60));
      }
      out.push({ id: s.className, right, boxRight: wrapRight, overlap, clipped });
    }
    return { sections: out, overflowX: document.documentElement.scrollWidth - window.innerWidth };
  });
}

test.describe("4 種類 × 3 デザイン案 × 5 スタイル × 幅 320・390・1100・1920", () => {
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 横にはみ出さない・重ならない`, async ({ page }, info) => {
      test.setTimeout(180_000);
      await resetPage("styleAll");
      await install("styleAll", [sec("hero", "h", "center"), ...matrix()], THEME(style));
      const shots = process.env.INDUSTRY_SHOTS;
      if (shots) mkdirSync(shots, { recursive: true });
      for (const width of WIDTHS) {
        await preview(page, "styleAll", width);
        await page.addStyleTag({ content: FREEZE });
        const r = await measure(page);
        expect(r.overflowX, `${style} 幅 ${width}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
        expect(r.sections, `${style} 幅 ${width}: 12 セクション`).toHaveLength(12);
        for (const s of r.sections) {
          expect(s.right, `${style} 幅 ${width} ${s.id}: 右にはみ出さない`).toBeLessThanOrEqual(width + 0.5);
          expect(s.overlap, `${style} 幅 ${width} ${s.id}: 重ならない`).toEqual([]);
          expect(s.clipped, `${style} 幅 ${width} ${s.id}: 文字が箱からはみ出さない`).toEqual([]);
        }
        if (shots && (width === 390 || width === 1100)) {
          await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important}" }); // 写真に帯が重ならないように
          const secs = page.locator("[data-lp-root] section.lp-ind");
          const names = TYPES.flatMap((t) => VARIANTS[t].map((v) => `${t}-${v}`));
          for (let i = 0; i < names.length; i++) await secs.nth(i).screenshot({ path: join(shots, `${names[i]}-${style}-${width}.png`) });
        }
      }
      info.annotations.push({ type: "確認", description: `${style}: 12 セクション × 4 幅` });
    });
  }
});

// ---- 文字の色 ----

type Rgba = { r: number; g: number; b: number; a: number };
test.describe("文字の色(札・マーク・本文・先頭のまとまりの見出し)が、地と 4.5 以上", () => {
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
      for (const s of document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind")) {
        const tag = s.className.match(/lp-ind-(\w+)/)?.[1] ?? "";
        const walker = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!el || !n.textContent?.trim() || el.closest("h2, [data-lp-k~='head']")) continue; // 見出しは別のテスト(head-align・style)で測っている
          out.push({ where: `${tag}: ${n.textContent.trim().slice(0, 12)}`, fg: parse(getComputedStyle(el).color), bg: bgOf(el) });
        }
        for (const m of s.querySelectorAll<HTMLElement>(".lp-ind-nsum-mark")) out.push({ where: `${tag}: ＋/－`, fg: parse(getComputedStyle(m, "::before").color), bg: bgOf(m) });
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
  for (const style of ["natural", "bold"] as const) {
    test(`${style}: 全 12 セクション × 色 13 通り(スタイルの色・プリセット 8・白・黄・オレンジ・紺)`, async ({ page }) => {
      test.setTimeout(240_000);
      await resetPage("styleAll");
      let n = 0;
      let min = 99;
      for (const color of COLORS) {
        await install("styleAll", [sec("hero", "h", "center"), ...matrix()], THEME(style, color));
        await preview(page, "styleAll", 1100);
        await page.addStyleTag({ content: FREEZE });
        for (const r of await read(page)) {
          const c = ratio(r.fg, r.bg);
          expect(c, `${style} ${JSON.stringify(color)} ${r.where}: 文字と地の差`).toBeGreaterThanOrEqual(4.5);
          min = Math.min(min, c);
          n++;
        }
      }
      expect(n).toBeGreaterThan(13 * 12 * 5);
      test.info().annotations.push({ type: "最小のコントラスト", description: `${min.toFixed(2)}(${n} か所)` });
    });
  }
});

// ---- 列数 ----

type Case = { type: (typeof TYPES)[number]; variant: string; n: number; cols: number; sel: string; flow: boolean; label: string; section: ReturnType<typeof sec> };
const caseList = (): Case[] => {
  const cs: Case[] = [];
  const add = (c: Omit<Case, "label">) => cs.push({ ...c, label: `${c.type}/${c.variant} ${c.n} 個` });
  const ns = (max: number) => Array.from({ length: max }, (_, i) => i + 1);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 12]) {
    add({ type: "service", variant: "cards", n, cols: serviceCols(n), sel: ".lp-ind-flex", flow: true, section: sec("service", `sc${n}`, "cards", { items: Array.from({ length: n }, (_, i) => svcItem(i)) }) });
    add({ type: "service", variant: "photo", n, cols: serviceCols(n), sel: ".lp-ind-flex", flow: true, section: sec("service", `sp${n}`, "photo", { items: Array.from({ length: n }, (_, i) => svcItem(i, true)) }) });
    add({ type: "service", variant: "list", n, cols: serviceListCols(n), sel: ".lp-ind-slist", flow: false, section: sec("service", `sl${n}`, "list", { items: Array.from({ length: n }, (_, i) => svcItem(i)) }) });
  }
  for (const n of ns(8)) {
    if (n > 1) add({ type: "notes", variant: "box", n, cols: notesBoxCols(n), sel: ".lp-ind-nlist", flow: false, section: sec("notes", `nb${n}`, "box", { items: Array.from({ length: n }, (_, i) => noteItem(i)) }) });
    add({ type: "notes", variant: "cards", n, cols: notesCardCols(n), sel: ".lp-ind-flex", flow: true, section: sec("notes", `nc${n}`, "cards", { items: Array.from({ length: n }, (_, i) => noteItem(i)) }) });
  }
  for (const n of ns(4)) add({ type: "area", variant: "tiers", n, cols: areaTierCols(n), sel: ".lp-ind-flex", flow: true, section: sec("area", `at${n}`, "tiers", { groups: Array.from({ length: n }, (_, i) => group(i, 4)) }) });
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 40]) add({ type: "area", variant: "list", n, cols: areaListCols(n), sel: ".lp-ind-plain", flow: false, section: sec("area", `al${n}`, "list", { groups: [group(0, n)] }) });
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 12, 24]) {
    add({ type: "clients", variant: "names", n, cols: clientsCols(n), sel: ".lp-ind-cl", flow: true, section: sec("clients", `cn${n}`, "names", { items: Array.from({ length: n }, (_, i) => clientItem(i)) }) });
    add({ type: "clients", variant: "logos", n, cols: clientsCols(n), sel: ".lp-ind-cl", flow: true, section: sec("clients", `cl${n}`, "logos", { items: Array.from({ length: n }, (_, i) => clientItem(i, true)) }) });
  }
  return cs;
};

test.describe("項目の数で変わる列数(幅 1100・390・320)", () => {
  test("実際の並び(1 段目の個数)が列数の関数と同じ。余った段は中央。スマホでもはみ出さない", async ({ page }) => {
    test.setTimeout(240_000);
    await resetPage("styleAll");
    const all = caseList();
    for (let from = 0; from < all.length; from += 30) {
      const cs = all.slice(from, from + 30);
      await install("styleAll", [sec("hero", "h", "center"), ...cs.map((c) => c.section)], THEME("natural"));
      for (const width of [1100, 390, 320]) {
        await preview(page, "styleAll", width);
        await page.addStyleTag({ content: FREEZE });
        const got = await page.evaluate((sels) => {
          const secs = [...document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind")];
          return secs.map((s, i) => {
            const el = s.querySelector<HTMLElement>(sels[i]);
            if (!el) return null;
            const kids = [...el.children].filter((c) => (c as HTMLElement).offsetParent !== null) as HTMLElement[];
            const top0 = Math.round(kids[0].getBoundingClientRect().top);
            const first = kids.filter((c) => Math.abs(Math.round(c.getBoundingClientRect().top) - top0) <= 2);
            const lastTop = Math.round(kids[kids.length - 1].getBoundingClientRect().top);
            const last = kids.filter((c) => Math.abs(Math.round(c.getBoundingClientRect().top) - lastTop) <= 2);
            const box = el.getBoundingClientRect();
            const lastL = Math.min(...last.map((c) => c.getBoundingClientRect().left));
            const lastR = Math.max(...last.map((c) => c.getBoundingClientRect().right));
            return { declared: Number(el.getAttribute("data-lp-cols")), first: first.length, count: kids.length, minW: Math.min(...kids.map((c) => c.getBoundingClientRect().width)), right: Math.max(...kids.map((c) => c.getBoundingClientRect().right)), boxRight: box.right, boxLeft: box.left, lastL, lastR };
          });
        }, cs.map((c) => c.sel));
        expect(got).toHaveLength(cs.length);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `幅 ${width}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
        cs.forEach((c, i) => {
          const g = got[i];
          const why = `幅 ${width}・${c.label}`;
          expect(g, `${why}: 並べる箱がある`).not.toBeNull();
          if (!g) return;
          expect(g.declared, `${why}: 印の列数`).toBe(c.cols);
          expect(g.count, `${why}: 並んだ個数`).toBe(c.type === "area" && c.variant === "list" ? c.n : c.n);
          expect(g.right, `${why}: 右にはみ出さない`).toBeLessThanOrEqual(g.boxRight + 1);
          expect(g.minW, `${why}: 幅が小さすぎない`).toBeGreaterThanOrEqual(width <= 390 ? 60 : 90);
          if (width < 768) {
            // スマホ: 取引先・地名の一覧は 2 列(1 個・列数 1 のときは 1 列)・そのほかは 1 列
            const two = (c.sel === ".lp-ind-cl" || c.sel === ".lp-ind-plain") && c.cols > 1;
            expect(g.first, `${why}: スマホの 1 段目の個数`).toBe(two ? Math.min(2, c.n) : 1);
          }
          if (width === 1100) {
            expect(g.first, `${why}: 1 段目の個数(列数 ${c.cols})`).toBe(Math.min(c.cols, c.n));
            // 余った段(並べる箱が flex のもの)は、箱の中央
            if (c.flow && c.n > c.cols) expect(Math.abs(g.lastL - g.boxLeft - (g.boxRight - g.lastR)), `${why}: 最後の段は中央`).toBeLessThanOrEqual(2);
          }
        });
      }
    }
  });
});

// ---- 見出しの型・0 個 ----

test.describe("見出しの型(英字ラベル・章の番号)と、項目 0 個", () => {
  const eyebrows = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-lp-root] section.lp-ind")].map((s) => ({ type: s.className.match(/lp-ind-(\w+)/)?.[1] ?? "", label: s.querySelector(".lp-eyebrow")?.textContent ?? null, chn: s.style.getPropertyValue("--lp-chn").trim() || null, hasLead: Boolean(s.querySelector(".lp-lead")) })),
    );
  /** 見出しの型のためのページ。over は、セクション id ごとの上書き */
  const page1 = (over: Record<string, Record<string, unknown>> = {}) => [
    sec("hero", "h", "center"),
    sec("concept", "c1", "center", { heading: "コンセプト", body: "短い文章です。" }),
    sec("service", "s1", "cards", { heading: "サービス一覧", lead: "あ", items: [svcItem(0)], ...over.s1 }),
    sec("notes", "n1", "box", { heading: "ご注意", lead: "い", items: [noteItem(0)], ...over.n1 }),
    sec("area", "a1", "tags", { heading: "対応エリア", lead: "う", groups: [group(0, 3)], ...over.a1 }),
    sec("clients", "k1", "names", { heading: "取引先", lead: "え", items: [clientItem(0)], ...over.k1 }),
  ];
  test("空の英字ラベルは自動(SERVICE・NOTICE・AREA・CLIENTS)。力強いは「1・2…」の連番・ほかは番号なし", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", page1(), THEME("bold"));
    await preview(page, "styleAll", 1100);
    const rows = await eyebrows(page);
    expect(rows.map((r) => r.label)).toEqual(["SERVICE", "NOTICE", "AREA", "CLIENTS"]);
    expect(rows.map((r) => r.chn)).toEqual(["2", "3", "4", "5"]); // concept が 1(メインビジュアルは数えない)
    await install("styleAll", page1({ s1: { eyebrow: "MENU" } }), THEME("natural"));
    await preview(page, "styleAll", 1100);
    expect((await eyebrows(page)).map((r) => r.label)).toEqual(["MENU", "NOTICE", "AREA", "CLIENTS"]);
  });

  test("項目が 0 個(空の項目だけ)のセクションは公開ページに出ず、章の番号にも数えない", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", page1({ n1: { items: [{ title: "", body: "", important: true }] }, a1: { groups: [{ label: "まとまり", note: "", places: "" }] } }), THEME("bold"));
    await preview(page, "styleAll", 1100);
    const rows = await eyebrows(page);
    expect(rows.map((r) => r.type)).toEqual(["service", "clients"]);
    expect(rows.map((r) => r.chn)).toEqual(["2", "3"]); // concept 1・service 2・clients 3
  });

  test("空の項目は出さず、残った個数で列数を決め直す(3 個のうち 1 個が空 → 2 個 = 2 列)", async ({ page }) => {
    await resetPage("styleAll");
    const items = [svcItem(0), { name: "", desc: "", tags: ["", "", "", ""], image: null }, svcItem(2)];
    await install("styleAll", [sec("hero", "h", "center"), sec("service", "s1", "cards", { heading: "サービス一覧", items })], THEME("natural"));
    await preview(page, "styleAll", 1100);
    const r = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("section.lp-ind .lp-ind-flex")!;
      return { cols: el.getAttribute("data-lp-cols"), kids: el.children.length };
    });
    expect(r).toEqual({ cols: "2", kids: 2 });
  });

  test("従来方式(スタイルなし)のページでも、はみ出さず、札・マーク・カードが見える。印(data-lp-k)は付かない", async ({ page }) => {
    test.setTimeout(120_000);
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), ...matrix()], { style: undefined, font: "sans" });
    for (const width of WIDTHS) {
      await preview(page, "styleAll", width);
      await page.addStyleTag({ content: FREEZE });
      const r = await measure(page);
      expect(r.overflowX, `幅 ${width}: 横スクロール`).toBeLessThanOrEqual(0);
      for (const s of r.sections) {
        expect(s.right, `幅 ${width} ${s.id}`).toBeLessThanOrEqual(width + 0.5);
        expect(s.overlap, `幅 ${width} ${s.id}: 重ならない`).toEqual([]);
      }
    }
    await preview(page, "styleAll", 1100);
    const legacy = await page.evaluate(() => {
      const root = document.querySelector("[data-lp-root]")!;
      const tag = root.querySelector<HTMLElement>(".lp-ind-tag");
      const mark = root.querySelector<HTMLElement>(".lp-ind-mark");
      const card = root.querySelector<HTMLElement>(".lp-ind-scard");
      const bg = (e: HTMLElement | null) => (e ? getComputedStyle(e).backgroundColor : "");
      return { styled: root.hasAttribute("data-lp-style"), k: root.querySelectorAll("section.lp-ind [data-lp-k]").length, tagBorder: tag ? getComputedStyle(tag).borderTopColor : "", markBorder: mark ? getComputedStyle(mark).borderTopColor : "", cardBg: bg(card), cardR: card ? getComputedStyle(card).borderTopLeftRadius : "" };
    });
    expect(legacy.styled).toBe(false);
    expect(legacy.k, "従来方式には役割の印が付かない").toBe(0);
    expect(legacy.tagBorder).not.toBe("rgba(0, 0, 0, 0)");
    expect(legacy.markBorder).not.toBe("rgba(0, 0, 0, 0)");
    expect(legacy.cardBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(parseFloat(legacy.cardR)).toBeGreaterThan(0);
  });
});

// ---- PR #20 の修正(レビューの指摘 13 件のうち、見た目・公開ページの確かめ) ----

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };
/** 最初の一致の箱(ページの座標) */
const box = (page: Page, sel: string, nth = 0) =>
  page.locator(sel).nth(nth).evaluate((el): Box => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  });
const near = (a: number, b: number, tol = 1.5) => Math.abs(a - b) <= tol;

async function showAt(page: Page, sections: ReturnType<typeof sec>[], width: number, theme: Record<string, unknown> = THEME("natural")) {
  await install("styleAll", [sec("hero", "h", "center"), ...sections], theme);
  await preview(page, "styleAll", width);
  await page.addStyleTag({ content: FREEZE });
}

test.describe("レビューの指摘(コードレビュー・QA・デザイン): 公開と同じ描き方(プレビュー)", () => {
  test("注意事項: 重要で題が空・本文だけの項目にも「重要」の札が、本文の上・左端に出る(3 案とも)。完全に空の項目は出ない", async ({ page }) => {
    await resetPage("styleAll");
    const items = [{ title: "", body: "前日までにご連絡ください。", important: true }, { title: "通常", body: "通常のご案内", important: false }, { title: "", body: "", important: true }];
    await showAt(page, ["box", "cards", "accordion"].map((v, i) => sec("notes", `n${i}`, v, { items })), 390);
    const rows = await page.locator("section.lp-ind-notes").evaluateAll((els) =>
      els.map((el) => {
        const tag = el.querySelector<HTMLElement>(".lp-ind-tag-imp");
        const p = [...el.querySelectorAll<HTMLElement>("p")].find((x) => x.textContent?.includes("前日まで"));
        const t = tag?.getBoundingClientRect();
        const b = p?.getBoundingClientRect();
        return { tags: el.querySelectorAll(".lp-ind-tag-imp").length, above: t && b ? b.top - t.bottom : null, leftGap: t && b ? Math.abs(t.left - b.left) : null };
      }),
    );
    expect(rows.map((r) => r.tags), "札は、重要の本文だけの項目に 1 つずつ").toEqual([1, 1, 1]);
    for (const [i, r] of rows.entries()) {
      expect(r.above, `案 ${i}: 札は本文の上`).not.toBeNull();
      expect(r.above!, `案 ${i}: 札は本文の上(重ならない)`).toBeGreaterThanOrEqual(-1);
      expect(r.leftGap!, `案 ${i}: 札は本文と同じ左端`).toBeLessThanOrEqual(1.5);
    }
    // 完全に空の項目(重要つき)は出ない: 札は上の 1 つだけ(= 空の項目に札が付かない)で、2 つの本文が出る
    const texts = await page.locator("section.lp-ind-notes").evaluateAll((els) => els.map((el) => ["前日まで", "通常のご案内"].map((s) => (el.textContent ?? "").includes(s))));
    expect(texts, "本文の入った 2 項目が出る").toEqual([[true, true], [true, true], [true, true]]);
  });

  test("対応エリア: 長い地名(12 字を超える)も全文が出て、折り返す。320 でもはみ出さない(3 案)", async ({ page }) => {
    await resetPage("styleAll");
    const place = "神奈川県横浜市青葉区あざみ野";
    const long = "あ".repeat(30);
    const groups = [{ label: "主な対応エリア", note: "", places: `${place}、${long}、東京都` }];
    for (const width of [320, 390, 1100]) {
      await showAt(page, ["tags", "tiers", "list"].map((v, i) => sec("area", `a${i}`, v, { groups })), width);
      const rows = await page.locator("section.lp-ind-area").evaluateAll((els) =>
        els.map((el) => {
          const items = [...el.querySelectorAll<HTMLElement>("ul li:not(:has(li))")].map((li) => ({ text: li.textContent ?? "", right: li.getBoundingClientRect().right, h: li.getBoundingClientRect().height, sw: li.scrollWidth - li.clientWidth }));
          return { items, secRight: el.getBoundingClientRect().right };
        }),
      );
      for (const [i, r] of rows.entries()) {
        expect(r.items.map((x) => x.text), `幅 ${width} 案 ${i}: 全文`).toEqual([place, long, "東京都"]);
        for (const x of r.items) {
          expect(x.right, `幅 ${width} 案 ${i}: 右にはみ出さない`).toBeLessThanOrEqual(width + 0.5);
          expect(x.sw, `幅 ${width} 案 ${i}: 文字が箱からはみ出さない`).toBeLessThanOrEqual(1);
        }
        if (width === 320) expect(r.items[1].h, `案 ${i}: 30 字は折り返して 2 行以上`).toBeGreaterThan(32);
      }
    }
  });

  test("サービス一覧(カード): スマホは項目の数に関係なく、マーク 48px が左・文章が右。PC は 1 件のときだけ横並び。切り替わりは 768px だけ", async ({ page }) => {
    await resetPage("styleAll");
    const read = () =>
      page.locator(".lp-ind-scard").evaluateAll((els) =>
        els.map((el) => {
          const m = el.querySelector<HTMLElement>(".lp-ind-mark")!.getBoundingClientRect();
          const b = el.querySelector<HTMLElement>(".lp-ind-sbody")!.getBoundingClientRect();
          return { dir: getComputedStyle(el).flexDirection, markW: m.width, markH: m.height, beside: m.right <= b.left + 1 && Math.abs(m.top - b.top) <= 6, above: m.bottom <= b.top + 1 };
        }),
      );
    for (const n of [1, 2, 3, 5]) {
      await showAt(page, [sec("service", "sv", "cards", { items: Array.from({ length: n }, (_, i) => svcItem(i)) })], 390);
      const rows = await read();
      expect(rows, `390・${n} 個`).toHaveLength(n);
      for (const r of rows) {
        expect([r.dir, r.beside, r.markW, r.markH], `390・${n} 個: マークが左・文章が右`).toEqual(["row", true, 48, 48]);
      }
    }
    // 切り替わりは 768px だけ: 767 = スマホ(3 個でも横並び)・768 = PC(3 個は縦・1 個は横並び)
    await showAt(page, [sec("service", "sv", "cards", { items: [0, 1, 2].map((i) => svcItem(i)) })], 767);
    expect((await read()).map((r) => r.dir)).toEqual(["row", "row", "row"]);
    await showAt(page, [sec("service", "sv", "cards", { items: [0, 1, 2].map((i) => svcItem(i)) })], 768);
    const pc = await read();
    expect(pc.map((r) => [r.dir, r.above])).toEqual([["column", true], ["column", true], ["column", true]]);
    await showAt(page, [sec("service", "sv", "cards", { items: [svcItem(0)] })], 768);
    expect((await read())[0].dir).toBe("row");
  });

  test("サービス一覧(カード・写真)・注意事項(カード)・対応エリア(段つき): 1 件は最大 560px を中央。1 件のカード・写真つきは PC で横並び・写真つきは左 50%・4:3", async ({ page }) => {
    await resetPage("styleAll");
    const one = [
      sec("service", "s1", "cards", { items: [svcItem(0)] }),
      sec("service", "s2", "photo", { items: [svcItem(0, true)] }),
      sec("notes", "n1", "cards", { items: [noteItem(0)] }),
      sec("area", "a1", "tiers", { groups: [group(0, 4)] }),
    ];
    await showAt(page, one, 1100);
    const got = await page.locator("section.lp-ind").evaluateAll((els) =>
      els.map((el) => {
        const li = el.querySelector<HTMLElement>(".lp-ind-flex > li")!;
        const r = li.getBoundingClientRect();
        const face = li.querySelector<HTMLElement>(".lp-ind-face")?.getBoundingClientRect();
        const text = li.querySelector<HTMLElement>(".lp-ind-sbody")?.getBoundingClientRect();
        return { width: r.width, center: (r.left + r.right) / 2, dir: getComputedStyle(li).flexDirection, face: face ? { w: face.width, h: face.height, right: face.right, left: face.left } : null, textLeft: text?.left ?? null, liLeft: r.left };
      }),
    );
    for (const [i, g] of got.entries()) {
      expect(g.width, `項目 ${i}: 幅は 560px`).toBeCloseTo(560, 0);
      expect(near(g.center, 550), `項目 ${i}: 中央`).toBe(true);
    }
    expect(got[0].dir).toBe("row");
    expect(got[1].dir).toBe("row");
    expect(got[1].face!.w, "写真は左 50%").toBeCloseTo(560 / 2, 0);
    expect(got[1].face!.h / got[1].face!.w, "写真は 4:3").toBeCloseTo(3 / 4, 2);
    expect(got[1].face!.left, "写真は左端").toBeCloseTo(got[1].liLeft, 0);
    expect(got[1].textLeft!, "文章は写真の右").toBeGreaterThanOrEqual(got[1].face!.right - 1);
    // 注意事項の囲み(box)は 640px のまま
    await showAt(page, [sec("notes", "n2", "box", { items: [noteItem(0)] })], 1100);
    expect((await box(page, ".lp-ind-nbox")).width).toBeCloseTo(640, 0);
    // 2 件以上のカード・写真つきは縦のまま(PC)・写真つきのスマホは縦
    await showAt(page, [sec("service", "s3", "photo", { items: [svcItem(0, true), svcItem(1, true)] })], 1100);
    expect(await page.locator(".lp-ind-pcard").evaluateAll((els) => els.map((e) => getComputedStyle(e).flexDirection))).toEqual(["column", "column"]);
    await showAt(page, [sec("service", "s4", "photo", { items: [svcItem(0, true)] })], 390);
    expect(await page.locator(".lp-ind-pcard").evaluate((e) => getComputedStyle(e).flexDirection)).toBe("column");
    await showAt(page, [sec("service", "s5", "photo", { items: [svcItem(0, true)] })], 767);
    expect(await page.locator(".lp-ind-pcard").evaluate((e) => getComputedStyle(e).flexDirection), "767 は縦").toBe("column");
    await showAt(page, [sec("service", "s5", "photo", { items: [svcItem(0, true)] })], 768);
    expect(await page.locator(".lp-ind-pcard").evaluate((e) => getComputedStyle(e).flexDirection), "768 は横").toBe("row");
  });

  test("対応エリア(タグ): 段が 1 つのときは最大 760px を中央。2 つ以上は広いまま", async ({ page }) => {
    await resetPage("styleAll");
    await showAt(page, [sec("area", "a1", "tags", { groups: [group(0, 6)] })], 1100);
    const one = await box(page, ".lp-ind-arows");
    expect(one.width).toBeLessThanOrEqual(760.5);
    expect(near((one.left + one.right) / 2, 550)).toBe(true);
    await showAt(page, [sec("area", "a1", "tags", { groups: [group(0, 6), group(1, 3)] })], 1100);
    expect((await box(page, ".lp-ind-arows")).width).toBeGreaterThan(760.5);
  });

  test("対応エリア(一覧): 地名 8 か所 = PC は 4 列 × 2 行・40 か所 = 4 列 × 10 行・スマホは 2 列", async ({ page }) => {
    await resetPage("styleAll");
    const grid = () =>
      page.locator(".lp-ind-plain").evaluate((el) => {
        const tops = [...el.children].map((c) => Math.round(c.getBoundingClientRect().top));
        const lefts = [...el.children].map((c) => Math.round(c.getBoundingClientRect().left));
        return { cols: new Set(lefts).size, rows: new Set(tops).size, declared: el.getAttribute("data-lp-cols") };
      });
    for (const [n, cols, rows] of [[8, 4, 2], [40, 4, 10]] as const) {
      await showAt(page, [sec("area", "a1", "list", { groups: [group(0, n)] })], 1100);
      expect(await grid(), `PC・${n} か所`).toEqual({ cols, rows, declared: String(cols) });
    }
    await showAt(page, [sec("area", "a1", "list", { groups: [group(0, 8)] })], 390);
    expect(await grid(), "スマホ・8 か所").toMatchObject({ cols: 2, rows: 4 });
    await showAt(page, [sec("area", "a1", "list", { groups: [group(0, 40)] })], 390);
    expect(await grid(), "スマホ・40 か所").toMatchObject({ cols: 2, rows: 20 });
  });
});

test.describe("取引先(ロゴ・名前・種別ごと)", () => {
  test("ロゴの枠: 名前が 24 字でロゴが無い項目も、どの幅(320 を含む)・5 つのスタイルで切れない。枠の中は縦に動かない・同じ段の枠は同じ高さ", async ({ page }) => {
    test.setTimeout(180_000);
    await resetPage("styleAll");
    const cjk = "株式会社あいうえおかきくけこさしすせそたちつてと"; // 24 字
    const ascii = "ABCDEFGHIJKLMNOPQRSTUVWX"; // 24 字(切れ目の無い英字)
    expect([...cjk]).toHaveLength(24);
    const items = [
      { name: "ロゴあり 1", kind: "", logo: PIXEL },
      { name: cjk, kind: "", logo: null },
      { name: ascii, kind: "", logo: null },
      { name: "ロゴあり 2", kind: "", logo: PIXEL },
      { name: "短い", kind: "", logo: null },
    ];
    for (const style of LP_STYLE_IDS) {
      for (const width of [320, 390, 1100]) {
        await showAt(page, [sec("clients", "k1", "logos", { items })], width, THEME(style));
        const tiles = await page.locator(".lp-ind-ltile").evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            const inner = [...el.querySelectorAll<HTMLElement>("*")].map((c) => c.getBoundingClientRect());
            return { top: Math.round(r.top), h: r.height, w: r.width, sh: el.scrollHeight - el.clientHeight, sw: el.scrollWidth - el.clientWidth, oy: getComputedStyle(el).overflowY, textInside: inner.every((c) => c.top >= r.top - 1 && c.bottom <= r.bottom + 1 && c.left >= r.left - 1 && c.right <= r.right + 1) };
          }),
        );
        const why = `${style}・幅 ${width}`;
        expect(tiles, why).toHaveLength(5);
        for (const [i, t] of tiles.entries()) {
          expect(t.sh, `${why}・枠 ${i}: 縦に切れない(動かない)`).toBeLessThanOrEqual(1);
          expect(t.sw, `${why}・枠 ${i}: 横に切れない`).toBeLessThanOrEqual(1);
          expect(["visible", "clip"].includes(t.oy), `${why}・枠 ${i}: 縦に動く枠にしない(${t.oy})`).toBe(true);
          expect(t.textInside, `${why}・枠 ${i}: 中身が枠の中`).toBe(true);
        }
        const byRow = new Map<number, number[]>();
        for (const t of tiles) byRow.set(t.top, [...(byRow.get(t.top) ?? []), t.h]);
        for (const [top, hs] of byRow) expect(Math.max(...hs) - Math.min(...hs), `${why}・段 ${top}: 同じ高さ`).toBeLessThanOrEqual(1);
      }
    }
  });

  test("スマホ(2 列)で余った最後の項目は左。PC の最後の段は中央のまま(名前・ロゴ)", async ({ page }) => {
    await resetPage("styleAll");
    for (const [variant, logo] of [["names", false], ["logos", true]] as const) {
      for (const n of [3, 5, 7]) {
        await showAt(page, [sec("clients", "k1", variant, { items: Array.from({ length: n }, (_, i) => clientItem(i, logo)) })], 390);
        const sp = await page.locator(".lp-ind-cl").evaluate((el) => {
          const kids = [...el.children].map((c) => c.getBoundingClientRect());
          const last = kids[kids.length - 1];
          const first = kids[0];
          return { lastLeft: last.left, firstLeft: first.left, cols: new Set(kids.map((k) => Math.round(k.left))).size };
        });
        expect(sp.cols, `${variant} ${n}: スマホは 2 列`).toBe(2);
        expect(near(sp.lastLeft, sp.firstLeft), `${variant} ${n}: 余った最後の項目は左`).toBe(true);
      }
      await showAt(page, [sec("clients", "k1", variant, { items: Array.from({ length: 5 }, (_, i) => clientItem(i, logo)) })], 1100);
      const pc = await page.locator(".lp-ind-cl").evaluate((el) => {
        const b = el.getBoundingClientRect();
        const kids = [...el.children].map((c) => c.getBoundingClientRect());
        const last = kids[kids.length - 1];
        return { gapL: last.left - b.left, gapR: b.right - last.right };
      });
      expect(near(pc.gapL, pc.gapR, 2), `${variant}: PC の最後の段は中央`).toBe(true);
      await showAt(page, [sec("clients", "k1", variant, { items: [clientItem(0, logo)] })], 390);
      const one = await page.locator(".lp-ind-cl > li").evaluate((li) => {
        const r = li.getBoundingClientRect();
        return (r.left + r.right) / 2;
      });
      expect(near(one, 195, 2), `${variant}: 1 件はスマホでも中央`).toBe(true);
    }
  });

  test("種類別: 種別なしのグループは最後で、見出し「その他」は、ほかに種別があるときだけ。グループの間は 40px 以上", async ({ page }) => {
    await resetPage("styleAll");
    const mixed = [
      { name: "甲社", kind: "", logo: null },
      { name: "乙社", kind: "法人", logo: null },
      { name: "丙市", kind: "自治体", logo: null },
      { name: "丁社", kind: "法人", logo: null },
    ];
    const groups = () =>
      page.locator(".lp-ind-kgrp").evaluateAll((els) => els.map((el) => ({ head: el.querySelector("h3")?.textContent ?? null, names: [...el.querySelectorAll("li")].map((l) => l.textContent), top: el.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom, left: el.getBoundingClientRect().left })));
    await showAt(page, [sec("clients", "k1", "kinds", { items: mixed })], 390);
    const sp = await groups();
    expect(sp.map((g) => g.head)).toEqual(["法人", "自治体", "その他"]);
    expect(sp[2].names).toEqual(["甲社"]);
    expect(sp[1].top - sp[0].bottom, "スマホ: 1・2 番目の間").toBeGreaterThanOrEqual(40 - 0.5);
    expect(sp[2].top - sp[1].bottom, "スマホ: 2・3 番目の間").toBeGreaterThanOrEqual(40 - 0.5);
    await showAt(page, [sec("clients", "k1", "kinds", { items: mixed })], 1100);
    const pc = await groups();
    expect(pc.map((g) => g.head)).toEqual(["法人", "自治体", "その他"]);
    expect(pc[2].top - Math.max(pc[0].bottom, pc[1].bottom), "PC: 段の間").toBeGreaterThanOrEqual(40 - 0.5);
    expect(pc[1].left - pc[0].left, "PC: 2 段組").toBeGreaterThan(300);
    // 種別がひとつも無い・種別が 1 つだけで、種別なしの項目が無い: 見出し「その他」は出ない
    await showAt(page, [sec("clients", "k1", "kinds", { items: [{ name: "甲社", kind: "", logo: null }, { name: "乙社", kind: "", logo: null }] })], 1100);
    expect((await groups()).map((g) => g.head)).toEqual([null]);
    await showAt(page, [sec("clients", "k1", "kinds", { items: [{ name: "乙社", kind: "法人", logo: null }] })], 1100);
    expect((await groups()).map((g) => g.head)).toEqual(["法人"]);
  });
});

test.describe("従来方式(スタイルなし)のページ: サービスの一覧・対応エリアの行に、上下 16px", () => {
  const rows = (page: Page, width: number) =>
    page.evaluate((width) => {
      const q = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].map((el) => ({ t: getComputedStyle(el).paddingTop, b: getComputedStyle(el).paddingBottom }));
      const probe = document.createElement("div");
      document.querySelector("[data-lp-root]")!.append(probe);
      probe.style.paddingTop = `var(${width >= 768 ? "--lp-row-pad-pc" : "--lp-row-pad-sp"}, 0px)`; // 切り替えは 768px(スマホ幅の token は sp)
      const token = getComputedStyle(probe).paddingTop;
      probe.remove();
      return { srow: q(".lp-ind-srow"), arow: q(".lp-ind-arow"), token };
    }, width);
  const content = () => [
    sec("hero", "h", "center"),
    sec("service", "sl", "list", { items: [svcItem(0), svcItem(1)] }),
    sec("area", "at", "tags", { groups: [group(0, 3), group(1, 2)] }),
    sec("area", "al", "list", { groups: [group(0, 3), group(1, 2)] }),
  ];
  test("スタイルなし: 16px。スタイルあり(natural・bold)は変わらない(スタイルの行の余白のまま)", async ({ page }) => {
    await resetPage("styleAll");
    for (const width of [390, 1100]) {
      await install("styleAll", content(), { style: undefined, font: "sans" });
      await preview(page, "styleAll", width);
      const legacy = await rows(page, width);
      expect(legacy.srow).toHaveLength(2);
      expect(legacy.arow).toHaveLength(4);
      for (const r of [...legacy.srow, ...legacy.arow]) expect([r.t, r.b], `従来方式・幅 ${width}`).toEqual(["16px", "16px"]);
      for (const style of ["natural", "bold"]) {
        await install("styleAll", content(), THEME(style));
        await preview(page, "styleAll", width);
        const styled = await rows(page, width);
        for (const r of [...styled.srow, ...styled.arow]) {
          expect([r.t, r.b], `${style}・幅 ${width}: スタイルの行の余白(${styled.token})のまま`).toEqual([styled.token, styled.token]);
        }
      }
    }
  });
});

test.describe("公開ページ(本物の公開と同じ配信)", () => {
  const SLUG = "t-ind-pr20";
  test("注意事項の「重要」の札(題が空・本文だけ)と、長い地名の全文が、公開ページに出る", async ({ page, request }) => {
    const base = pageDoc("styleAll");
    const body = "前日までにご連絡ください。";
    const place = "神奈川県横浜市青葉区あざみ野";
    const doc = { ...base, theme: { ...base.theme, ...THEME("natural") }, sections: [sec("hero", "h", "center"), sec("notes", "n1", "box", { items: [{ title: "", body, important: true }, { title: "", body: "", important: true }] }), sec("area", "a1", "tags", { groups: [{ label: "主な対応エリア", note: "", places: `${place}、${place}` }] })] };
    const c = await openDb();
    await c.execute({ sql: "delete from lp_pages where slug = ?", args: [SLUG] });
    await c.execute({ sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)", args: ["公開の確認(業種)", SLUG, JSON.stringify(doc), JSON.stringify(doc), new Date().toISOString(), new Date().toISOString()] });
    c.close();
    try {
      const html = await (await request.get(`/${SLUG}`)).text();
      expect(html).toContain("lp-ind-tag-imp");
      expect(html).toContain(`>${place}<`);
      await page.setViewportSize({ width: 390, height: 900 });
      await page.goto(`/${SLUG}`);
      await expect(page.locator("section.lp-ind-notes")).toBeVisible();
      await page.addStyleTag({ content: FREEZE });
      expect(await page.locator("section.lp-ind-notes .lp-ind-tag-imp").count()).toBe(1);
      expect(await page.locator("section.lp-ind-area .lp-ind-chips li").allTextContents()).toEqual([place]);
      const m = await page.evaluate(() => {
        const tag = document.querySelector(".lp-ind-notes .lp-ind-tag-imp")!.getBoundingClientRect();
        const p = [...document.querySelectorAll<HTMLElement>(".lp-ind-notes p")].find((x) => x.textContent?.includes("前日まで"))!.getBoundingClientRect();
        return { above: p.top - tag.bottom, leftGap: Math.abs(tag.left - p.left), over: document.documentElement.scrollWidth - window.innerWidth };
      });
      expect(m.above).toBeGreaterThanOrEqual(-1);
      expect(m.leftGap).toBeLessThanOrEqual(1.5);
      expect(m.over).toBeLessThanOrEqual(0);
    } finally {
      const d = await openDb();
      await d.execute({ sql: "delete from lp_pages where slug = ?", args: [SLUG] });
      d.close();
    }
  });
});

// コードレビュアーの 4 つの確認(review-findings.spec.ts から。同じ入力・同じ期待)
test.describe("コードレビューの指摘の確認(4 件)", () => {
  test("重要で題が空・本文だけの注意事項に、文字の札(重要)が出る(box・cards・accordion = 各 1)", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", ["box", "cards", "accordion"].map((v, i) => sec("notes", `n${i}`, v, { items: [{ title: "", body: "前日までにご連絡ください。", important: true }, { title: "通常", body: "通常のご案内", important: false }] })), THEME("natural"));
    await preview(page, "styleAll", 390);
    await page.addStyleTag({ content: FREEZE });
    const rows = await page.locator("section.lp-ind-notes").evaluateAll((els) => els.map((el) => ({ important: el.querySelectorAll(".lp-ind-tag-imp").length })));
    expect(rows.map((r) => r.important)).toEqual([1, 1, 1]);
  });
  test("長い地名「神奈川県横浜市青葉区あざみ野」は、切れずに全文が出る", async ({ page }) => {
    const place = "神奈川県横浜市青葉区あざみ野";
    await resetPage("styleAll");
    await install("styleAll", [sec("area", "a1", "tags", { groups: [{ label: "主な対応エリア", note: "", places: place }] })], THEME("natural"));
    await preview(page, "styleAll", 390);
    await page.addStyleTag({ content: FREEZE });
    expect(await page.locator(".lp-ind-chips").textContent()).toBe(place);
  });
  test("サービス一覧(カード)1 件: スマホも PC もマークが左・文章が右(flex-direction: row)", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("service", "s1", "cards", { items: [svcItem(0)] })], THEME("natural"));
    const dirs: string[] = [];
    for (const w of [390, 1100]) {
      await preview(page, "styleAll", w);
      await page.addStyleTag({ content: FREEZE });
      dirs.push(await page.locator(".lp-ind-scard").evaluate((el) => getComputedStyle(el).flexDirection));
    }
    expect(dirs).toEqual(["row", "row"]);
  });
  test("サービス一覧(写真つき)1 件の PC: 左右に割る(flex-direction: row)", async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("service", "s1", "photo", { items: [svcItem(0, true)] })], THEME("natural"));
    await preview(page, "styleAll", 1100);
    await page.addStyleTag({ content: FREEZE });
    expect(await page.locator(".lp-ind-pcard").evaluate((el) => getComputedStyle(el).flexDirection)).toBe("row");
  });
});

// 写真(PR の確認用): INDUSTRY_FIX_SHOTS にフォルダーを渡すと、このレビューの指摘の場面を、幅 390・1100 で書き出す(直す前と後を並べるため)。渡さなくても、どの場面も横にはみ出さないことは確かめる
test.describe("レビューの指摘の場面: どの場面も、幅 390・1100 で横にはみ出さない", () => {
  const cjk = "株式会社あいうえおかきくけこさしすせそたち";
  const scenes: { name: string; sections: ReturnType<typeof sec>[]; theme?: Record<string, unknown> }[] = [
    { name: "01-notes-important-bodyonly", sections: ["box", "cards", "accordion"].map((v, i) => sec("notes", `n${i}`, v, { items: [{ title: "", body: "前日までにご連絡ください。", important: true }, { title: "通常", body: "通常のご案内", important: false }, { title: "", body: "", important: true }] })) },
    { name: "02-area-long-place", sections: ["tags", "tiers", "list"].map((v, i) => sec("area", `a${i}`, v, { groups: [{ label: "主な対応エリア", note: "", places: "神奈川県横浜市青葉区あざみ野、東京都、あ".concat("あ".repeat(29)) }] })) },
    { name: "03-service-cards-n1", sections: [sec("service", "s1", "cards", { items: [svcItem(0)] })] },
    { name: "04-service-cards-n3", sections: [sec("service", "s1", "cards", { items: [0, 1, 2].map((i) => svcItem(i)) })] },
    { name: "05-service-photo-n1", sections: [sec("service", "s1", "photo", { items: [svcItem(0, true)] })] },
    { name: "06-notes-cards-n1", sections: [sec("notes", "n1", "cards", { items: [noteItem(0)] })] },
    { name: "07-area-tiers-n1", sections: [sec("area", "a1", "tiers", { groups: [group(0, 4)] })] },
    { name: "08-area-tags-1group", sections: [sec("area", "a1", "tags", { groups: [group(0, 6)] })] },
    { name: "09-area-list-8", sections: [sec("area", "a1", "list", { groups: [group(0, 8)] })] },
    { name: "10-area-list-40", sections: [sec("area", "a1", "list", { groups: [group(0, 40)] })] },
    { name: "11-clients-24char-nologo", sections: [sec("clients", "k1", "logos", { items: [{ name: cjk, kind: "", logo: null }, { name: "ロゴあり", kind: "", logo: PIXEL }, { name: "ABCDEFGHIJKLMNOPQRSTUVWX", kind: "", logo: null }, { name: "短い", kind: "", logo: null }] })] },
    { name: "12-clients-names-n5", sections: [sec("clients", "k1", "names", { items: Array.from({ length: 5 }, (_, i) => clientItem(i)) })] },
    { name: "13-clients-logos-n5", sections: [sec("clients", "k1", "logos", { items: Array.from({ length: 5 }, (_, i) => clientItem(i, true)) })] },
    { name: "14-clients-kinds", sections: [sec("clients", "k1", "kinds", { items: [{ name: "甲社", kind: "", logo: null }, { name: "乙社", kind: "法人", logo: null }, { name: "丙市", kind: "自治体", logo: null }, { name: "丁社", kind: "法人", logo: null }] })] },
    { name: "15-legacy-rows", sections: [sec("service", "sl", "list", { items: [svcItem(0), svcItem(1)] }), sec("area", "at", "tags", { groups: [group(0, 3), group(1, 2)] }), sec("area", "al", "list", { groups: [group(0, 3), group(1, 2)] })], theme: { style: undefined, font: "sans" } },
  ];
  test("15 の場面 × 幅 390・1100", async ({ page }) => {
    test.setTimeout(180_000);
    await resetPage("styleAll");
    const dir = process.env.INDUSTRY_FIX_SHOTS;
    if (dir) mkdirSync(dir, { recursive: true });
    const over: string[] = [];
    for (const sc of scenes) {
      for (const width of [390, 1100]) {
        await showAt(page, sc.sections, width, sc.theme);
        if (dir) {
          await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important}" });
          const secs = page.locator("[data-lp-root] section.lp-ind");
          for (let i = 0; i < (await secs.count()); i++) await secs.nth(i).screenshot({ path: join(dir, `${sc.name}-${i}-${width}.png`) });
        }
        const x = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (x > 0) over.push(`${sc.name}・幅 ${width}: ${x}px`);
      }
    }
    expect(over, "横にはみ出す場面がない").toEqual([]);
  });
});
