// PR #21(P7b)のレビューで見つかった 7 件の直しを、本物の Chromium で確かめる(プレビュー = 公開と同じ描き方)。どれも、直す前は失敗する確認:
//  1. スマホ(幅 390・320)で札の行が横にスクロールするとき、矢印キー・Tab で着いた札が、行の箱の中(3px の輪郭 + 2px の離れも含む)に入る。PC は折り返したまま
//  2. 年表(縦)の点が、地(白・黄・オレンジ・紺・プリセット × 5 スタイル × 帯 a・b)と 3:1 以上
//  3. 選んだ札の縁(2px 以上)が地と 3:1 以上。✓・文字は 4.5 以上のまま
//  4. 年表(写真つき)の 1〜4 件(PC): 写真と文章が 50:50・写真(年の面も)は最大 400px・列の左端・4:3。スマホ・5 件以上の 3 列は変わらない
//  5. 年表(文章)の 1 列は最大 720px。2 段組の幅は変わらない
//  6. 絞り込み中だけ、施工事例(グリッド・ビフォーアフター)は元の列の幅のまま左から詰める。絞り込み前(「すべて」・「ほかの事例」を開いたあと)の最後の段は中央
//  7. 分類が無い(空・1 種類だけ)ときも、最初の件数(グリッド 6・表 8・ビフォーアフター 4)と「ほかの事例も見る」が動く
// 写真(INDUSTRY_FIX_SHOTS にフォルダーを渡すと、確認用の画像を書き出す。PR の確認用)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { expect, resetPage, test } from "./fixtures";
import { FREEZE, matrix, THEME, TYPES, VARIANTS } from "./industry-docs";
import { timelineSec, workItem, worksSec } from "./industry-b-docs";
import { install, preview, sec } from "./rhythm-docs";

const SHOTS = process.env.INDUSTRY_FIX_SHOTS;
const shot = async (loc: Locator, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await loc.screenshot({ path: join(SHOTS, `${name}.png`) });
};
// 表示を書きかえる手当ては、画像を撮る実行(INDUSTRY_FIX_SHOTS)のときだけ働く。ふつうのテストは、書きかえない本物の表示を測る
/** 撮影のとき、動き・透明度を止める(FREEZE)。ふつうのテストでは何もしない */
const freeze = async (page: Page) => {
  if (SHOTS) await page.addStyleTag({ content: FREEZE });
};
/** 撮影のとき、固定のヘッダーが画像に写り込まないようにする(FREEZE が透明度を 1 にする見えないラジオは、透明に戻す)。ふつうのテストでは何もしない */
const unstick = async (page: Page) => {
  if (SHOTS) await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important} .lp-wf-in,.lp-wf-more-in{opacity:0 !important}" });
};

type Rgba = { r: number; g: number; b: number; a: number };
const lum = (c: Rgba) => {
  const f = (x: number) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
};
const ratio = (a: Rgba, b: Rgba) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** ブラウザの中で使う: 色の文字列 → 0〜1 の rgba・要素が接している地(祖先をたどって、最初の不透明な背景) */
const BROWSER_COLOR = `
  const parse = (c) => { const n = (c.match(/-?[\\d.]+(?:e-?\\d+)?/g) ?? []).map(Number); const k = c.startsWith("color(") ? 1 : 255; return { r: n[0] / k, g: n[1] / k, b: n[2] / k, a: n.length > 3 ? n[3] : 1 }; };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0.99) return c; } return { r: 1, g: 1, b: 1, a: 1 }; };
`;

/** お店の色: 白・黄・オレンジ・紺・そのスタイルの色(プリセット) */
const COLORS = [{ kind: "brand", hex: "#ffffff" }, { kind: "brand", hex: "#ffd400" }, { kind: "brand", hex: "#fb8c00" }, { kind: "brand", hex: "#1f3a68" }, { kind: "style" }] as const;

// ---- 1. スマホの札の行 ----

const tagName = (i: number, key: "A" | "B") => `${key === "A" ? "業種" : "種類"}${i + 1}の名前`;
const scenes = {
  // QA: 16 件・業種 8 種類・種類 8 種類
  "業種 8 + 種類 8(16 件)": () => Array.from({ length: 16 }, (_, i) => ({ ...workItem(i), tagA: tagName(i % 8, "A"), tagB: tagName(i % 8, "B") })),
  // Code reviewer: 9 件・業種 8 種類・種類は空
  "業種 8 のみ(9 件)": () => Array.from({ length: 9 }, (_, i) => ({ ...workItem(i), tagA: tagName(i % 8, "A"), tagB: "" })),
} as const;

