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

// ---- P5c L1・L2: 導入文と本文の 1 行の長さ ----

test.describe("導入文(力強い)と答え・お知らせの 1 行の長さ", () => {
  const long = "あ".repeat(400);
  const pageDoc = () => [
    sec("hero", "h", "center", { lead: long }),
    sec("faq", "f1", "list", { heading: "H-f1", items: Array.from({ length: 2 }, (_, i) => ({ q: `質問 ${i + 1}`, a: long })) }),
    sec("faq", "f2", "accordion", { heading: "H-f2", items: Array.from({ length: 2 }, (_, i) => ({ q: `質問 ${i + 3}`, a: long })) }),
    ...["list", "cards", "latest"].map((v, i) => sec("news", `n${i}`, v, { heading: `H-n${i}`, staleDays: 0, items: Array.from({ length: 3 }, (_, j) => ({ date: "2026-01-0" + (j + 1), title: `お知らせ ${j + 1}`, body: long })) })),
  ];
  const measure = (page: Page) =>
    page.evaluate(() => {
      // 開いて読む質問は、公開ページでは閉じている。答えの幅を測るために開く
      for (const d of document.querySelectorAll("details")) d.open = true;
      const em = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { w: r.width, fs: parseFloat(getComputedStyle(el).fontSize) };
      };
      const lead = document.querySelector("[data-lp-root] [data-lpm-hero] .lp-lead, [data-lp-root] [data-lpm-hero] .lp-body")!;
      const bodies = (h: string) => {
        const sec = [...document.querySelectorAll("[data-lp-root] section")].find((e) => e.querySelector("h2")?.textContent === h);
        return [...(sec?.querySelectorAll(".lp-body") ?? [])].map(em);
      };
      return { lead: em(lead), faqList: bodies("H-f1"), faqAcc: bodies("H-f2"), news: ["H-n0", "H-n1", "H-n2"].map(bodies) };
    });

  test("PC(幅 1100・1920): 力強いの導入文は 30em。ほかの 4 スタイルは 36rem のまま。答え・お知らせの説明文は 40em まで", async ({ page }) => {
    await resetPage("styleAll");
    const out: Record<string, unknown> = {};
    for (const style of LP_STYLE_IDS) {
      await install("styleAll", pageDoc(), THEME(style));
      for (const width of [1100, 1920]) {
        await preview(page, "styleAll", width);
        const r = await measure(page);
        const tag = `${style} ${width}`;
        out[tag] = { leadEm: r.lead.w / r.lead.fs, faq: r.faqList.map((x) => x.w / x.fs), news: r.news.map((l) => l.map((x) => x.w / x.fs)) };
        if (style === "bold") expect(r.lead.w, `${tag}: 導入文は 30em`).toBeCloseTo(r.lead.fs * 30, 0);
        else expect(r.lead.w, `${tag}: 導入文は 36rem のまま`).toBeCloseTo(576, 0);
        expect(r.faqList.length, `${tag}: 答え(すべて表示)`).toBeGreaterThan(0);
        expect(r.faqAcc.length, `${tag}: 答え(開いて読む)`).toBeGreaterThan(0);
        for (const x of [...r.faqList, ...r.faqAcc, ...r.news.flat()]) expect(x.w, `${tag}: 答え・お知らせの説明文は 40em まで`).toBeLessThanOrEqual(x.fs * 40 + 0.5);
        for (const l of r.news) expect(l.length, `${tag}: お知らせの説明文がある`).toBeGreaterThan(0);
      }
    }
    if (process.env.MEASURE_OUT) writeFileSync(process.env.MEASURE_OUT, JSON.stringify(out, null, 1));
  });

  test("スマホ(幅 390): 導入文は 22em のまま(力強いも)", async ({ page }) => {
    await resetPage("styleAll");
    for (const style of ["bold", "minimal"] as const) {
      await install("styleAll", pageDoc(), THEME(style));
      await preview(page, "styleAll", 390);
      const r = await measure(page);
      expect(r.lead.w, style).toBeLessThanOrEqual(r.lead.fs * 22 + 0.5);
    }
  });
});

