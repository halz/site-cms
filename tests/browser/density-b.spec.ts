// スカスカ防止(後半 = P6b)の前半: 見出しの型(英字ラベルの自動補い・章の番号)と、項目の数で変わる列数を、本物の Chromium で確かめる。
//  ・章の番号: 和は「其の一」、力強いは「01」(ミニマル・ナチュラル・ポップは番号なし)。振るのは章の種類で、出ないセクション・予約・キャンペーンは数えない。「其の十二」「21」の幅
//  ・列数: 項目の数ごとに、実際の並び(1 段目の個数)が core/columns.ts の列数と同じ。スマホ(320・390)でもはみ出さない
//  ・編集画面: 空の項目に最初の 1 字を打っても、列数は動かない(打っている間は固定)。要約が空のときの注意(編集画面だけ)
import type { Page } from "@playwright/test";
import { cardCols, flowCols, galleryCols, peopleCols, pricePhotoCols, statsCols } from "@/lp/core/columns";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { expect, openEditor, resetPage, test, waitSaved } from "./fixtures";
import { type PageKind } from "./docs";
import { install, preview, sec, words } from "./rhythm-docs";

const THEME = (style: string) => ({ style, color: { kind: "style" }, density: "normal", font: "sans" });
const IMG = (n: number) => `/site-assets/${String(n).padStart(32, "0")}`;

// ---- 章の番号 ----

const chapterPage = () => [
  sec("hero", "h", "center"),
  sec("concept", "c1", "center", { heading: "コンセプト", body: "短い文章です。" }),
  sec("campaign", "cam", "banner", { title: "冬のキャンペーン", body: "期間限定です。" }),
  sec("price", "p1", "list", { heading: "料金", categories: [{ name: "基本", note: "", rows: [{ name: "カット", price: "¥1,000", from: false, unit: "", duration: "", desc: "", tag: "", photo: null }] }] }),
  sec("cta", "cta1", "card", { heading: "ご予約", body: "お待ちしています" }),
  sec("faq", "f", "list", { heading: "よくある質問", items: [{ q: "質問", a: "答え" }] }),
  sec("reasons", "r1", "cards", { items: [] }), // 項目 0 = 公開ページに出ない(数えない)
  sec("news", "n1", "list", { staleDays: 0, items: [{ date: "2026-12-01", title: "お知らせ", body: "", tag: "", url: "", image: null }] }, ),
  sec("stats", "s1", "row"),
];
/**
 * 英字ラベル(selector)の、描かれた文字(CSS の ::before の「其の一」「01」も含む)。
 * 文字は疑似要素の counter() なので、DOM や getComputedStyle からは読めない。ブラウザが作る「アクセシビリティの木」(支援技術に渡る文字)から読む
 */
async function renderedTexts(page: Page, selector: string): Promise<string[]> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("DOM.enable");
    await cdp.send("Accessibility.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
    const backend: number[] = [];
    for (const nodeId of nodeIds) backend.push((await cdp.send("DOM.describeNode", { nodeId })).node.backendNodeId);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const byId = new Map(nodes.map((n) => [n.nodeId, n]));
    const byBackend = new Map(nodes.filter((n) => n.backendDOMNodeId !== undefined).map((n) => [n.backendDOMNodeId, n]));
    const text = (n: (typeof nodes)[number] | undefined): string => {
      if (!n) return "";
      if (n.role?.value === "StaticText") return String(n.name?.value ?? "");
      return (n.childIds ?? []).map((id) => text(byId.get(id))).join("");
    };
    return backend.map((b) => text(byBackend.get(b)));
  } finally {
    await cdp.detach();
  }
}
/** セクションごとの、英字ラベルの文字(label)と、その前に付く章の番号の文字(before。無ければ null) */
async function eyebrows(page: Page) {
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")].map((sec) => ({ chn: sec.style.getPropertyValue("--lp-chn"), label: sec.querySelector(".lp-eyebrow")?.textContent ?? null })),
  );
  const rendered = await renderedTexts(page, "[data-lp-root] [data-lp-k~='sec'] .lp-eyebrow");
  let i = 0;
  return rows.map((r) => {
    const full = r.label === null ? null : rendered[i++];
    return { chn: r.chn, label: r.label, before: full !== null && r.label !== null && full.endsWith(r.label) && full.length > r.label.length ? full.slice(0, full.length - r.label.length) : null };
  });
}

