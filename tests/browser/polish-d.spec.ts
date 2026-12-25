// まとめの直し D その 1(編集画面と設定の細かい所。design/polish-spec-after-stage4.md の D1〜D18)を、本物の Chromium で測る:
//  ・D13/D18 LP の一覧の上のボタン(高さ 44・差 0・幅 320 で切れない)  ・D16 ページの設定の「削除」  ・D14 編集画面の共通部品(上へ・下へ・削除・選ぶ欄)
//  ・D3〜D6 設定 → 検索と AI への表示(見出し 1 回・サイト名の数え・手順の注意 1 回・説明 3 行以内と「詳しく見る」)  ・D17 店舗情報の補足
//  ・D1 パネルの項目行  ・D7 ギャラリーのヒント  ・D8 未入力の欄(PC・ホバー)  ・D9〜D12 公開の前の確認と一覧(札の色・一行・折れ・順)  ・D15 価格欄
// (D2 の Google のお店の確認は seo-check.spec.ts、D5 の 1 回は seo.spec.ts にもある)
// 設定は読むだけ(入力しても保存しない)。編集画面の試験は、共有の「style」ページの下書きを入れ替え、終わりに初期へ戻す。外へは通信しない
import type { Page } from "@playwright/test";
import { needsFix } from "@/lp/core/needs";
import { buildTemplateDoc, getTemplate } from "@/lp/templates";
import type { LpDoc } from "@/lp/core/doc";
import { PAGE_ID } from "./docs";
import { expect, openDb, resetPage, test } from "./fixtures";
import { type Rgba, ratio } from "./polish-util";
import { install, sec } from "./rhythm-docs";

const STYLE_ID = PAGE_ID.style;
test.afterAll(async () => {
  await resetPage("style");
});

const rgb = (s: string): Rgba => {
  const m = /rgba?\(([^)]+)\)/.exec(s);
  if (!m) throw new Error(`色を読めません: ${s}`);
  const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return { r: r / 255, g: g / 255, b: b / 255, a };
};
type Box = { w: number; h: number; x: number; y: number; right: number; bottom: number };
const boxOf = async (loc: ReturnType<Page["locator"]>): Promise<Box> => {
  const b = (await loc.boundingBox())!;
  return { w: b.width, h: b.height, x: b.x, y: b.y, right: b.x + b.width, bottom: b.y + b.height };
};
const noOverflow = async (page: Page, label: string) => {
  const d = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(d.sw, `${label}: 横にはみ出す`).toBeLessThanOrEqual(d.cw);
};
const size = async (page: Page, w: number, h = 900) => page.setViewportSize({ width: w, height: h });
const installDoc = async (doc: LpDoc) => {
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify(doc), STYLE_ID] });
  c.close();
};
/** 見本の文が残るページ(サロンの見本の下書きのまま) */
const sampleDoc = (extra: ReturnType<typeof sec>[] = []): LpDoc => {
  const d = buildTemplateDoc(getTemplate("salon-luxe")!);
  return { ...d, sections: [...d.sections, ...extra] };
};
const faqEmpty = (id: string, n: number) => sec("faq", id, null, { items: Array.from({ length: n }, (_, i) => ({ q: "", a: `答え ${i + 1}` })) });
/** 文字の欄の中の、文字ごとの上の位置(同じ行の文字は、上の位置が同じ) */
const lineTops = (page: Page, selector: string, needle: string) =>
  page.evaluate(
    ([sel, text]) => {
      const root = document.querySelector(sel)!;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const at = (n.textContent ?? "").indexOf(text);
        if (at < 0) continue;
        const tops: number[] = [];
        for (let i = 0; i < text.length; i++) {
          const r = document.createRange();
          r.setStart(n, at + i);
          r.setEnd(n, at + i + 1);
          tops.push(Math.round(r.getBoundingClientRect().top));
        }
        return tops;
      }
      return null;
    },
    [selector, needle] as const,
  );