/** 選ばれた札(= フォーカスのある札)が、行の箱の中に、輪郭(3px + 離れ 2px = 5px)ごと入っているか */
const chipFit = (page: Page) =>
  page.evaluate(() => {
    const l = document.querySelector<HTMLElement>(".lp-wf-in:checked + label");
    const box = l?.closest(".lp-wf-chips");
    if (!l || !box) return null;
    const a = l.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return { left: a.left - 5 - b.left, right: b.right - (a.right + 5), scrollable: box.scrollWidth > box.clientWidth + 1, focus: document.activeElement?.classList.contains("lp-wf-in") === true };
  });
const chipInside = (page: Page) => async () => {
  const m = await chipFit(page);
  return m ? Math.min(m.left, m.right) >= -0.5 && m.focus : false;
};

for (const width of [390, 320]) {
  for (const [name, make] of Object.entries(scenes)) {
    test(`1. 幅 ${width}・${name}: 矢印キーで札を移ると、札が行の箱の中に入る`, async ({ page }) => {
      await resetPage("styleAll");
      await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "focus", { items: make() })], THEME("natural"));
      await preview(page, "styleAll", width);
      await freeze(page);
      const radios = page.locator(".lp-wf-in");
      const total = await radios.count();
      expect(total).toBeGreaterThanOrEqual(9);
      await radios.first().focus();
      let scrolled = false;
      for (let step = 0; step < total - 1; step++) {
        await page.keyboard.press("ArrowRight");
        // 動かすスクリプトは無い。ブラウザが焦点の札まで行をスクロールした結果を、収まるまで読み直す
        await expect.poll(chipInside(page), { message: `${step + 1} 回めの矢印キー` }).toBe(true);
        scrolled ||= (await chipFit(page))?.scrollable ?? false;
      }
      expect(scrolled, "スマホでは札の行が横にスクロールする").toBe(true);
      // 最後の札まで来た。Shift+Tab で出て Tab で戻っても(選んだ札に入る)、箱の中
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect.poll(chipInside(page)).toBe(true);
      if (width === 390 && name.startsWith("業種 8 + 種類 8")) {
        await unstick(page);
        await shot(page.locator(".lp-works"), "a-phone-390-tabs-last");
      }
    });
  }
}

test("1. PC(幅 1100)は札が折り返す(横にスクロールしない)", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "focus", { items: scenes["業種 8 + 種類 8(16 件)"]() })], THEME("natural"));
  await preview(page, "styleAll", 1100);
  const rows = await page.locator(".lp-wf-chips").evaluateAll((els) => els.map((e) => ({ scroll: e.scrollWidth - e.clientWidth, wrap: getComputedStyle(e).flexWrap, overflow: getComputedStyle(e).overflowX })));
  expect(rows.length).toBe(2);
  for (const r of rows) {
    expect(r.scroll).toBeLessThanOrEqual(0);
    expect(r.wrap).toBe("wrap");
    expect(r.overflow).toBe("visible");
  }
});

// ---- 2. 年表(縦)の点 ----

for (const style of LP_STYLE_IDS) {
  test(`2. ${style}: 年表(縦)の点が、地(帯 a・b)と 3:1 以上・11px のまま`, async ({ page }) => {
    await resetPage("styleAll");
    let min = 99;
    for (const color of COLORS) {
      // 別の種類を挟むと、年表に帯 a・b の両方が付く(同じ種類が続くと同じ帯にまとまる)
      await install("styleAll", [sec("hero", "h", "center"), timelineSec("vertical", 3, "t1"), sec("concept", "c1", "center", { heading: "間", body: "文章です。" }), timelineSec("vertical", 3, "t2"), worksSec("grid", 3, "w3"), timelineSec("vertical", 3, "t3")], THEME(style, color));
      await preview(page, "styleAll", 1100);
      await freeze(page);
      const rows = (await page.evaluate(`(() => { ${BROWSER_COLOR}
        return [...document.querySelectorAll(".lp-ind-tdot")].map((el) => { const r = el.getBoundingClientRect(); return { fg: parse(getComputedStyle(el).backgroundColor), bg: bgOf(el.parentElement), w: r.width, h: r.height, band: el.closest("[data-lp-band]")?.getAttribute("data-lp-band") ?? "" }; });
      })()`)) as { fg: Rgba; bg: Rgba; w: number; h: number; band: string }[];
      if (SHOTS && (style === "pop" || style === "bold") && "hex" in color && color.hex !== "#1f3a68") {
        await unstick(page);
        await shot(page.locator("section.lp-ind-timeline").first(), `b-dots-${style}-${color.hex.slice(1)}`);
      }
      expect(rows).toHaveLength(9);
      expect(new Set(rows.map((r) => r.band)).size, "帯 a・b の両方").toBe(2);
      for (const r of rows) {
        const c = ratio(r.fg, r.bg);
        min = Math.min(min, c);
        expect(c, `${style} ${JSON.stringify(color)} 帯 ${r.band}: 点と地の差`).toBeGreaterThanOrEqual(3);
        expect(r.w).toBe(11);
        expect(r.h).toBe(11);
      }
    }
    test.info().annotations.push({ type: "最小の差", description: min.toFixed(2) });
  });
}