test.describe("章の番号(和の「其の一」・力強いの「01」)", () => {
  test("和: 章のセクションだけ、上から「其の一」から。メインビジュアル・キャンペーン・予約の帯・出ないセクションは数えない", async ({ page }) => {
    await resetPage("styleAll");
    const sections = chapterPage();
    sections[7].hidden = true; // 非表示(お知らせ)
    await install("styleAll", sections, THEME("classic"));
    await preview(page, "styleAll", 1100);
    const rows = await eyebrows(page);
    // 出るセクション(メインビジュアルは「帯の印」の外): concept・campaign・price・cta・faq・stats(reasons は項目 0、news は非表示で出ない)
    expect(rows.map((r) => r.chn.trim() || null)).toEqual(["1", null, "2", null, "3", "4"]);
    const byLabel = Object.fromEntries(rows.filter((r) => r.label).map((r) => [r.label, r.before]));
    expect(byLabel).toMatchObject({ CONCEPT: "其の一", PRICE: "其の二", FAQ: "其の三", NUMBERS: "其の四" });
    expect(byLabel.CAMPAIGN ?? null, "キャンペーンには番号が付かない").toBeNull();
  });

  test("力強い: 「01」「02」…(連番)。ほかの 3 スタイルは番号なし(印はあっても、見せない)", async ({ page }) => {
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      await install("styleAll", chapterPage().map((s) => (s.id === "n1" ? { ...s, hidden: true } : s)), THEME(style));
      await preview(page, "styleAll", 1100);
      const rows = await eyebrows(page);
      const byLabel = Object.fromEntries(rows.filter((r) => r.label).map((r) => [r.label, r.before]));
      if (style === "bold") expect(byLabel, style).toMatchObject({ CONCEPT: "01", PRICE: "02", FAQ: "03", NUMBERS: "04" });
      else if (style === "classic") expect(byLabel.CONCEPT, style).toBe("其の一");
      else for (const l of ["CONCEPT", "PRICE", "FAQ", "NUMBERS"]) expect(/^(其の|\d)/.test(byLabel[l] ?? ""), `${style} ${l}: 番号なし(${byLabel[l]})`).toBe(false);
    }
  });

  test("和の「其の十二」「其の二十」と、21 以降の数字の幅: 320・390・1100 で、枠からはみ出さず、1 行に収まる", async ({ page }) => {
    test.setTimeout(90_000);
    await resetPage("styleAll");
    const concepts = Array.from({ length: 22 }, (_, i) => sec("concept", `c${i}`, "center", { heading: `見出し ${i + 1}`, body: "短い文章です。" }));
    await install("styleAll", [sec("hero", "h", "center"), ...concepts], THEME("classic"));
    const seen: Record<string, number> = {};
    for (const width of [320, 390, 1100]) {
      await preview(page, "styleAll", width);
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")].filter((e) => !e.querySelector("[data-lpm-hero]")).map((sec) => {
          const el = sec.querySelector<HTMLElement>(".lp-eyebrow")!;
          const r = el.getBoundingClientRect();
          const box = sec.getBoundingClientRect();
          return { label: el.textContent ?? "", width: r.width, left: r.left, right: r.right, boxRight: box.right, h2: sec.querySelector("h2")!.getBoundingClientRect().width, rootW: document.documentElement.scrollWidth - window.innerWidth };
        }),
      );
      const rendered = await renderedTexts(page, "[data-lp-root] [data-lp-k~='sec'] .lp-eyebrow");
      const nums = rendered.map((t, i) => t.slice(0, t.length - rows[i].label.length));
      expect(nums.filter((_, i) => [0, 11, 19, 20, 21].includes(i))).toEqual(["其の一", "其の十二", "其の二十", "21", "22"]);
      for (const r of rows) {
        expect(r.right, `幅 ${width}: 英字ラベルが枠の右へはみ出さない`).toBeLessThanOrEqual(r.boxRight + 0.5);
        expect(r.rootW, `幅 ${width}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
      }
      seen[`${width}/其の一`] = Math.round(rows[0].width * 10) / 10;
      seen[`${width}/其の十二`] = Math.round(rows[11].width * 10) / 10;
      seen[`${width}/其の二十`] = Math.round(rows[19].width * 10) / 10;
    }
    test.info().annotations.push({ type: "幅(px)", description: JSON.stringify(seen) });
  });
});

// ---- 列数 ----

type ColCase = { type: "stats" | "people" | "reasons" | "voices" | "news" | "flow" | "price" | "gallery"; variant: string; n: number; cols: number; id: string };
const stat = (i: number) => ({ value: `${(i + 1) * 12}`, unit: "件", label: `ラベル ${i + 1}`, caption: "" });
const person = (i: number) => ({ name: `人 ${i + 1}`, role: "スタイリスト", bio: "ひとこと", facts: ["", ""], photo: null, links: [] });
const reason = (i: number) => ({ title: `理由 ${i + 1}`, body: "本文です。" });
const voice = (i: number) => ({ text: `声 ${i + 1}`, name: "A さん", attribute: "" });
const newsItem = (i: number) => ({ date: `2026-12-0${(i % 9) + 1}`, title: `お知らせ ${i + 1}`, body: "本文", tag: "", url: "", image: null });
const step = (i: number) => ({ title: `手順 ${i + 1}`, body: "説明です。", duration: "", image: null });
const row = (i: number) => ({ name: `品名 ${i + 1}`, price: "¥1,000", from: false, unit: "", duration: "", desc: "説明", tag: "", photo: null });
const cases = (): { cs: ColCase[]; sections: ReturnType<typeof sec>[] } => {
  const cs: ColCase[] = [];
  const sections: ReturnType<typeof sec>[] = [];
  const add = (type: ColCase["type"], variant: string, n: number, cols: number, props: Record<string, unknown>) => {
    const id = `${type}-${variant}-${n}`;
    cs.push({ type, variant, n, cols, id });
    sections.push(sec(type, id, variant, { heading: `${type} ${variant} ${n}`, lead: "要約", ...props }));
  };
  for (let n = 1; n <= 8; n++) add("stats", "row", n, statsCols(n), { items: Array.from({ length: n }, (_, i) => stat(i)) });
  for (let n = 1; n <= 8; n++) add("people", "cards", n, peopleCols(n), { items: Array.from({ length: n }, (_, i) => person(i)) });
  for (let n = 1; n <= 6; n++) add("reasons", "cards", n, cardCols(n), { items: Array.from({ length: n }, (_, i) => reason(i)) });
  for (let n = 1; n <= 8; n++) add("voices", "cards", n, cardCols(n), { items: Array.from({ length: n }, (_, i) => voice(i)) });
  for (let n = 1; n <= 4; n++) add("news", "cards", n, cardCols(n), { limit: 5, staleDays: 0, items: Array.from({ length: n }, (_, i) => newsItem(i)) });
  for (let n = 1; n <= 8; n++) add("flow", "horizontal", n, flowCols(n, false, true), { steps: Array.from({ length: n }, (_, i) => step(i)) });
  for (let n = 1; n <= 8; n++) add("flow", "photo", n, flowCols(n, true, true), { steps: Array.from({ length: n }, (_, i) => step(i)) });
  for (let n = 1; n <= 8; n++) add("price", "photo", n, pricePhotoCols(n), { categories: [{ name: "基本", note: "", rows: Array.from({ length: n }, (_, i) => row(i)) }] });
  for (let n = 1; n <= 9; n++) add("gallery", "grid", n, galleryCols(n), { images: Array.from({ length: n }, (_, i) => ({ src: IMG(i + 11), caption: "" })) });
  return { cs, sections };
};

test.describe("項目の数で変わる列数(幅 1100・390・320)", () => {
  test("実際の並びが、列数の関数と同じ(1 段目の個数)。スマホでもはみ出さない", async ({ page }) => {
    test.setTimeout(240_000);
    await resetPage("styleAll");
    const all = cases();
    // ページに入るセクションは 40 まで(読み込むときに切られる)ので、30 個ずつに分けて見る
    for (let from = 0; from < all.cs.length; from += 30) {
    const cs = all.cs.slice(from, from + 30);
    // 公開ページと同じ描き方のプレビューで、セクションごとに 1 つの並べる箱を見る(セクションの順 = cs の順)
    await install("styleAll", [sec("hero", "h", "center"), ...all.sections.slice(from, from + 30)], THEME("natural"));
    for (const width of [1100, 390, 320]) {
      await preview(page, "styleAll", width);
      await page.addStyleTag({ content: "[data-lp-root] *{opacity:1 !important;transform:none !important;transition:none !important;animation:none !important}" });
      const got = await page.evaluate(() => {
        const secs = [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")].filter((e) => !e.querySelector("[data-lpm-hero]"));
        return secs.map((s) => {
          const el = s.querySelector<HTMLElement>("[data-lp-cols]");
          if (!el) return null;
          const kids = [...el.children].filter((c) => (c as HTMLElement).offsetParent !== null) as HTMLElement[];
          const top0 = Math.round(kids[0].getBoundingClientRect().top);
          return {
            declared: Number(el.getAttribute("data-lp-cols")),
            first: kids.filter((c) => Math.abs(Math.round(c.getBoundingClientRect().top) - top0) <= 2).length,
            count: kids.length,
            minW: Math.min(...kids.map((c) => c.getBoundingClientRect().width)),
            right: Math.max(...kids.map((c) => c.getBoundingClientRect().right)),
            boxRight: el.getBoundingClientRect().right,
            lastTop: Math.round(kids[kids.length - 1].getBoundingClientRect().top),
            lastW: Math.round(kids[kids.length - 1].getBoundingClientRect().width),
            boxW: Math.round(el.getBoundingClientRect().width),
          };
        });
      });
      expect(got).toHaveLength(cs.length);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `幅 ${width}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
      cs.forEach((c, i) => {
        const g = got[i];
        const why = `幅 ${width}・${c.type}/${c.variant} ${c.n} 個`;
        expect(g, `${why}: 並べる箱がある`).not.toBeNull();
        if (!g) return;
        expect(g.declared, `${why}: 印の列数`).toBe(c.cols);
        expect(g.count, `${why}: 並んだ個数`).toBe(c.n);
        expect(g.right, `${why}: 右にはみ出さない`).toBeLessThanOrEqual(g.boxRight + 1);
        expect(g.minW, `${why}: 幅が小さすぎない`).toBeGreaterThanOrEqual(width <= 390 ? 100 : 130);
        if (width === 1100) {
          // 1 段目の個数 = 列数(個数が列数に届かないときは個数)。2×2 のように、折り返して並ぶ並びも
          expect(g.first, `${why}: 1 段目の個数(列数 ${c.cols})`).toBe(Math.min(c.cols, c.n));
        }
      });
    }
    }
  });

  test("価格の写真つき: 3 行でも 2 列まで。最後の 1 つは 2 列分の幅(品名が 1 字ずつ折り返さない)", async ({ page }) => {
    await resetPage("styleAll");
    await install(
      "styleAll",
      [sec("hero", "h", "center"), sec("price", "p3", "photo", { heading: "料金", categories: [{ name: "基本", note: "", rows: [0, 1, 2].map((i) => ({ ...row(i), name: `メニュー名 ${String.fromCharCode(65 + i)}` })) }] })],
      THEME("natural"),
    );
    await preview(page, "styleAll", 1100);
    const r = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("[data-lp-cols]")!;
      const kids = [...el.children] as HTMLElement[];
      return { cols: Number(el.getAttribute("data-lp-cols")), rects: kids.map((k) => k.getBoundingClientRect()).map((b) => ({ x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width) })), names: kids.map((k) => k.querySelector<HTMLElement>("p")!.getBoundingClientRect().height) };
    });
    expect(r.cols).toBe(2);
    expect(r.rects[0].y).toBe(r.rects[1].y);
    expect(r.rects[2].y).toBeGreaterThan(r.rects[0].y);
    expect(r.rects[2].w).toBeGreaterThan(r.rects[0].w * 1.8); // 最後の 1 つは 2 列分
    for (const h of r.names) expect(h, "品名は 1 行(1 字ずつ折り返さない)").toBeLessThan(30);
  });
});

