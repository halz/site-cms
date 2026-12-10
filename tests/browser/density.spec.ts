// 余白と帯のリズム(P6a)を、本物の Chromium で確かめる:
//  ・セクションの上下の余白(計算後の padding)が、密度 × 内容の量(短い・通常・compact・merge)の値どおり(幅 390・1100)
//  ・帯の色(計算後の背景色)が a・b と交互になり、カード・札はその反対の色。自分の色のセクションには帯が付かない
//  ・文字・補助文字・リンク・ボタンの色が、帯の上でも 4.5:1 以上(5 スタイル × 色の決め方 40 通り)
//  ・従来方式(スタイルなし)のページには、余白・帯の印が 1 つも付かない
//  ・並べるカードの間(項目の間)が密度で変わり、どの幅でも横にはみ出さない
//  ・重ね描きしている「項目の番号の箱」(01・02…)が横に伸びない(和・クラシックのカード)
import type { Page } from "@playwright/test";
import { ALL_COLORS } from "@/lp/core/__tests__/colors";
import { LP_DENSITIES, LP_DENSITY_IDS, LP_STYLE_IDS, type LpDensity, styledColors } from "@/lp/core/style";
import { expect, resetPage, test } from "./fixtures";
import { PIXEL_URL } from "./pixel";
import { EXPECT, install, preview, rhythmSections, sec, setStyleAll, words } from "./rhythm-docs";

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
};

/** セクション(data-lp-k=sec の要素)ごとの、印と計算後の padding・背景色・カードの背景色 */
async function readSections(page: Page) {
  return page.evaluate(() => {
    const out: { size: string | null; band: string | null; merge: boolean; compact: boolean; top: number; bottom: number; bg: string; card: string | null }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")) {
      const cs = getComputedStyle(el);
      const card = el.querySelector<HTMLElement>("[data-lp-k~='card']");
      out.push({
        size: el.getAttribute("data-lp-size"),
        band: el.getAttribute("data-lp-band"),
        merge: el.hasAttribute("data-lp-merge"),
        compact: el.hasAttribute("data-lp-compact"),
        top: parseFloat(cs.paddingTop),
        bottom: parseFloat(cs.paddingBottom),
        bg: cs.backgroundColor,
        card: card ? getComputedStyle(card).backgroundColor : null,
      });
    }
    return out;
  });
}

const expectedPad = (id: string, density: LpDensity, pc: boolean) => {
  const v = LP_DENSITIES[density].secY[pc ? 1 : 0];
  const [size, , merge, compact] = EXPECT[id];
  if (compact) return { top: v * 0.6, bottom: v * 0.6 };
  const base = size === "s" ? v * 0.75 : v;
  return { top: merge ? v * 0.4 : base, bottom: base };
};