// ---- 3. 選んだ札の縁 ----

for (const style of LP_STYLE_IDS) {
  test(`3. ${style}: 選んだ札の縁が地と 3:1 以上(2px 以上)・✓と文字は 4.5 以上`, async ({ page }) => {
    await resetPage("styleAll");
    let min = 99;
    for (const color of COLORS) {
      await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "tab")], THEME(style, color));
      await preview(page, "styleAll", 1100);
      await freeze(page);
      await page.locator(".lp-wf label").getByText("店舗", { exact: true }).click();
      const m = (await page.evaluate(`(() => { ${BROWSER_COLOR}
        const l = document.querySelector(".lp-wf-in:checked + label"); const cs = getComputedStyle(l);
        const edge = ["Top", "Right", "Bottom", "Left"].map((s) => ({ w: parseFloat(cs["border" + s + "Width"]), c: parse(cs["border" + s + "Color"]) }));
        return { edge, bg: bgOf(l.parentElement), fill: parse(cs.backgroundColor), text: parse(cs.color), check: parse(getComputedStyle(l, "::before").color), h: l.getBoundingClientRect().height };
      })()`)) as { edge: { w: number; c: Rgba }[]; bg: Rgba; fill: Rgba; text: Rgba; check: Rgba; h: number };
      const tag = `${style} ${JSON.stringify(color)}`;
      if (SHOTS && (style === "pop" || style === "bold") && "hex" in color && color.hex !== "#1f3a68") {
        await unstick(page);
        await shot(page.locator(".lp-wf"), `c-tab-${style}-${color.hex.slice(1)}`);
      }
      for (const e of m.edge) {
        expect(e.w, `${tag}: 縁の太さ`).toBeGreaterThanOrEqual(2);
        const c = ratio(e.c, m.bg);
        min = Math.min(min, c);
        expect(c, `${tag}: 縁と地の差`).toBeGreaterThanOrEqual(3);
      }
      expect(ratio(m.text, m.fill), `${tag}: 文字と札の面`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(m.check, m.fill), `${tag}: ✓と札の面`).toBeGreaterThanOrEqual(4.5);
      expect(m.h, `${tag}: 触る場所は 44px 以上`).toBeGreaterThanOrEqual(44);
    }
    test.info().annotations.push({ type: "最小の差", description: min.toFixed(2) });
  });
}

// ---- 4・5. 年表(写真つき)の 1〜4 件・年表(文章)の 1 列 ----