// ---- P5c N2: 英字ラベルの飾り(ナチュラルの点・和)の色 ----

test.describe("英字ラベルの飾りの色(文字用の濃い色)", () => {
  const SECTIONS = () => [sec("hero", "h", "center"), sec("concept", "c1", "center"), sec("faq", "f1", "list")];
  const read = (page: Page) =>
    page.evaluate(() => {
      const root = document.querySelector<HTMLElement>("[data-lp-root]")!;
      const probe = document.createElement("i");
      probe.style.color = "var(--lp-accent-text)";
      root.appendChild(probe);
      const accentText = getComputedStyle(probe).color;
      probe.style.color = "var(--lp-accent)";
      const accent = getComputedStyle(probe).color;
      probe.style.color = "var(--lp-bg)";
      const bg = getComputedStyle(probe).color;
      probe.remove();
      const lum = (c: string) => {
        const v = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map((x) => { const y = x / 255; return y <= 0.03928 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
      };
      const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const eyebrows = [...root.querySelectorAll<HTMLElement>(".lp-eyebrow")].filter((e) => e.textContent?.trim());
      const dots = eyebrows.flatMap((e) => (["::before", "::after"] as const).map((w) => ({ w, bgc: getComputedStyle(e, w).backgroundColor, color: getComputedStyle(e).color, content: getComputedStyle(e, w).content })));
      return { accent, accentText, pageBg: bg, n: eyebrows.length, dots, ratio: dots.map((d) => ratio(d.bgc, bg)) };
    });

  test("ナチュラルの点は文字用の濃い色(強調色ではない)。入力が白でも、地との差が 4.5 以上", async ({ page }) => {
    await resetPage("styleAll");
    for (const color of [{ kind: "style" }, { kind: "brand", hex: "#ffffff" }, { kind: "brand", hex: "#ffd400" }]) {
      await install("styleAll", SECTIONS(), { ...THEME("natural"), color });
      await preview(page, "styleAll", 1100);
      const r = await read(page);
      const tag = JSON.stringify(color);
      const dots = r.dots.filter((d) => d.content !== "none" && d.bgc !== "rgba(0, 0, 0, 0)");
      expect(dots.length, `${tag}: 点がある`).toBeGreaterThan(0);
      for (const d of dots) expect(d.bgc, `${tag}: 点の色 = 文字用の濃い色`).toBe(r.accentText);
      if ((color as { hex?: string }).hex === "#ffffff") {
        expect(r.accent, "白の入力のとき、強調色そのものは白").toBe("rgb(255, 255, 255)");
        r.dots.forEach((d, i) => {
          if (d.content !== "none" && d.bgc !== "rgba(0, 0, 0, 0)") expect(r.ratio[i], "点と地(--lp-bg)の差").toBeGreaterThanOrEqual(4.5);
        });
      }
    }
  });

  test("和の英字ラベルの飾りには、強調色そのものを使った所が無い(其の一 は文字用の濃い色。線・点は付かない)", async ({ page }) => {
    await resetPage("styleAll");
    for (const color of [{ kind: "style" }, { kind: "brand", hex: "#ffffff" }]) {
      await install("styleAll", SECTIONS(), { ...THEME("classic"), color });
      await preview(page, "styleAll", 1100);
      const r = await read(page);
      expect(r.n).toBeGreaterThan(0);
      for (const d of r.dots) {
        expect(d.bgc, "和の英字ラベルに色の地の飾りは付かない").toBe("rgba(0, 0, 0, 0)");
      }
      const chapter = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-ch] .lp-eyebrow")].map((e) => ({ c: getComputedStyle(e, "::before").color, t: getComputedStyle(e).color })));
      for (const c of chapter) expect(c.c).toBe(r.accentText);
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
  { v: "12,345", unit: "件" },
  { v: "◯", unit: "件" },
  { v: "◯◯◯", unit: "件" },
];
const WIDTHS = [320, 390, 1100, 1920] as const;
const statItems = (n: number, v: string, unit: string) => Array.from({ length: n }, (_, i) => ({ value: v, unit, label: `ラベル ${i + 1}`, caption: "" }));
const sizes: Record<string, number> = {};
/** 短い数字がスタイルの大きさに収まるか(収まるなら、その大きさ。収まらないなら -1) */
const exact: Record<string, number> = {};
test.afterAll(() => {
  if (process.env.STAT_SIZE_OUT && Object.keys(sizes).length) writeFileSync(process.env.STAT_SIZE_OUT, JSON.stringify(sizes, null, 1));
});

test.describe("「数字で見る」の数字の大きさ", () => {
  test("幅 320・390・1100・1920 × 数字 8 通り × 5 スタイル × 3・4・5 個: 数字は枠からはみ出さない。短い数字はスタイルの大きさのまま", async ({ page }) => {
    test.setTimeout(420_000);
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      for (const { v, unit } of VALUES) {
        await install("styleAll", [sec("hero", "h", "center"), ...[3, 4, 5].map((n) => sec("stats", `s${n}`, "row", { heading: `${n} 個`, items: statItems(n, v, unit) }))], THEME(style));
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
                  // スタイルの大きさ(--lp-fs-num)・下限・列に収まる大きさ(--lp-stat-fit)を、数字の枠の中の見えない要素の font-size で読む(CSS の計算結果そのもの)
                  const probe = (css: string) => {
                    const e = document.createElement("i");
                    e.style.fontSize = css;
                    ps[0].appendChild(e);
                    const v = parseFloat(getComputedStyle(e).fontSize);
                    e.remove();
                    return v;
                  };
                  return {
                    n: lis.length,
                    px: parseFloat(getComputedStyle(ps[0]).fontSize),
                    numPx: probe("var(--lp-fs-num)"),
                    floorPx: probe(window.innerWidth >= 768 ? "var(--lp-stat-floor-pc)" : "var(--lp-stat-floor-sp)"),
                    fitPx: probe("var(--lp-stat-fit)"),
                    over: Math.max(...rows.map((x) => x.over)),
                    lines: Math.max(...rows.map((x) => x.lines)),
                  };
                }),
            };
          });
          expect(r.rootW, `${style} ${width} ${v}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
          for (const s of r.secs) {
            expect(s.over, `${style} ${width} ${v}${unit} ${s.n} 個: 数字が枠からはみ出さない`).toBeLessThanOrEqual(0.5);
            sizes[`${style} | ${width} | ${v}${unit} | ${s.n} 個`] = Math.round(s.px * 10) / 10;
            // 大きさ = min(max(スタイルの大きさ, 下限), 列に収まる大きさ)。短い数字(2・92 など、収まるもの)は、スタイルの大きさ(下限より小さいスタイルは下限)にちょうどなる
            const style0 = Math.max(s.numPx, s.floorPx);
            expect(s.px, `${style} ${width} ${v}${unit} ${s.n} 個: min(max(スタイルの大きさ, 下限), 収まる大きさ)`).toBeCloseTo(Math.min(style0, s.fitPx), 1);
            if ((v === "2" || v === "92") && s.fitPx >= style0) expect(s.px, `${style} ${width} ${v}${unit} ${s.n} 個: 短い数字はスタイルの大きさ(${style0}px)ちょうど`).toBeCloseTo(style0, 2);
            exact[`${style} | ${width} | ${v} | ${s.n}`] = s.fitPx >= style0 ? style0 : -1;
          }
        }
      }
    }
    // 短い数字(2・92)は、長い数字(◯◯◯・1,200)より小さくならない。PC の 4 個で、「2」は幅 1100・1920 とも同じ大きさ(スタイルの大きさ)
    for (const style of LP_STYLE_IDS) {
      const at = (w: number, v: string, n: number) => sizes[`${style} | ${w} | ${v} | ${n} 個`];
      for (const w of WIDTHS) for (const n of [3, 4, 5]) expect(at(w, "2件", n), `${style} ${w} ${n}`).toBeGreaterThanOrEqual(at(w, "1,200件", n));
      // PC の 4 個(幅 1100・1920)の短い数字(2・92)は、収まる(どちらも収まる)ので、スタイルの大きさのまま = 幅 1100 と 1920 で同じ(">0.85 倍" ではなく、ちょうど)
      for (const v of ["2", "92"]) {
        for (const w of [1100, 1920]) expect(exact[`${style} | ${w} | ${v} | 4`], `${style} ${w}「${v}」(4 個)は列に収まる`).toBeGreaterThan(0);
        expect(at(1100, `${v}${v === "2" ? "件" : "%"}`, 4), `${style}: 幅 1100 の「${v}」は、幅 1920 と同じ(スタイルの大きさ)`).toBeCloseTo(at(1920, `${v}${v === "2" ? "件" : "%"}`, 4), 1);
      }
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

  // ---- 帯が 2 つ以下に減ったあとは出し続けない(P6b 2 回目 B-2)。1 回だけ出す記録は残す = やり直す・選び直しても出し直さない ----
  const undoBtn = (page: Page) => page.getByRole("button", { name: "元に戻す", exact: true }).first();
  const redoBtn = (page: Page) => page.getByRole("button", { name: "やり直す", exact: true }).first();
  /** 2 つの帯 + キャンペーン(カード)で開き、キャンペーンを色の帯にして 3 つ目 = 知らせが出た状態にする */
  async function withNotice(page: Page, width = 1280, height = 800) {
    await resetPage("style");
    await install("style", [...base(), sec("campaign", "ca", "card", { title: "冬のキャンペーン" }), sec("stats", "d", "row", stat)], THEME("natural"));
    await page.setViewportSize({ width, height });
    await openEditor(page, "style");
    await chooseVariant(page, "ca", "色の帯");
    await expect(notice(page)).toBeVisible();
  }
  const reselect = async (page: Page, id: string) => {
    await page.locator(`[data-section-id="${id}"]`).scrollIntoViewIfNeeded();
    await page.locator(`[data-section-id="${id}"] [contenteditable]`).first().click();
  };

  test("元に戻す: 帯が 2 つに戻ると、その場で消える。やり直して 3 つになっても、選び直しても、出し直さない", async ({ page }) => {
    await withNotice(page);
    await undoBtn(page).click();
    await expect(redoBtn(page)).toBeEnabled(); // 元に戻した(画面の更新が終わった)
    await expect(notice(page)).toHaveCount(0);
    await redoBtn(page).click();
    await expect(redoBtn(page)).toBeDisabled(); // やり直した(帯は再び 3 つ)
    await expect(notice(page)).toHaveCount(0);
    await reselect(page, "a");
    await reselect(page, "ca");
    await expect(page.getByRole("button", { name: "色の帯" }).first()).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
  });

  test("ふつうのデザインの変更(帯は 3 つのまま)では消えない。ほかの帯を外して 2 つになると消える。もう一度 3 つにしても出し直さない", async ({ page }) => {
    await withNotice(page);
    // 内容タブ・デザインタブの行き来や、帯を増やす変更(4 つ目)では消えない
    await page.getByRole("tab", { name: "内容" }).click();
    await page.getByRole("tab", { name: "デザイン" }).click();
    await expect(notice(page)).toBeVisible();
    await chooseVariant(page, "d", "色の帯"); // 4 つ目(別のセクションを選んだので、このパネルの知らせは別のセクションの前を離れる)
    await reselect(page, "ca");
    await expect(notice(page)).toBeVisible();
    // ほかの帯(予約ボタン)をカードにして、帯が 3 つに戻っても(4 → 3)まだ出る。さらに 1 つ外して 2 つになったら消える
    await chooseVariant(page, "b", "カード");
    await reselect(page, "ca");
    await expect(notice(page)).toBeVisible();
    await chooseVariant(page, "d", "横並び");
    await reselect(page, "ca");
    await expect(notice(page)).toHaveCount(0);
    // もう一度 3 つにしても、出し直さない
    await chooseVariant(page, "b", "色の帯");
    await reselect(page, "ca");
    await expect(page.getByRole("button", { name: "色の帯" }).first()).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
  });

  test("先のセクション自身が帯でなくなる(デザインを替える)と消える。もう一度帯にしても出し直さない", async ({ page }) => {
    await withNotice(page);
    await chooseVariant(page, "ca", "カード");
    await expect(notice(page)).toHaveCount(0);
    await chooseVariant(page, "ca", "色の帯");
    await expect(notice(page)).toHaveCount(0);
  });

  test("削除: 先のセクションを消して 2 つになったあと、元に戻す(セクションが戻る)でも出し直さない", async ({ page }) => {
    await withNotice(page);
    await page.locator("[data-lp-panel]").getByRole("button", { name: "削除", exact: true }).click();
    await expect(page.locator('[data-section-id="ca"]')).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
    await undoBtn(page).click();
    await expect(page.locator('[data-section-id="ca"]')).toHaveCount(1);
    await reselect(page, "ca");
    await expect(page.getByRole("button", { name: "色の帯" }).first()).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
  });

  test("非表示: 先のセクションを非表示にする(帯が 2 つになる)と消える。表示に戻しても出し直さない", async ({ page }) => {
    await withNotice(page);
    await page.locator("[data-lp-panel]").getByRole("button", { name: "非表示", exact: true }).click();
    await expect(page.locator("[data-lp-panel]").getByRole("button", { name: "表示する", exact: true })).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
    await page.locator("[data-lp-panel]").getByRole("button", { name: "表示する", exact: true }).click();
    await expect(page.locator("[data-lp-panel]").getByRole("button", { name: "非表示", exact: true })).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
  });

  test("スマホ(幅 390): 編集パネル(下のシート)が下へスクロールされていても、知らせが出た瞬間に先頭へ戻る。フォーカスは動かさない・role=status のまま。印は ⓘ(丸の i)", async ({ page }) => {
    await resetPage("style");
    await install("style", [...base(), sec("campaign", "ca", "card", { title: "冬のキャンペーン" })], THEME("natural"));
    await page.setViewportSize({ width: 390, height: 560 });
    await openEditor(page, "style");
    await reselect(page, "ca");
    const panel = page.locator("[data-lp-panel]");
    // パネルを下へスクロールした状態にして(押す前の位置)、色の帯の選択肢を直接押す(画面の外でも押せる = 実際は、スクロールしてから押すのと同じ変更)
    const scrolled = await panel.evaluate((el) => {
      el.scrollTop = 120;
      return { top: el.scrollTop, max: el.scrollHeight - el.clientHeight };
    });
    expect(scrolled.max, "パネルは、スクロールできる高さがある").toBeGreaterThan(40);
    expect(scrolled.top, "下へスクロールした").toBeGreaterThan(0);
    await page.getByRole("button", { name: /^色の帯/ }).first().evaluate((el: HTMLElement) => el.click());
    await expect(notice(page)).toBeVisible();
    const r = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>("[data-lp-panel]")!;
      const n = document.querySelector("[data-lp-band-notice]")!.getBoundingClientRect();
      const p = panel.getBoundingClientRect();
      const region = document.querySelector("[data-lp-band-notice-region]")!;
      return { top: panel.scrollTop, inView: n.top >= p.top - 0.5 && n.bottom <= p.bottom + 0.5, role: region.getAttribute("role"), focusInNotice: document.querySelector("[data-lp-band-notice]")!.contains(document.activeElement), svg: document.querySelector("[data-lp-band-notice] svg")?.innerHTML ?? "" };
    });
    expect(r.top, "パネルが先頭へ戻る").toBe(0);
    expect(r.inView, "知らせがパネルの中に見える").toBe(true);
    expect(r.role).toBe("status");
    expect(r.focusInNotice, "知らせにフォーカスを移さない").toBe(false);
    expect(r.svg, "印は丸の中に i(⚠ の三角ではない)").toContain("<circle");
    expect(r.svg).not.toContain("<path d=\"M7 1.8");
  });
});