test.describe("セクションの上下の余白(密度 × 内容の量)と帯の色", () => {
  for (const density of LP_DENSITY_IDS) {
    test(`ナチュラル × ${density}: 幅 390・1100 の計算後の余白・背景色・カードの色が、仕様 3.1・3.3 の値どおり`, async ({ page }) => {
      await resetPage("style");
      await install("style", rhythmSections(), { style: "natural", color: { kind: "style" }, density, font: "sans" });
      const c = styledColors("natural", { kind: "style" });
      for (const width of [390, 1100]) {
        await preview(page, "style", width);
        const got = await readSections(page);
        // 上から順に(メインビジュアルは sec の印を持たないので、最初の 1 つ = 数字)
        const ids = Object.keys(EXPECT).filter((id) => id !== "h");
        const rows = got;
        expect(rows, `${width}`).toHaveLength(ids.length);
        ids.forEach((id, i) => {
          const r = rows[i];
          const [size, band, merge, compact] = EXPECT[id];
          const want = expectedPad(id, density, width === 1100);
          const label = `${density} ${width}px ${id}`;
          expect(r.size, label).toBe(size);
          expect(r.band, label).toBe(band);
          expect(r.merge, label).toBe(merge);
          expect(r.compact, label).toBe(compact);
          expect(r.top, `${label} 上`).toBeCloseTo(want.top, 1);
          expect(r.bottom, `${label} 下`).toBeCloseTo(want.bottom, 1);
          expect(r.bg, `${label} 背景`).toBe(rgb(band === "a" ? c.bg : c.surface));
          // カード(natural は塗りのカード): 帯の反対の色
          if (r.card) expect(r.card, `${label} カード`).toBe(rgb(band === "a" ? c.surface : c.bg));
        });
        // 帯の a・b が交互(まとめた 2 つは同じ)
        expect(rows.map((r) => r.band)).toEqual(["a", "a", "b", "a", "b", "a"]);
      }
    });
  }

  test("自分の色のメインビジュアル・色の帯のセクションには、帯の印が付かない(背景は自分の色のまま)", async ({ page }) => {
    await resetPage("style");
    const secs = [
      sec("hero", "h", "center"),
      sec("concept", "c1", "center"),
      sec("cta", "band", "band"),
      sec("concept", "c2", "center", { body: words(200) }),
      sec("stats", "sb", "band"),
      sec("concept", "c3", "center", { body: words(200) }),
      sec("faq", "f", "list"),
      sec("concept", "c4", "center", { body: words(200) }),
    ];
    await install("style", secs, { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    await preview(page, "style", 1100);
    const r = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-lp-root] > section")].map((s) => {
        const sec = s.matches("[data-lp-k~='sec']") ? s : s.querySelector<HTMLElement>("[data-lp-k~='sec']");
        return { band: sec?.getAttribute("data-lp-band") ?? null, bg: getComputedStyle(s).backgroundColor };
      }),
    );
    const c = styledColors("natural", { kind: "style" });
    // hero(面の色のまま)・c1(a)・cta band(自分の色)・c2(a。自分の色の直後)・数字の帯(自分の色)・c3(a)・faq(b)・c4(a)
    expect(r.map((x) => x.band)).toEqual([null, "a", null, "a", null, "a", "b", "a"]);
    expect(r[2].bg).toBe(rgb(c.accent));
    expect(r[4].bg).toBe(rgb(c.accent));
  });

  test("パララックスのとき・普通のセクションが 3 つ以下のとき: 帯を割り当てない(3 つ以下は全部 a)", async ({ page }) => {
    await resetPage("style");
    await install("style", rhythmSections().slice(0, 4), { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    await preview(page, "style", 1100);
    expect((await readSections(page)).map((r) => r.band)).toEqual(["a", "a", "a"]);
    await install("style", rhythmSections(), { style: "natural", color: { kind: "style" }, density: "normal", font: "sans", layout: "parallax" });
    await preview(page, "style", 1100);
    expect((await readSections(page)).map((r) => r.band)).toEqual([null, null, null, null, null, null]);
  });

  test("従来方式(スタイルなし)のページ: 余白・帯の印(data-lp-size・band・merge・compact)が 1 つも付かない", async ({ page }) => {
    await resetPage("style");
    await install("style", rhythmSections(), { style: undefined, color: undefined, density: undefined, font: "sans" });
    await preview(page, "style", 1100);
    expect(await page.locator("[data-lp-size], [data-lp-band], [data-lp-merge], [data-lp-compact]").count()).toBe(0);
  });
});

// ---- 帯の上の文字・ボタンの色(5 スタイル × 色の決め方 40 通り)----