test("4. 年表(写真つき)1〜4 件(幅 1100): 写真と文章が 50:50・写真は最大 400px・列の左端・4:3", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), ...[1, 2, 3, 4].map((n) => timelineSec("photo", n, `tp${n}`, { heading: `T-timeline-photo-${n}` }))], THEME("natural"));
  await preview(page, "styleAll", 1100);
  await freeze(page);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".lp-ind-tz")].map((row) => {
      const [face, text] = [...row.children].map((c) => c.getBoundingClientRect());
      const a = row.getBoundingClientRect();
      return { hasImg: row.querySelector(".lp-ind-face img") !== null, row: a.left, face: face.width, faceH: face.height, faceLeft: face.left, textLeft: text.left, col: getComputedStyle(row).gridTemplateColumns };
    }),
  );
  expect(rows).toHaveLength(10);
  expect(rows.some((r) => r.hasImg)).toBe(true);
  expect(rows.some((r) => !r.hasImg), "写真の無い年の面も").toBe(true);
  for (const r of rows) {
    const [c1, c2] = r.col.split(" ").map(parseFloat);
    expect(Math.abs(c1 - c2), `列が 50:50(${r.col})`).toBeLessThanOrEqual(0.5);
    expect(r.face, "写真の幅は 400px まで").toBeLessThanOrEqual(400.5);
    expect(r.face, "列が広いので、400px まで広がる").toBeGreaterThanOrEqual(399);
    expect(Math.abs(r.faceLeft - r.row), "列の左端").toBeLessThanOrEqual(0.5);
    expect(Math.abs(r.face / r.faceH - 4 / 3), "4:3").toBeLessThanOrEqual(0.01);
    expect(Math.abs(r.textLeft - (r.row + c1 + 32)), "文章の列の左端(列の間 32px)").toBeLessThanOrEqual(0.5);
  }
  await unstick(page);
  for (const n of [1, 2, 3, 4]) await shot(page.locator("section.lp-ind-timeline").filter({ hasText: `T-timeline-photo-${n}` }), `d-photo-${n}`);
});

test("4. 年表(写真つき): スマホは写真が上・文章が下の 1 列のまま。5 件以上は 3 列のカードのまま", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), timelineSec("photo", 2, "tp2"), timelineSec("photo", 5, "tp5", { heading: "T-timeline-photo-five" })], THEME("natural"));
  await preview(page, "styleAll", 390);
  await freeze(page);
  const phone = await page.evaluate(() => {
    const row = document.querySelector<HTMLElement>(".lp-ind-tz")!;
    const [f, t] = [...row.children].map((c) => c.getBoundingClientRect());
    return { cols: getComputedStyle(row).gridTemplateColumns.split(" ").length, faceW: f.width, rowW: row.getBoundingClientRect().width, stacked: t.top >= f.bottom - 0.5 };
  });
  expect(phone.cols).toBe(1);
  expect(phone.stacked).toBe(true);
  expect(Math.abs(phone.faceW - phone.rowW)).toBeLessThanOrEqual(0.5);
  await preview(page, "styleAll", 1100);
  await freeze(page);
  const five = await page.evaluate(() => {
    const ol = document.querySelector<HTMLElement>(".lp-ind-flex[data-lp-cols]")!;
    const rects = [...ol.children].map((c) => c.getBoundingClientRect());
    return { cols: rects.filter((r) => Math.round(r.top) === Math.round(rects[0].top)).length, attr: ol.getAttribute("data-lp-cols") };
  });
  expect(five).toEqual({ cols: 3, attr: "3" });
});

test("5. 年表(文章)の 1 列は最大 720px・2 段組は 1080px までのまま(幅 1100)", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), timelineSec("story", 3, "ts3", { heading: "T-timeline-story-3" }), timelineSec("story", 6, "ts6", { heading: "T-timeline-story-6" })], THEME("natural"));
  await preview(page, "styleAll", 1100);
  await freeze(page);
  const w = await page.locator(".lp-ind-story").evaluateAll((els) => els.map((e) => ({ cols: e.getAttribute("data-lp-cols"), w: e.getBoundingClientRect().width, max: getComputedStyle(e).maxWidth })));
  expect(w[0]).toMatchObject({ cols: "1", max: "720px" });
  expect(w[0].w).toBeLessThanOrEqual(720);
  expect(w[0].w).toBeGreaterThanOrEqual(719);
  expect(w[1].cols).toBe("2");
  expect(w[1].max).toBe("1080px");
  expect(w[1].w).toBeGreaterThan(720);
  await unstick(page);
  await shot(page.locator("section.lp-ind-timeline").filter({ hasText: "T-timeline-story-3" }), "e-story-3");
});

// ---- 6. 絞り込み中の左詰め ----

const taggedItems = (n: number, odd: number) => Array.from({ length: n }, (_, i) => ({ ...workItem(i, { photo: true, before: true }), tagA: i >= n - odd ? "単独" : "その他", tagB: "" }));
const geometry = (loc: Locator) =>
  loc.locator(".lp-ind-wlist").evaluate((ul) => {
    const a = ul.getBoundingClientRect();
    const vis = [...ul.children].filter((c) => c.getClientRects().length > 0).map((c) => c.getBoundingClientRect());
    const tops = [...new Set(vis.map((r) => Math.round(r.top)))];
    const last = vis.filter((r) => Math.round(r.top) === tops[tops.length - 1]);
    return { left: a.left, centerX: a.left + a.width / 2, itemW: vis[0].width, firstLeft: vis[0].left, lastRowLeft: Math.min(...last.map((r) => r.left)), lastRowRight: Math.max(...last.map((r) => r.right)), lastRowN: last.length, perRow: vis.filter((r) => Math.round(r.top) === tops[0]).length };
  });

