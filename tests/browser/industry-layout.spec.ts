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
import { expect, resetPage, test } from "./fixtures";
import { clientItem, FREEZE, group, matrix, noteItem, svcItem, THEME, TYPES, VARIANTS, WIDTHS } from "./industry-docs";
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
  for (const n of [1, 2, 3, 5, 11, 12, 13, 40]) add({ type: "area", variant: "list", n, cols: areaListCols(n), sel: ".lp-ind-plain", flow: false, section: sec("area", `al${n}`, "list", { groups: [group(0, n)] }) });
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