/** 文字を持つ要素の、文字の色と、実際の背景(祖先をたどって、塗りのある最初の色)の比。写真・グラデーションの上は見ない */
async function bandContrasts(page: Page) {
  return page.evaluate(() => {
    // color-mix(P8 の前の修正 F6 の見出しの文字色)は、computed が rgb() でなく color(srgb …) になるので、canvas の 1 画素で rgb に直す
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    const parse = (s: string) => {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = "#000";
      cx.fillStyle = s;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      return { c: [d[0], d[1], d[2]] as [number, number, number], a: d[3] / 255 };
    };
    const lum = ([r, g, b]: [number, number, number]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a: [number, number, number], b: [number, number, number]) => {
      const x = lum(a),
        y = lum(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    const bad: { text: string; ratio: number; fg: string; bg: string; where: string }[] = [];
    let checked = 0;
    for (const band of document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-band]")) {
      const walker = document.createTreeWalker(band, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = (n.textContent ?? "").trim();
        const el = n.parentElement;
        if (!t || !el || el.closest("[aria-hidden='true']")) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none") continue;
        // 背景: 祖先をたどって、塗りのある最初の色。写真・グラデーションの上は見ない
        let bg: [number, number, number] | null = null;
        let skip = false;
        for (let p: HTMLElement | null = el; p; p = p.parentElement) {
          const ps = getComputedStyle(p);
          if (ps.backgroundImage !== "none") {
            skip = true;
            break;
          }
          const b = parse(ps.backgroundColor);
          if (b.a === 1) {
            bg = b.c;
            break;
          }
        }
        if (skip || !bg) continue;
        const fg = parse(cs.color);
        const r = ratio(fg.c, bg);
        checked++;
        if (r < 4.5) bad.push({ text: t.slice(0, 12), ratio: Math.round(r * 100) / 100, fg: cs.color, bg: `rgb(${bg.join(",")})`, where: `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}` });
      }
    }
    return { bad, checked };
  });
}

test.describe("帯の上の文字・補助文字・リンク・ボタンは 4.5:1 以上(本物の描画)", () => {
  for (const style of LP_STYLE_IDS) {
    test(`${style} × 色の決め方 40 通り(スタイルの色・プリセット 8 色・お店の色 31 色): 帯 a・b の上のカード・札・文字`, async ({ page }) => {
      test.setTimeout(420_000);
      expect(ALL_COLORS).toHaveLength(40);
      let total = 0;
      for (const color of ALL_COLORS) {
        await resetPage("styleAll");
        // 全部の種類 × デザイン案のページを、プレビューで描く(帯が付くよう、普通のセクションが十分ある)
        await setStyleAll(style, color);
        await preview(page, "styleAll", 1100);
        const r = await bandContrasts(page);
        expect(r.bad, `${style} ${JSON.stringify(color)}`).toEqual([]);
        total += r.checked;
      }
      expect(total).toBeGreaterThan(40 * 100); // 実際に、文字をたくさん見ている
    });
  }
});



// ---- 番号の箱(01・其の一…)が横に伸びない ----

test.describe("項目の番号の箱(lp-num)は、横いっぱいに伸びない", () => {
  for (const style of ["classic", "pop", "bold"] as const) {
    test(`${style}: 理由のカード・番号付き・見出しを左に、流れ、のどのデザイン案でも、番号の箱は幅 80px 以内(34px の四角のまま)`, async ({ page }) => {
      await resetPage("styleAll");
      await setStyleAll(style, { kind: "style" });
      for (const width of [390, 1100]) {
        await preview(page, "styleAll", width);
        const nums = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>("[data-lp-root] .lp-num")].map((el) => {
            // offset 系: 出てくる動きの拡大(transform)の影響を受けない
            return { w: el.offsetWidth, h: el.offsetHeight, text: (el.textContent ?? "").trim() };
          }),
        );
        expect(nums.length, `${style} ${width}`).toBeGreaterThan(5);
        for (const n of nums) {
          // 大きな数字(bold の 01 は文字だけで箱なし)は対象外。箱のあるもの(classic = 漢数字の枠 / pop = 丸)は、34〜36px 四方・2 字でも 80px 以内
          if (style === "bold") continue;
          expect(n.w, `${style} ${width} ${n.text}`).toBeLessThanOrEqual(80);
          expect(n.h, `${style} ${width} ${n.text}`).toBeLessThanOrEqual(40);
        }
      }
    });
  }

  test("和・クラシックの「選ばれる理由」のカード: 番号の箱は 34px の四角(QA の指摘: 幅いっぱいに伸びていた)", async ({ page }) => {
    await resetPage("style");
    await install("style", [sec("reasons", "r", "cards")], { style: "classic", color: { kind: "style" }, density: "airy", font: "sans" });
    await preview(page, "style", 1100);
    const boxes = await page.locator("[data-lp-root] .lp-num").evaluateAll((els) => els.map((e) => ({ w: (e as HTMLElement).offsetWidth, h: (e as HTMLElement).offsetHeight })));
    expect(boxes).toHaveLength(3);
    for (const b of boxes) {
      expect(b.w).toBeCloseTo(34, 0);
      expect(b.h).toBeCloseTo(34, 0);
    }
  });
});