/**
 * 出てくる動き(lpm-item・lpm-rise など。拡大・透明度)が終わるまで待つ。測る前に、表示を書きかえず(FREEZE を使わず)に落ち着かせる。
 * 動きの最中は、要素の大きさ(getBoundingClientRect)が拡大の途中の値になる(新しく見えた事例は scale 0.98 から始まる)。
 * 待つのは「動きが全部終わる」(Animation.finished)で、決まった時間ではない
 */
const settled = (loc: Locator) => loc.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => undefined));
/** セクションを画面に入れて(出てくる動きの印が付くのを待って)、動きが終わるまで待つ */
const revealed = async (loc: Locator) => {
  await loc.scrollIntoViewIfNeeded();
  await expect(loc.and(loc.page().locator("[data-lp-in],[data-lp-static]"))).toHaveCount(1);
  await settled(loc);
};

for (const variant of ["grid", "compare"] as const) {
  test(`6. ${variant}: 絞り込み中の 1・2 件は元の列の幅のまま左から`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec(variant, 9, "f1", { heading: "T-works-f1", items: taggedItems(9, 1) }), worksSec(variant, 9, "f2", { heading: "T-works-f2", items: taggedItems(9, 2) })], THEME("natural"));
    await preview(page, "styleAll", 1100);
    await freeze(page);
    await unstick(page);
    for (const [id, want] of [["f1", 1], ["f2", 2]] as const) {
      const w = page.locator("section.lp-ind-works").filter({ hasText: `T-works-${id}` });
      await revealed(w);
      const before = await geometry(w);
      await w.locator(".lp-wf label").getByText("単独", { exact: true }).click();
      await expect(w.locator(".lp-ind-work:visible")).toHaveCount(want);
      await settled(w);
      const after = await geometry(w);
      expect(after.itemW, `${id}: 列の幅は絞り込み前と同じ`).toBeCloseTo(before.itemW, 0);
      expect(Math.abs(after.firstLeft - after.left), `${id}: 左端から`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(after.lastRowLeft - after.left)).toBeLessThanOrEqual(0.5);
      await shot(w, `f-filtered-${variant}-${want}`);
      // 「すべて」に戻すと、最初の件数に戻る
      await w.locator(".lp-wf label").getByText("すべて", { exact: true }).click();
      await expect(w.locator(".lp-ind-work:visible")).toHaveCount(variant === "grid" ? 6 : 4);
    }
  });

  test(`6. ${variant}: 絞り込み前(「すべて」・「ほかの事例」を開いたあと)の余った最後の段は中央のまま`, async ({ page }) => {
    await resetPage("styleAll");
    // グリッド 7 件(3 列で 3・3・1)・ビフォーアフター 5 件(2 列で 2・2・1)
    const n = variant === "grid" ? 7 : 5;
    await install("styleAll", [sec("hero", "h", "center"), worksSec(variant, n, "c", { heading: "T-works-c", items: taggedItems(n, 1) })], THEME("natural"));
    await preview(page, "styleAll", 1100);
    await freeze(page);
    await unstick(page);
    const w = page.locator("section.lp-ind-works");
    await revealed(w);
    await w.locator("label.lp-wf-more").click();
    await expect(w.locator(".lp-ind-work:visible")).toHaveCount(n);
    await settled(w);
    const g = await geometry(w);
    expect(g.lastRowN, "余った最後の段").toBeLessThan(g.perRow);
    expect(Math.abs((g.lastRowLeft + g.lastRowRight) / 2 - g.centerX), "最後の段は中央").toBeLessThanOrEqual(1);
    await shot(w, `f-before-filter-last-row-${variant}`);
  });
}

// ---- 7. 分類が無いとき ----

const noTags = (n: number, photo: boolean) => Array.from({ length: n }, (_, i) => workItem(i, { photo, before: true, tags: false }));
const oneTag = (n: number) => Array.from({ length: n }, (_, i) => ({ ...workItem(i, { photo: true }), tagA: "住宅", tagB: "" }));