// ---------- D13 / D18: LP の一覧の上のボタン ----------
test.describe("D13・D18: LP の一覧の上のボタン", () => {
  const names = ["ナビ・フッター", "かんたん開設", "LP を作成"];
  for (const w of [1100, 390]) {
    test(`幅 ${w}: 3 つとも高さ 44・差 0`, async ({ page }) => {
      await size(page, w);
      await page.goto("/admin/lp");
      const hs: number[] = [];
      for (const n of names) {
        const link = page.locator("main").getByRole("link", { name: n, exact: true });
        await expect(link, n).toBeVisible();
        hs.push((await boxOf(link)).h);
      }
      for (const h of hs) expect(h).toBeGreaterThanOrEqual(43.5);
      expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(0.5);
      expect(hs[0], "高さは 44").toBeLessThanOrEqual(44.5);
      await noOverflow(page, `一覧 ${w}`);
    });
  }
  test("幅 320: 「LP を作成」が右で切れない(折り返してよい)・横にはみ出さない", async ({ page }) => {
    await size(page, 320);
    await page.goto("/admin/lp");
    for (const n of names) {
      const link = page.locator("main").getByRole("link", { name: n, exact: true });
      const b = await boxOf(link);
      expect(b.x, `${n} の左`).toBeGreaterThanOrEqual(0);
      expect(b.right, `${n} の右が画面の外`).toBeLessThanOrEqual(320);
      expect(b.h).toBeGreaterThanOrEqual(43.5);
      // 文字が箱からあふれていない
      const clipped = await link.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(clipped, `${n} の文字が切れている`).toBe(false);
    }
    await noOverflow(page, "一覧 320");
  });
});

// ---------- D16: ページの設定の「削除」 ----------
test.describe("D16: ページの設定の「削除」", () => {
  const del = (page: Page) => page.locator("main button.btn-danger", { hasText: "削除" }).first();
  test("幅 390: 44px 以上", async ({ page }) => {
    await size(page, 390);
    await page.goto(`/admin/lp/${PAGE_ID.input}`);
    await expect(del(page)).toBeVisible();
    expect((await boxOf(del(page))).h).toBeGreaterThanOrEqual(43.5);
    await noOverflow(page, "ページの設定 390");
  });
  test("幅 1100: PC も 44px(MyCRM と同じ)", async ({ page }) => {
    await size(page, 1100);
    await page.goto(`/admin/lp/${PAGE_ID.input}`);
    await expect(del(page)).toBeVisible();
    expect((await boxOf(del(page))).h).toBeCloseTo(44, 0);
  });
});