// ---- 項目の間(密度)・はみ出し ----

/** 並べるカード・写真の入れ物(role gap / gapy)ごとに、隣の項目との間(横・縦)を測る。横にはみ出す項目の数も数える */
async function readGaps(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>("[data-lp-root]")!;
    const rs = getComputedStyle(root);
    const pc = root.clientWidth >= 768;
    const gap = parseFloat(rs.getPropertyValue(pc ? "--lp-gap-pc" : "--lp-gap-sp"));
    const rows: { what: string; items: number; perRow: number; x: number | null; y: number | null; ratioY: number }[] = [];
    for (const ul of document.querySelectorAll<HTMLElement>("[data-lp-root] :is([data-lp-k~='gap'], [data-lp-k~='gapy'])")) {
      if (ul.closest("[data-lpm-row]") || ul.matches("[data-lpm-row]")) continue; // 横に流す一覧は、スクロールする(はみ出してよい)
      const kids = [...ul.children].filter((c) => (c as HTMLElement).offsetParent !== null) as HTMLElement[];
      if (kids.length < 2) continue;
      // 動き(出てくるときの拡大・移動)の途中でも、並びの位置は変わらない: transform の影響を受けない offset 系で測る
      const boxes = kids.map((k) => ({ left: k.offsetLeft, right: k.offsetLeft + k.offsetWidth, top: k.offsetTop, bottom: k.offsetTop + k.offsetHeight }));
      let x: number | null = null;
      let y: number | null = null;
      for (let i = 1; i < boxes.length; i++) {
        if (Math.abs(boxes[i].top - boxes[i - 1].top) < 2) x = Math.min(x ?? 1e9, boxes[i].left - boxes[i - 1].right);
        else if (boxes[i].top >= boxes[i - 1].bottom - 1) {
          const prevRowBottom = Math.max(...boxes.filter((b) => b.top < boxes[i].top - 2).map((b) => b.bottom));
          y = Math.min(y ?? 1e9, boxes[i].top - prevRowBottom);
        }
      }
      const first = boxes.filter((b) => Math.abs(b.top - boxes[0].top) < 2).length;
      rows.push({ what: `${ul.closest("section")?.querySelector("h2")?.textContent?.slice(0, 8) ?? ""}/${ul.tagName.toLowerCase()}`, items: kids.length, perRow: first, x, y, ratioY: ul.matches("[data-lp-k~='gapy']") ? 2 : 1 });
    }
    // 横にはみ出している要素(LP の幅より右・左に出る。横に流す一覧の中は除く)
    const over: string[] = [];
    const rr = root.getBoundingClientRect();
    for (const el of root.querySelectorAll<HTMLElement>("*")) {
      if (el.closest("[data-lpm-row]") || el.closest(".lp-header-wrap") || el.closest("[data-lp-header-wrap]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > rr.right + 1 || r.left < rr.left - 1)) over.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} ${Math.round(r.left)}-${Math.round(r.right)}`);
    }
    return { gap, pc, rows, over: over.slice(0, 5), pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, rootOverflow: root.scrollWidth - root.clientWidth };
  });
}