test("7. 分類が空(グリッド 9・表 9・ビフォーアフター 5): 最初の 6・8・4 件とボタン。開く・もどす", async ({ page }) => {
  await resetPage("styleAll");
  await install(
    "styleAll",
    [sec("hero", "h", "center"), worksSec("grid", 9, "n-grid", { items: noTags(9, true) }), worksSec("table", 9, "n-table", { items: noTags(9, false) }), worksSec("compare", 5, "n-compare", { items: noTags(5, true) })],
    THEME("natural"),
  );
  await preview(page, "styleAll", 1100);
  await freeze(page);
  await unstick(page);
  for (const [v, init, total] of [["grid", 6, 9], ["table", 8, 9], ["compare", 4, 5]] as const) {
    const w = page.locator("section.lp-ind-works").filter({ hasText: `T-works-${v}` });
    await expect(w.locator(".lp-wf"), `${v}: 分類が無いので札は出ない`).toHaveCount(0);
    await expect(w.locator(".lp-ind-work:visible"), `${v}: 最初の件数`).toHaveCount(init);
    await expect(w.locator("label.lp-wf-more")).toHaveCount(1);
    await expect(w.locator(".lp-wf-more-on")).toHaveText(`ほかの事例も見る（${total - init} 件）`);
    await shot(w, `g-no-class-${v}-before`);
    await w.locator("label.lp-wf-more").click();
    await expect(w.locator(".lp-ind-work:visible"), `${v}: 開くと全件`).toHaveCount(total);
    await expect(w.locator(".lp-wf-more-off")).toBeVisible();
    await shot(w, `g-no-class-${v}-after`);
    await w.locator("label.lp-wf-more").click();
    await expect(w.locator(".lp-ind-work:visible"), `${v}: もどす`).toHaveCount(init);
  }
});

test("7. 分類が 1 種類だけ(札は出ない): 最初の件数とボタンが動く。ちょうど初期件数ならボタンは出ない", async ({ page }) => {
  await resetPage("styleAll");
  await install(
    "styleAll",
    [sec("hero", "h", "center"), worksSec("grid", 9, "one-tag", { items: oneTag(9) }), worksSec("grid", 6, "six", { items: noTags(6, true) }), worksSec("compare", 4, "four", { items: noTags(4, true) })],
    THEME("natural"),
  );
  await preview(page, "styleAll", 1100);
  await freeze(page);
  const all = page.locator("section.lp-ind-works");
  await expect(all.nth(0).locator(".lp-wf")).toHaveCount(0);
  await expect(all.nth(0).locator(".lp-ind-work:visible")).toHaveCount(6);
  await all.nth(0).locator("label.lp-wf-more").click();
  await expect(all.nth(0).locator(".lp-ind-work:visible")).toHaveCount(9);
  await expect(all.nth(1).locator(".lp-ind-work:visible")).toHaveCount(6);
  await expect(all.nth(1).locator("label.lp-wf-more")).toHaveCount(0);
  await expect(all.nth(2).locator(".lp-ind-work:visible")).toHaveCount(4);
  await expect(all.nth(2).locator("label.lp-wf-more")).toHaveCount(0);
});

test("7. 分類が無くて :has() が使えないブラウザ(再現): 全部の事例を見せ、ボタンは出さない", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "u-grid", { items: noTags(9, true) })], THEME("natural"));
  await preview(page, "styleAll", 1100);
  await freeze(page);
  // :has() が使えないブラウザは、:has() を含む規則を読み捨てる。それと同じ状態にする(規則を消して、@supports not の中身を、いつも効かせる)
  await page.evaluate(() => {
    const unwrap: string[] = [];
    const clean = (list: CSSRuleList, parent: CSSStyleSheet | CSSGroupingRule) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i];
        if (r instanceof CSSSupportsRule && /not\s*selector\(:has\(\*\)\)/.test(r.conditionText)) {
          unwrap.push([...r.cssRules].map((x) => x.cssText).join(" "));
          continue;
        }
        if (r instanceof CSSStyleRule && r.selectorText.includes(":has(")) parent.deleteRule(i);
        else if ("cssRules" in r) clean((r as CSSGroupingRule).cssRules, r as CSSGroupingRule);
      }
    };
    for (const sh of document.styleSheets) clean(sh.cssRules, sh);
    const st = document.createElement("style");
    st.textContent = unwrap.join("\n");
    document.head.append(st);
  });
  const w = page.locator("section.lp-ind-works");
  await expect(w.locator(".lp-ind-work:visible")).toHaveCount(9);
  await expect(w.locator(".lp-wf-more:visible")).toHaveCount(0);
});