// ---------- 設定 → 検索と AI への表示(D3・D4・D5・D6) ----------
test.describe("設定 → 検索と AI への表示", () => {
  test("D3: 「検索と AI への表示」は画面に 1 回だけ。見出しの段が飛ばない", async ({ page }) => {
    await size(page, 1100);
    await page.goto("/admin/settings/search");
    await expect(page.locator("#seo-siteName")).toBeVisible();
    await expect(page.locator("main").getByText("検索と AI への表示", { exact: true })).toHaveCount(1);
    const levels = await page.locator("main").locator("h1, h2, h3, h4, h5, h6").evaluateAll((hs) => hs.map((h) => Number(h.tagName.slice(1))));
    expect(levels.length).toBeGreaterThan(0);
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `見出しの段が飛ぶ: ${levels.join(",")}`).toBeLessThanOrEqual(1);
  });

  test("D4: サイト名に「n / 40 文字」(サイトの説明の数えと同じ形)。40 を超えて打てない。説明の文", async ({ page }) => {
    await size(page, 1100);
    await page.goto("/admin/settings/search");
    const input = page.locator("#seo-siteName");
    const count = page.locator("#seo-siteName-count");
    await expect(count).toHaveText(/^\d+ \/ 40 文字$/);
    await expect(count).toHaveAttribute("aria-live", "polite");
    expect(await count.evaluate((el) => getComputedStyle(el).textAlign)).toBe("right");
    // サイトの説明の数えと同じ形(右寄せ・読み上げ)
    const desc = page.locator("#seo-siteDescription-count");
    expect(await desc.evaluate((el) => getComputedStyle(el).textAlign)).toBe("right");
    expect(await count.evaluate((el) => getComputedStyle(el).fontSize)).toBe(await desc.evaluate((el) => getComputedStyle(el).fontSize));
    await input.fill("あ".repeat(45));
    expect((await input.inputValue()).length).toBe(40);
    await expect(count).toHaveText("40 / 40 文字");
    await input.fill("あいう");
    await expect(count).toHaveText("3 / 40 文字");
    await expect(page.locator("#seo-siteName-help")).toHaveText("空のときは、「設定 → 店舗情報」の店名を使います。");
    await expect(input).toHaveAttribute("aria-describedby", /seo-siteName-count/);
  });

  test("D5: 「画面の名前は変わることがあります」は 1 回だけ。手順の一覧の前", async ({ page }) => {
    await size(page, 1100);
    await page.goto("/admin/settings/search");
    const note = page.getByText("画面の名前は変わることがあります");
    await expect(note).toHaveCount(1);
    const list = page.locator("main ol").first();
    await expect(list).toBeVisible();
    expect((await boxOf(note)).y).toBeLessThan((await boxOf(list)).y);
    expect(await list.getByText("画面の名前は変わることがあります").count()).toBe(0);
  });

  // 文の前(元)→ 後。畳んだ文は、元の内容を落とさない
  const TEXTS: Record<string, { help: string; more: string }> = {
    aiSearch: { help: "ChatGPT・Claude・Perplexity などが、質問に答えるときにお店のページを調べて紹介できるようにします。オフにしても、Google・Bing の通常の検索には影響しません。", more: "オフにすると、これらの AI の答えにお店が出なくなることがあります。" },
    aiTraining: { help: "お店のページの文章や写真を、AI が学習するために集めてよいかを選びます。オフにしても、検索や AI 検索への表示は変わらない、と各社が説明しています。", more: "利用者の操作でその場で読みに来る AI は、この設定に従わないことがあります。" },
    llmsTxt: { help: "お店の概要とページの一覧を書いた、AI 向けの案内ファイルを出します。ふつうはオフのままで問題ありません。", more: "Google は使わないと明記しており、ほかの AI が使うという公式の説明は確認できていません。" },
  };
  test("D6: 幅 390 で、見出しの下の説明が 3 行以内。畳んだ文は「詳しく見る」に入っている(44px 以上・キーボードで開ける)", async ({ page }) => {
    await size(page, 390);
    await page.goto("/admin/settings/search");
    await expect(page.locator("#seo-siteName")).toBeVisible();
    // 「もっと細かい設定」の中も測れるよう、開く
    await page.locator("details").evaluateAll((ds) => ds.forEach((d) => ((d as HTMLDetailsElement).open = true)));
    const lines = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-switch]")].map((s) => {
        const p = s.querySelector<HTMLElement>("[id$=-help]")!;
        return { name: s.dataset.switch!, lines: Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight)) };
      }),
    );
    expect(lines.map((l) => l.name).sort()).toEqual(["aiSearch", "aiTraining", "indexNow", "indexable", "llmsTxt"]);
    for (const l of lines) expect(l.lines, `${l.name} の説明の行数`).toBeLessThanOrEqual(3);
    for (const [name, t] of Object.entries(TEXTS)) {
      const sw = page.locator(`[data-switch="${name}"]`);
      await expect(sw.locator("[id$=-help]")).toHaveText(t.help);
      const more = sw.locator("details[data-switch-more]");
      const summary = more.locator("summary");
      // 開いている間は「閉じる ▴」(D2 の E11)
      await expect.poll(() => summary.evaluate((el) => (el as HTMLElement).innerText)).toBe("閉じる ▴");
      const b = await boxOf(summary);
      expect(b.h, `${name} の「詳しく見る」の高さ`).toBeGreaterThanOrEqual(43.5);
      expect(b.w).toBeGreaterThanOrEqual(43.5);
      // 閉じている間は文を見せず、キーボードで開ける
      await more.evaluate((d) => ((d as HTMLDetailsElement).open = false));
      await expect(sw.locator("[id$=-more]")).toBeHidden();
      await expect.poll(() => summary.evaluate((el) => (el as HTMLElement).innerText)).toBe("詳しく見る ▾");
      expect((await boxOf(summary)).h, `${name} 閉じたときの「詳しく見る」の高さ`).toBeGreaterThanOrEqual(43.5);
      await summary.focus();
      await page.keyboard.press("Enter");
      await expect(more).toHaveJSProperty("open", true);
      await expect(sw.locator("[id$=-more]")).toHaveText(t.more);
    }
    await noOverflow(page, "検索と AI 390");
  });

  test("D6: 幅 320 / 1100 でも横にはみ出さない・PC は説明がスイッチの左に並ぶまま", async ({ page }) => {
    for (const w of [320, 1100]) {
      await size(page, w);
      await page.goto("/admin/settings/search");
      await expect(page.locator("#seo-siteName")).toBeVisible();
      await noOverflow(page, `検索と AI ${w}`);
    }
    const sw = page.locator('[data-switch="aiSearch"]');
    const help = await boxOf(sw.locator("[id$=-help]"));
    const button = await boxOf(sw.getByRole("switch"));
    expect(help.right).toBeLessThanOrEqual(button.x + 0.5);
    expect(help.y).toBeLessThan(button.bottom);
  });
});