test.describe("並べるカード・写真の間は、密度で変わる。どの幅でも横にはみ出さない", () => {
  const sectionsForGaps = () => [
    sec("reasons", "r", "cards", { items: Array.from({ length: 6 }, (_, i) => ({ title: `理由 ${i + 1}`, body: words(60) })) }),
    sec("voices", "v", "cards", { items: Array.from({ length: 6 }, (_, i) => ({ text: `感想 ${i + 1} ${words(40)}`, name: "K 様", attribute: "30 代" })) }),
    sec("gallery", "g", "grid", { images: Array.from({ length: 6 }, (_, i) => ({ src: PIXEL_URL, caption: `写真 ${i + 1}` })) }),
    sec("people", "p", "cards", { items: Array.from({ length: 6 }, (_, i) => ({ name: `人 ${i + 1}`, role: "スタッフ", bio: words(30), facts: ["", "", ""], photo: null, links: [] })) }),
    sec("flow", "f", "horizontal", { steps: Array.from({ length: 4 }, (_, i) => ({ title: `手順 ${i + 1}`, body: words(30), duration: "", image: null })) }),
    sec("news", "n", "cards", { items: Array.from({ length: 3 }, (_, i) => ({ date: "", title: `お知らせ ${i + 1}`, body: words(30), tag: "", url: "", image: null })) }),
  ];
  for (const style of ["natural", "bold"] as const) {
    test(`${style}: 密度 tight・normal・airy × 幅 320・390・768・1100・1920 で、項目の間が --lp-gap どおり・はみ出しなし`, async ({ page }) => {
      test.setTimeout(180_000);
      {
        let measured = 0;
        for (const density of LP_DENSITY_IDS) {
          await resetPage("style");
          await install("style", sectionsForGaps(), { style, color: { kind: "style" }, density, font: "sans" });
          for (const width of [320, 390, 768, 1100, 1920]) {
            await preview(page, "style", width);
            const g = await readGaps(page);
            const label = `${style} ${density} ${width}px`;
            expect(g.pageOverflow, `${label} ページの横スクロール`).toBeLessThanOrEqual(0);
            expect(g.rootOverflow, `${label} LP の横スクロール`).toBeLessThanOrEqual(0);
            expect(g.over, `${label} はみ出す要素`).toEqual([]);
            expect(g.rows.length, `${label} ${JSON.stringify(g.rows.map((r) => r.what))}`).toBeGreaterThanOrEqual(6);
            for (const r of g.rows) {
              // 密度のトークン(--lp-gap)どおりの間(列の間 = gap・段の間 = gap。丸い写真の並びは段の間だけ 2 倍)
              // offset 系は整数に丸まる(±1px)
              if (r.x !== null) expect(Math.abs(r.x - g.gap), `${label} ${r.what} 横の間 ${r.x} / ${g.gap}`).toBeLessThanOrEqual(1.5);
              if (r.y !== null) expect(Math.abs(r.y - g.gap * r.ratioY), `${label} ${r.what} 縦の間 ${r.y} / ${g.gap * r.ratioY}`).toBeLessThanOrEqual(1.5);
              measured++;
            }
          }
        }
        expect(measured).toBeGreaterThan(80); // 6 つの並び × 3 密度 × 5 幅 = 90 通りを実際に測っている
      }
    });
  }

  test("密度を替えると、カードの間が実際に変わる(1100px の理由のカード: 詰め 16px・標準 24px・ゆったり 28px)", async ({ page }) => {
    const seen: number[] = [];
    for (const density of LP_DENSITY_IDS) {
      await resetPage("style");
      await install("style", [sec("reasons", "r", "cards", { items: Array.from({ length: 6 }, (_, i) => ({ title: `理由 ${i + 1}`, body: words(60) })) })], { style: "natural", color: { kind: "style" }, density, font: "sans" });
      await preview(page, "style", 1100);
      const g = await readGaps(page);
      expect(g.rows[0].perRow).toBe(3); // 1 段に 3 枚(幅の式が、間を引いても 1 段に収まる)
      seen.push(g.rows[0].x!);
    }
    expect(seen.map((x, i) => Math.abs(x - [16, 24, 28][i]) <= 1.5), JSON.stringify(seen)).toEqual([true, true, true]);
  });
});