// ---- 確認用の画像: マージ後の P7a の 4 種類(サービス・注意事項・エリア・取引先)。INDUSTRY_FIX_SHOTS があるときだけ ----

test("h. P7a の 4 種類の画像(マージ後)", async ({ page }) => {
  test.skip(!SHOTS, "確認用の画像は INDUSTRY_FIX_SHOTS があるときだけ");
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), ...matrix()], THEME("natural"));
  await preview(page, "styleAll", 1100);
  await freeze(page);
  await unstick(page);
  for (const type of TYPES) await shot(page.locator("section").filter({ hasText: `T-${type}-${VARIANTS[type][0]}` }).first(), `h-p7a-${type}`);
});

// ---- 8. 札に ✓ が付いても、札の幅が変わらない(列の端の札が、✓ のぶん広がって欠けない) ----
// QA の再現: A(キー)= 札 16 個のページで、「すべて」から → を 9 回で「種類1」、← を 1 回で「業種8」。B(クリック)= 「種類1」を選ぶ → 業種の列を右端まで送る → 「業種8」をクリック。
// 撮影用の手当て(FREEZE。透明度を変える)は入れずに測る。

const QA16 = scenes["業種 8 + 種類 8(16 件)"];
const chipLabel = (page: Page, text: string) => page.locator(".lp-wf-c label", { hasText: text });
/** 撮影のときだけ、固定のヘッダーが写り込まないようにする(透明度は変えない) */
const unstickHeader = async (page: Page) => {
  if (SHOTS) await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important}" });
};

for (const width of [390, 320]) {
  test(`8. 再現 A(幅 ${width}): すべて → 種類1(→ 9 回)→ 業種8(← 1 回)で、選んだ札が輪ごと行の箱の中`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "focus", { items: QA16() })], THEME("natural"));
    await preview(page, "styleAll", width);
    await page.locator(".lp-wf-in").first().focus();
    for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
    await expect(page.locator(".lp-wf-in:checked + label")).toContainText("種類1の名前");
    await expect.poll(chipInside(page), { message: "種類1" }).toBe(true);
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".lp-wf-in:checked + label")).toContainText("業種8の名前");
    await expect.poll(chipInside(page), { message: "業種8(✓ が付いたあと)" }).toBe(true);
    const m = await chipFit(page);
    test.info().annotations.push({ type: "輪の余白(左・右)", description: `${m?.left.toFixed(1)} / ${m?.right.toFixed(1)}` });
    if (SHOTS) {
      await unstickHeader(page);
      await shot(page.locator(".lp-wf"), `a-key-${width}`);
    }
  });

  test(`8. 再現 B(幅 ${width}): 種類1 を選ぶ → 業種の列を右端まで送る → 業種8 をクリックで、選んだ札が輪ごと行の箱の中`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "focus", { items: QA16() })], THEME("natural"));
    await preview(page, "styleAll", width);
    await chipLabel(page, "種類1の名前").click();
    await expect(page.locator(".lp-wf-in:checked + label")).toContainText("種類1の名前");
    const chips = page.locator(".lp-wf-chips").first();
    await chips.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await chipLabel(page, "業種8の名前").click();
    await expect(page.locator(".lp-wf-in:checked + label")).toContainText("業種8の名前");
    await expect.poll(chipInside(page), { message: "業種8(クリックのあと)" }).toBe(true);
    const m = await chipFit(page);
    test.info().annotations.push({ type: "輪の余白(左・右)", description: `${m?.left.toFixed(1)} / ${m?.right.toFixed(1)}` });
    if (SHOTS) {
      await unstickHeader(page);
      await shot(page.locator(".lp-wf"), `b-click-${width}`);
    }
  });
}