// ---------- D17: 店舗情報の補足 ----------
test("D17: 設定 → 店舗情報の電話番号の補足は、幅 320 でも語の途中で折れない(文は同じ)", async ({ page }) => {
  await size(page, 320);
  await page.goto("/admin/settings");
  const note = page.locator("#shopPhoneNote");
  await expect(note).toBeVisible();
  await expect(note).toHaveText("番号だけを入れてください。受付時間などの補足は、ページの「基本情報の表」に項目を追加して書けます");
  for (const word of ["受付時間", "補足", "基本情報の表", "項目", "追加"]) {
    const tops = await lineTops(page, "#shopPhoneNote", word);
    expect(tops, word).not.toBeNull();
    expect(new Set(tops).size, `「${word}」が行の途中で折れている`).toBe(1);
  }
  await noOverflow(page, "店舗情報 320");
});

// ---------- 編集画面 ----------
const open = async (page: Page, w: number, query = "") => {
  await size(page, w, 900);
  await page.goto(`/admin/lp-editor/${STYLE_ID}${query}`);
  await expect(page.locator("[data-lp-canvas]")).toBeVisible();
  await expect(page.locator('[contenteditable="plaintext-only"]').first()).toBeVisible();
};
const pick = async (page: Page, id: string) => {
  await page.locator(`[data-section-id="${id}"] [contenteditable]`).first().click();
  await expect(page.locator("[data-lp-panel]")).toBeVisible();
};
/** 選んだセクションの「内容」の欄(ListEditor などは、こちらに出る) */
const pickContent = async (page: Page, id: string) => {
  await pick(page, id);
  await page.getByRole("tab", { name: "内容" }).click();
  await expect(page.getByRole("tab", { name: "内容" })).toHaveAttribute("aria-selected", "true");
};

/** SelectField の高さ(幅 1100。管理画面の欄は 44px) */
const PC_SELECT_H = 44;

test.describe("D14: 編集画面の共通部品(上へ・下へ・削除・選ぶ欄)", () => {
  const TYPES = ["faq", "contact", "info", "price", "reasons", "news", "people", "stats", "flow"] as const;
  const docSections = () => TYPES.map((t) => sec(t, `s-${t}`, null));
  const MOVE = /(を上へ|を下へ|を削除)$/;
  type M = { btn: { w: number; h: number; name: string }[]; selects: number[]; legendW: number[]; gaps: number[] };
  const measure = (page: Page, id: string): Promise<M> =>
    page.evaluate(
      ([sid, src]) => {
        const re = new RegExp(src);
        const panel = document.querySelector("[data-lp-panel]")!;
        const btns = [...panel.querySelectorAll<HTMLElement>("button[aria-label]")].filter((b) => re.test(b.getAttribute("aria-label") ?? ""));
        const rects = btns.map((b) => b.getBoundingClientRect());
        const gaps: number[] = [];
        for (let i = 0; i < btns.length; i++)
          for (let j = i + 1; j < btns.length; j++) {
            const a = rects[i];
            const b = rects[j];
            const dx = Math.max(a.left - b.right, b.left - a.right);
            const dy = Math.max(a.top - b.bottom, b.top - a.bottom);
            gaps.push(Math.max(dx, dy));
          }
        // 選ぶ欄(SelectField)。ボタンの行き先の欄(グループつき)は別の部品なので数えない
        const selects = [...panel.querySelectorAll<HTMLSelectElement>("select.field")].filter((s) => !s.querySelector("optgroup")).map((s) => s.getBoundingClientRect().height);
        const legendW = [...panel.querySelectorAll<HTMLElement>("fieldset > div > legend")].map((l) => l.getBoundingClientRect().width);
        void sid;
        return { btn: rects.map((r, i) => ({ w: r.width, h: r.height, name: btns[i].getAttribute("aria-label") ?? "" })), selects, legendW, gaps };
      },
      [id, MOVE.source] as const,
    );

  test("幅 390: 上へ・下へ・削除は 44×44(間 2px 以上)・選ぶ欄は高さ 44・見出しの欄が細くならない", async ({ page }) => {
    await install("style", docSections(), {});
    await open(page, 390);
    let selects = 0;
    for (const t of TYPES) {
      await pickContent(page, `s-${t}`);
      const m = await measure(page, `s-${t}`);
      expect(m.btn.length, `${t}: 並べ替えのボタン`).toBeGreaterThan(0);
      for (const b of m.btn) {
        expect(b.w, `${t} ${b.name} の幅`).toBeGreaterThanOrEqual(43.5);
        expect(b.h, `${t} ${b.name} の高さ`).toBeGreaterThanOrEqual(43.5);
      }
      for (const g of m.gaps) expect(g, `${t}: ボタンの間`).toBeGreaterThanOrEqual(2);
      for (const h of m.selects) expect(h, `${t}: 選ぶ欄の高さ`).toBeGreaterThanOrEqual(43.5);
      selects += m.selects.length;
    }
    expect(selects, "選ぶ欄をひとつも測れていない").toBeGreaterThan(0);
    await noOverflow(page, "編集画面 390");
  });

  test("幅 320: 見出しの欄(「項目 1」など)が 1 文字幅にならない・ボタンは画面の中", async ({ page }) => {
    await install("style", docSections(), {});
    await open(page, 320);
    for (const t of TYPES) {
      await pickContent(page, `s-${t}`);
      const m = await measure(page, `s-${t}`);
      for (const w of m.legendW) expect(w, `${t}: 見出しの欄の幅`).toBeGreaterThanOrEqual(48);
      for (const b of m.btn) expect(b.w).toBeGreaterThanOrEqual(43.5);
      const right = await page.evaluate(() => Math.max(...[...document.querySelectorAll<HTMLElement>("[data-lp-panel] button[aria-label]")].map((b) => b.getBoundingClientRect().right)));
      expect(right, `${t}: ボタンが画面の右で切れる`).toBeLessThanOrEqual(320);
    }
    await noOverflow(page, "編集画面 320");
  });

  // PC(幅 1100)も、管理画面のボタン・欄は 44px(MyCRM と同じ)
  test("幅 1100: ボタン 44×44・選ぶ欄の高さ", async ({ page }) => {
    await install("style", docSections(), {});
    await open(page, 1100);
    let selects = 0;
    for (const t of TYPES) {
      await pickContent(page, `s-${t}`);
      const m = await measure(page, `s-${t}`);
      for (const b of m.btn) {
        expect(b.w, `${t} ${b.name}`).toBeCloseTo(44, 0);
        expect(b.h, `${t} ${b.name}`).toBeCloseTo(44, 0);
      }
      for (const h of m.selects) expect(h, `${t}: 選ぶ欄の高さ`).toBeCloseTo(PC_SELECT_H, 0);
      selects += m.selects.length;
    }
    expect(selects).toBeGreaterThan(0);
  });
});