// ---- 編集画面 ----

const frame = (page: Page, id: string) => page.locator(`[data-section-id="${id}"]`);

test.describe("編集画面", () => {
  async function openReasons(page: Page, kind: PageKind = "style") {
    await resetPage(kind);
    await install(kind, [sec("hero", "h", "center"), sec("reasons", "r1", "cards", { items: [reason(0), { title: "", body: "" }] })], THEME("natural"));
    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page, kind);
  }
  const cols = (page: Page) => frame(page, "r1").locator("[data-lp-cols]").getAttribute("data-lp-cols");

  test("空の項目に最初の 1 字を打っても、打っている間は列数が動かない。欄を離れると、公開ページと同じ列数になる", async ({ page }) => {
    await openReasons(page);
    expect(await cols(page)).toBe("1"); // 公開ページに出るのは 1 個
    const empty = frame(page, "r1").locator('[data-lp-item="items.1"] [contenteditable]').first();
    await empty.click();
    await page.keyboard.type("あ");
    expect(await cols(page), "打っている間は 1 のまま(位置が飛ばない)").toBe("1");
    await page.keyboard.type("いう");
    expect(await cols(page)).toBe("1");
    await page.locator("[data-lp-canvas]").click({ position: { x: 4, y: 4 } });
    await expect.poll(() => cols(page)).toBe("2"); // 離れると数え直す(2 個 = 2 列)
    await waitSaved(page);
    // 公開と同じ描き方のプレビューも 2 列
    await preview(page, "style", 1100);
    await expect(page.locator("[data-lp-cols]").first()).toHaveAttribute("data-lp-cols", "2");
  });

  test("要約が空のときの注意: 編集画面だけに出る(公開ページ・プレビューには出ない)。要約を入れると消える", async ({ page }) => {
    await resetPage("style");
    await install("style", [sec("hero", "h", "center"), sec("price", "p1", "list", { heading: "料金", lead: "", categories: [{ name: "基本", note: "", rows: [row(0)] }] })], THEME("natural"));
    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page, "style");
    const hint = frame(page, "p1").locator("[data-lp-hint='lead']");
    await expect(hint).toBeVisible();
    await expect(hint).toContainText("要約");
    const lead = frame(page, "p1").locator("[contenteditable]").nth(2);
    await lead.click();
    await page.keyboard.type("すべて税込です。");
    await page.locator("[data-lp-canvas]").click({ position: { x: 4, y: 4 } });
    await expect(hint).toHaveCount(0);
    await waitSaved(page);
    // 要約を消したまま、公開と同じ描き方のプレビューには注意が出ない
    await install("style", [sec("hero", "h", "center"), sec("price", "p1", "list", { heading: "料金", lead: "", categories: [{ name: "基本", note: "", rows: [row(0)] }] })], THEME("natural"));
    await preview(page, "style", 1100);
    await expect(page.locator("[data-lp-hint]")).toHaveCount(0);
    expect(await page.locator("[data-lp-root]").innerText()).not.toContain("要約(1 行)を入れると");
  });

  test("従来方式(スタイルなし)の編集画面には、要約の注意も、補った英字ラベルも出ない", async ({ page }) => {
    await resetPage("style");
    await install("style", [sec("hero", "h", "center"), sec("concept", "c1", "center", { heading: "コンセプト", body: words(20) }), sec("price", "p1", "list", { heading: "料金", lead: "", categories: [{ name: "基本", note: "", rows: [row(0)] }] })], {
      style: undefined,
      color: undefined,
      density: undefined,
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page, "style");
    await expect(page.locator("[data-lp-hint]")).toHaveCount(0);
    await expect(frame(page, "c1").locator(".lp-eyebrow")).toHaveCount(0);
  });
});