for (const width of [390, 1100]) {
  test(`8. 幅 ${width}: どの札を選んでも、17 個の札の幅が変わらない`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "focus", { items: QA16() })], THEME("natural"));
    await preview(page, "styleAll", width);
    const labels = page.locator(".lp-wf-c label");
    const count = await labels.count();
    expect(count).toBe(17);
    const widths = async () => labels.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    const rows: number[][] = [];
    for (let i = 0; i < count; i++) {
      await labels.nth(i).click();
      await expect(page.locator(".lp-wf-in:checked + label")).toHaveCount(1);
      rows.push(await widths());
    }
    let worst = 0;
    for (let j = 0; j < count; j++) {
      const col = rows.map((r) => r[j]);
      worst = Math.max(worst, Math.max(...col) - Math.min(...col));
    }
    test.info().annotations.push({ type: "幅の最大のずれ(px)", description: worst.toFixed(3) });
    expect(worst, "選ぶ札が変わっても、どの札の幅も変わらない").toBeLessThan(0.01);
  });
}

for (const style of LP_STYLE_IDS) {
  test(`8. ${style}: ✓ は選んだ札にだけ付き、札の中・文字の左に収まる(札の高さ 44px 以上)`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "tab")], THEME(style));
    await preview(page, "styleAll", 1100);
    for (const text of ["住宅", "公共", "内装", "すべて"]) {
      await page.locator(".lp-wf label").getByText(text, { exact: true }).first().click();
      const r = await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>(".lp-wf-c > label")];
        const checks = all.filter((l) => getComputedStyle(l, "::before").content.includes("✓"));
        const sel = document.querySelector<HTMLElement>(".lp-wf-in:checked + label");
        if (!sel) return null;
        const cs = getComputedStyle(sel);
        const b = getComputedStyle(sel, "::before");
        const range = document.createRange();
        const textNode = [...sel.childNodes].find((n) => n.nodeType === 3);
        if (textNode) range.selectNodeContents(textNode);
        const box = sel.getBoundingClientRect();
        const t = range.getBoundingClientRect();
        return {
          marked: checks.length,
          markedIsSelected: checks[0] === sel,
          pos: b.position,
          left: parseFloat(b.left),
          width: parseFloat(b.width),
          border: parseFloat(cs.borderLeftWidth),
          textLeft: t.left - box.left,
          h: box.height,
        };
      });
      expect(r, text).not.toBeNull();
      expect(r!.marked, `${text}: ✓ は 1 つだけ`).toBe(1);
      expect(r!.markedIsSelected).toBe(true);
      expect(r!.pos, "✓ は札の幅を変えない(重ねて置く)").toBe("absolute");
      expect(r!.border + r!.left, "✓ は札の中").toBeGreaterThanOrEqual(0);
      expect(r!.border + r!.left + r!.width, `${text}: ✓ の右端が文字の左端より左`).toBeLessThanOrEqual(r!.textLeft - 2);
      expect(r!.h).toBeGreaterThanOrEqual(44);
    }
  });
}

// 確認用の画像: 札の行の「すべて」(何も選んでいない)と「1 つ選んだ」状態。5 スタイル × 幅 390・1100(INDUSTRY_FIX_SHOTS があるときだけ)
for (const width of [390, 1100]) {
  test(`c. 幅 ${width}: 札の行の画像(すべて・1 つ選んだ。5 スタイル)`, async ({ page }) => {
    test.skip(!SHOTS, "確認用の画像は INDUSTRY_FIX_SHOTS があるときだけ");
    await resetPage("styleAll");
    for (const style of LP_STYLE_IDS) {
      await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "tab")], THEME(style));
      await preview(page, "styleAll", width);
      await unstickHeader(page);
      await shot(page.locator(".lp-wf"), `c-tabs-${style}-${width}-all`);
      await page.locator(".lp-wf label").getByText("店舗", { exact: true }).click();
      await shot(page.locator(".lp-wf"), `c-tabs-${style}-${width}-one`);
    }
  });
}

// 確認用の画像: 白・黄・オレンジのお店で選んだ札(ポップ・力強い)
test("d. 白・黄・オレンジのお店の、選んだ札の画像(ポップ・力強い)", async ({ page }) => {
  test.skip(!SHOTS, "確認用の画像は INDUSTRY_FIX_SHOTS があるときだけ");
  await resetPage("styleAll");
  for (const style of ["pop", "bold"]) {
    for (const hex of ["#ffffff", "#ffd400", "#fb8c00"]) {
      await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "tab")], THEME(style, { kind: "brand", hex }));
      await preview(page, "styleAll", 1100);
      await unstickHeader(page);
      await page.locator(".lp-wf label").getByText("店舗", { exact: true }).click();
      await shot(page.locator(".lp-wf"), `d-tab-${style}-${hex.slice(1)}`);
    }
  }
});