test.describe("D1: パネル(380px)の項目行", () => {
  test("状態が見出しの上・本文が行の幅の 90% 以上", async ({ page }) => {
    await install("style", [sec("hero", "h", "center")], {});
    await open(page, 1100);
    await page.locator("[data-open-seo]").click();
    const rows = page.locator("[data-seo-panel] li[data-seo-item]");
    await expect(rows.first()).toBeVisible();
    const n = await rows.count();
    expect(n).toBeGreaterThan(1);
    for (let i = 0; i < n; i++) {
      const row = rows.nth(i);
      const li = await boxOf(row);
      const parts = await row.evaluate((el) => {
        const grid = el.firstElementChild as HTMLElement;
        const [status, body] = [grid.children[0] as HTMLElement, grid.children[1] as HTMLElement];
        const r = (e: Element) => e.getBoundingClientRect();
        return { statusBottom: r(status).bottom, bodyTop: r(body).top, bodyW: r(body).width, gridW: r(grid).width };
      });
      expect(parts.statusBottom, `行 ${i}: 状態が見出しより上`).toBeLessThanOrEqual(parts.bodyTop + 1);
      expect(parts.bodyW / li.w, `行 ${i}: 本文の幅の割合`).toBeGreaterThanOrEqual(0.9);
    }
  });
});

test("D7: ギャラリーのヒントは、最初の写真の直前。「説明文」の欄の直下ではない・2 文目に「画面には出ません…」が続く", async ({ page }) => {
  await resetPage("direct2");
  await page.goto(`/admin/lp-editor/${PAGE_ID.direct2}`);
  await expect(page.locator("[data-lp-canvas]")).toBeVisible();
  await pickContent(page, "g");
  const hint = page.getByText("「キャプション」は写真の下に出ます。「写真の説明」は、検索や読み上げのために使います。");
  await expect(hint).toHaveCount(1);
  await expect(hint).toContainText("画面には出ません。空のままなら、近くの文字を使います");
  const first = page.getByLabel("写真 1 のキャプション");
  const h = await boxOf(hint);
  const f = await boxOf(first);
  expect(h.bottom, "ヒントが最初の写真の上").toBeLessThanOrEqual(f.y);
  // ヒントと最初の写真の間に、ほかの欄が入らない
  const between = await page.evaluate(() => {
    const p = [...document.querySelectorAll<HTMLElement>("[data-lp-panel] p")].find((e) => e.textContent?.startsWith("「キャプション」は写真の下に出ます"))!;
    const next = p.nextElementSibling as HTMLElement | null;
    return !!next?.querySelector("img, input");
  });
  expect(between).toBe(true);
  await resetPage("direct2");
});

test.describe("D8: 未入力の欄(PC)の破線は、ふだんも重ねたときも、濃い黄土色の 2px 破線で、実際の背景との差が 3:1 以上(強調色の帯の上も同じ)。まわりに白い 5px の縁がある", () => {
  test("地の上・帯の上・強調色の帯の上: すべて rgb(133, 86, 0)・2px・dashed・白い 5px の縁・背景(縁の白)との差 3:1 以上", async ({ page }) => {
    // 地の上 = 質問の欄(faq)、帯の上 = 見出し(hero の中央寄せ。地が --lp-surface)、強調色の帯の上 = 写真を大きくする形の hero(地が --lp-accent)
    await install("style", [sec("hero", "hc", "center", { title: "" }), faqEmpty("fx", 2), sec("hero", "hp", "photo", { title: "" })], { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    await open(page, 1100);
    const marks = page.locator("[data-lp-canvas] .lp-need-mark");
    const n = await marks.count();
    expect(n).toBeGreaterThan(2);
    const seen = { ground: 0, band: 0, accent: 0 };
    for (let i = 0; i < n; i++) {
      const m = marks.nth(i);
      await m.scrollIntoViewIfNeeded();
      const read = () =>
        m.evaluate((el) => {
          const c = getComputedStyle(el);
          // 背景: 祖先をたどって不透明になるまで(半透明は重ねる)
          const parse = (s: string) => {
            const k = document.createElement("canvas").getContext("2d")!;
            k.fillStyle = "#000";
            k.fillStyle = s;
            k.fillRect(0, 0, 1, 1);
            const d = k.getImageData(0, 0, 1, 1).data;
            return { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: d[3] / 255 };
          };
          const layers: { r: number; g: number; b: number; a: number }[] = [];
          for (let e: Element | null = el.parentElement; e; e = e.parentElement) {
            const b = parse(getComputedStyle(e).backgroundColor);
            if (b.a > 0) layers.push(b);
            if (b.a > 0.99) break;
          }
          let out = { r: 1, g: 1, b: 1, a: 1 };
          for (const l of layers.reverse()) out = { r: l.r * l.a + out.r * (1 - l.a), g: l.g * l.a + out.g * (1 - l.a), b: l.b * l.a + out.b * (1 - l.a), a: 1 };
          // ページの地・帯の色(--lp-bg / --lp-surface)を、同じ方法で色にする
          const root = getComputedStyle(document.querySelector("[data-lp-canvas] [style*='--lp-bg']")!);
          const near = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.02;
          const kind = el.closest('[class~="bg-(--lp-accent)"]') ? "accent" : near(out, parse(root.getPropertyValue("--lp-bg"))) ? "ground" : near(out, parse(root.getPropertyValue("--lp-surface"))) ? "band" : "other";
          return { style: c.outlineStyle, width: c.outlineWidth, color: c.outlineColor, shadow: c.boxShadow, hover: el.matches(":hover"), bg: out, kind };
        });
      const idle = await read();
      await m.hover();
      const over = await read();
      expect(over.hover, `${i}: マウスが乗っていない`).toBe(true);
      expect(["ground", "band", "accent"], `${i}: 背景の種類(${idle.kind})`).toContain(idle.kind);
      seen[idle.kind as keyof typeof seen]++;
      for (const [label, o] of [["ふだん", idle], ["重ねたとき", over]] as const) {
        expect(o.style, `${i} ${label}`).toBe("dashed");
        expect(o.width, `${i} ${label}`).toBe("2px");
        // 強調色の帯・写真の上も、同じ濃い黄土色(橙の例外はない)。破線のまわり 5px は白い縁(破線の背景は、いつも白)
        expect(o.color, `${i} ${label}(${idle.kind})`).toBe("rgb(133, 86, 0)");
        expect(o.shadow, `${i} ${label}(${idle.kind}): 白い 5px の縁`).toBe("rgb(255, 255, 255) 0px 0px 0px 5px");
        expect(ratio(rgb(o.color), { r: 1, g: 1, b: 1, a: 1 }), `${i} ${label}: 破線と縁の白との差`).toBeGreaterThanOrEqual(3);
        if (idle.kind !== "accent") expect(ratio(rgb(o.color), o.bg), `${i} ${label}: ${idle.kind} の実際の背景との差`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(seen.ground, "地の上の欄").toBeGreaterThan(0);
    expect(seen.band, "帯の上の欄").toBeGreaterThan(0);
    expect(seen.accent, "強調色の帯の上の欄").toBeGreaterThan(0);
  });
});

test.describe("D9〜D12: 札・一行・折れ・順(公開の前の確認と、編集画面の一覧)", () => {
  const dlgOpen = async (page: Page, w: number) => {
    await open(page, w);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    return dlg;
  };
  const NOTE = "見本の文は、1 文字でも書き換えると消えます";

  test("D9: 「未入力」だけ橙の札(文字 4.5:1 以上)。「見本の文」は青のまま。一覧でも同じ", async ({ page }) => {
    await installDoc(sampleDoc([faqEmpty("fx", 2)]));
    const dlg = await dlgOpen(page, 1100);
    const tag = (text: string) => dlg.getByTestId("publish-check-rows").locator("span", { hasText: new RegExp(`^${text}$`) }).first();
    const read = (loc: ReturnType<Page["locator"]>) => loc.evaluate((el) => ({ color: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopColor }));
    const empty = await read(tag("未入力"));
    const sample = await read(tag("見本の文"));
    expect(empty).toEqual({ color: "rgb(133, 86, 0)", bg: "rgb(255, 246, 229)", border: "rgb(242, 222, 176)" });
    expect(sample).not.toEqual(empty);
    expect(ratio(rgb(empty.color), rgb(empty.bg))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgb(sample.color), rgb(sample.bg))).toBeGreaterThanOrEqual(4.5);
    // 文字は変えない
    await expect(tag("未入力")).toHaveText("未入力");
    await expect(tag("見本の文")).toHaveText("見本の文");
    // 上の帯の札(青)と「見本の文」は同じ色
    await dlg.getByRole("button", { name: "先に直す(一覧へ)" }).click();
    const pill = page.getByTestId("fix-tag");
    await expect(pill).toBeVisible();
    const pillBg = await pill.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(pillBg).toBe(sample.bg);
    // 一覧の札
    const list = page.getByTestId("fix-list");
    await expect(list).toBeVisible();
    const bgOf = (kind: string) => list.locator(`[data-fix-kind="${kind}"] > span:last-child`).first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const lists = { empty: await bgOf("empty"), sample: await bgOf("sample") };
    expect(lists.empty).toBe(empty.bg);
    expect(lists.sample).toBe(sample.bg);
  });

  test("D10: 「見本の文は、1 文字でも書き換えると消えます」が確認の上と一覧の上に。見本の文が 0 件のときは出さない", async ({ page }) => {
    await installDoc(sampleDoc());
    const dlg = await dlgOpen(page, 1100);
    await expect(dlg.getByText(NOTE)).toHaveCount(1);
    await dlg.getByRole("button", { name: "先に直す(一覧へ)" }).click();
    await expect(page.locator("[data-fix-list]").getByText(NOTE)).toHaveCount(1);
    // 「先に直す」を押すと 50ms あとに一覧へスクロールする。注意の文と 1 行目を別々の読み取りで測ると
    // スクロールの前後の位置を比べてしまうので、同じ 1 回の読み取り(ページの中の 1 回)で測る
    const pos = await page.locator("[data-fix-list]").getByText(NOTE).evaluate((note) => {
      const row = note.closest("[data-fix-list]")!.querySelector<HTMLElement>('[data-testid="fix-list"] [data-fix-kind]')!;
      return { noteBottom: note.getBoundingClientRect().bottom, rowTop: row.getBoundingClientRect().top };
    });
    expect(pos.noteBottom).toBeLessThanOrEqual(pos.rowTop);
    // 見本の文が 0 件(未入力だけ)
    await install("style", [faqEmpty("fx", 2)], {});
    const d2 = await dlgOpen(page, 1100);
    await expect(d2.getByText("か所に、まだ何も入っていません")).toBeVisible();
    await expect(d2.getByText(NOTE)).toHaveCount(0);
    await d2.getByRole("button", { name: "先に直す(一覧へ)" }).click();
    await expect(page.getByTestId("fix-list")).toBeVisible();
    await expect(page.getByText(NOTE)).toHaveCount(0);
  });

  for (const w of [320, 390]) {
    test(`D11: 幅 ${w}: 「(数字・価格を含む)」が行の途中で折れない・横にはみ出さない`, async ({ page }) => {
      await installDoc(sampleDoc());
      const dlg = await dlgOpen(page, w);
      await expect(dlg.getByText("(数字・価格を含む)")).toBeVisible();
      const tops = await lineTops(page, '[data-testid="publish-check"]', "(数字・価格を含む)");
      expect(tops).not.toBeNull();
      expect(new Set(tops).size, `「(数字・価格を含む)」が折れている: ${tops}`).toBe(1);
      await noOverflow(page, `公開の前の確認 ${w}`);
      const over = await dlg.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(over).toBe(false);
    });
  }

  test("D12: 確認の一覧は未入力が先。「ほか N 件」に未入力が入らない。編集画面の一覧は文書の順のまま", async ({ page }) => {
    const doc = sampleDoc([faqEmpty("fx", 3)]);
    const fix = needsFix(doc);
    expect(fix.empty.length).toBe(3);
    expect(fix.sample.length).toBeGreaterThan(5);
    await installDoc(doc);
    const dlg = await dlgOpen(page, 1100);
    const kinds = await dlg.getByTestId("sample-rows").locator("li").evaluateAll((lis) => lis.map((li) => li.getAttribute("data-fix-kind")));
    expect(kinds).toEqual(["empty", "empty", "empty", "sample", "sample"]);
    await expect(dlg.getByText(`ほか ${fix.all.length - 5} 件`)).toBeVisible();
    // 編集画面の一覧: 文書の順(未入力は、自分のセクションの位置)
    await dlg.getByRole("button", { name: "先に直す(一覧へ)" }).click();
    const listKinds = await page.getByTestId("fix-list").locator("[data-fix-kind]").evaluateAll((els) => els.map((e) => e.getAttribute("data-fix-kind")));
    expect(listKinds).toEqual(fix.all.map((i) => i.kind));
    expect(listKinds.indexOf("empty")).toBeGreaterThan(0); // 未入力が一番上に動いていない
  });

  test("D12: 未入力が 5 件より多いときは、未入力を全部出す", async ({ page }) => {
    const doc = sampleDoc([faqEmpty("fx", 7)]);
    const fix = needsFix(doc);
    expect(fix.empty.length).toBe(7);
    await installDoc(doc);
    const dlg = await dlgOpen(page, 1100);
    const kinds = await dlg.getByTestId("sample-rows").locator("li").evaluateAll((lis) => lis.map((li) => li.getAttribute("data-fix-kind")));
    expect(kinds).toEqual(Array(7).fill("empty"));
    await expect(dlg.getByText(`ほか ${fix.all.length - 7} 件`)).toBeVisible();
  });
});

test.describe("D15: メニュー表の価格欄(幅 390)", () => {
  test("価格が空の欄の案内は「入れてください」・12px・2 行まで。品名の幅は 120px 以上", async ({ page }) => {
    const row = (name: string) => ({ name, price: "", from: false, unit: "", duration: "", desc: "", tag: "", photo: null, photoAlt: "" });
    await install("style", [sec("price", "pr", null, { categories: [{ name: "メニュー", note: "", rows: [row("シャンプーとカットのセットメニュー"), row("カラー")] }] })], {});
    await open(page, 390);
    const item = page.locator('[data-section-id="pr"] [data-lp-item="categories.0.rows.0"]');
    await expect(item).toBeVisible();
    const need = item.locator(".lp-need-mark");
    await expect(need).toHaveCount(1);
    const m = await need.evaluate((el) => {
      const b = getComputedStyle(el, "::before");
      return { content: b.content, fontSize: b.fontSize, lineHeight: b.lineHeight, height: el.getBoundingClientRect().height };
    });
    expect(m.content).toBe('"入れてください"');
    expect(m.fontSize).toBe("12px");
    const lh = Number.isNaN(parseFloat(m.lineHeight)) ? 12 * 1.5 : parseFloat(m.lineHeight);
    expect(m.height / lh, "案内の行数").toBeLessThanOrEqual(2.05);
    // 品名が長いときの、品名が使える幅(長い品名は、この幅いっぱいまで広がる)
    const name = await boxOf(item.locator("[contenteditable]").first());
    expect(name.w, "品名の幅").toBeGreaterThanOrEqual(120);
    await noOverflow(page, "価格の欄 390");
  });
});
