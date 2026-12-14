// まとめの直し D その 3 の A(管理画面・編集画面の色と形。spec/t6c-polish-d3.md の決め 1・2・4・5・10〜14・16)を、本物の Chromium で測る。公開ページは変えない。外(AI・SNS・Google)へは通信しない。
//  ・D1  未入力の欄の破線(決め 1): 7 つの見た目 × 見出しの 4 つの形で、濃い黄土色・2px・破線・白い 5px の縁
//  ・D2  管理画面の枠(決め 2): 強調色・2px・離れ 2px。LP の中([data-lp-root])は今までと同じ。自分の枠を持つ部品は、そのまま。枠が切れない
//  ・D4  削除に失敗した知らせの上の余白(決め 4)  ・D5 「見本の文」の札(決め 5)  ・D10 「もう一度保存」の高さ(決め 10)
//  ・D11 一覧の説明(決め 11)  ・D12 公開の前の確認の行(決め 12)  ・D13 「詳しく見る」「札の見かた」の下線(決め 13)
//  ・D14 設定の幅 320(決め 14・16a)  ・D16b 見出しの帯(決め 16b)
// 「今と同じ」は、main(2b61aaa)で測った値を書いてある。作るページは、この spec が作った id だけを消す。共有の「style」ページを入れ替えたら、終わりに初期へ戻す。
// 失敗は、通信の道(route)を付けたままにして、旗で切り替える(途中で unroute しない)。待ちは、画面の状態を待つ(固定の待ち・やり直し・skip は使わない)。
import type { Locator, Page, Route } from "@playwright/test";
import type { LpDoc } from "@/lp/core/doc";
import { withSetupMarker } from "@/lp/core/setup";
import { buildTemplateDoc, getTemplate } from "@/lp/templates";
import { type PageKind, PAGE_ID, PAGE_SLUG, pageDoc } from "./docs";
import { expect, field, openDb, publishDirect, resetPage, test } from "./fixtures";
import { type Rgba, ratio } from "./polish-util";
import { install, sec } from "./rhythm-docs";
import { runAll } from "./teardown";

const STYLE_ID = PAGE_ID.style;
const created: number[] = [];

test.afterAll(async () => {
  await runAll([
    [
      "作ったページの削除(作ったときの id だけ)",
      async () => {
        const c = await openDb();
        try {
          for (const id of created) {
            await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [id] });
            await c.execute({ sql: "delete from lp_pages where id = ?", args: [id] });
          }
        } finally {
          c.close();
        }
      },
    ],
    ["共有の style ページを初期へ", async () => resetPage("style")],
  ]);
});

let seq = 0;
/** 使い捨てのページを DB に直接入れる(画面を通さない)。published = 公開中の形。setup = かんたん開設の目印を付ける */
async function makePage(title: string, opts: { published?: boolean; kind?: PageKind; publishedKind?: PageKind; setup?: boolean } = {}): Promise<number> {
  const base = opts.setup ? withSetupMarker(sampleDoc()) : pageDoc(opts.kind ?? "input");
  const doc = JSON.stringify(base);
  const pub = opts.publishedKind ? JSON.stringify(pageDoc(opts.publishedKind)) : doc;
  const now = new Date().toISOString();
  const c = await openDb();
  try {
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, `d3-${process.pid}-${++seq}`, doc, opts.published ? pub : null, opts.published ? new Date().toISOString() : null, now],
    });
    const id = Number(r.lastInsertRowid);
    created.push(id);
    return id;
  } finally {
    c.close();
  }
}
async function installDoc(doc: LpDoc) {
  const c = await openDb();
  try {
    await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify(doc), STYLE_ID] });
  } finally {
    c.close();
  }
}
function sampleDoc(extra: ReturnType<typeof sec>[] = []): LpDoc {
  const d = buildTemplateDoc(getTemplate("salon-luxe")!);
  return { ...d, sections: [...d.sections, ...extra] };
}
const faqEmpty = (id: string, n: number) => sec("faq", id, null, { items: Array.from({ length: n }, (_, i) => ({ q: "", a: `答え ${i + 1}` })) });
const size = (page: Page, w: number, h = 900) => page.setViewportSize({ width: w, height: h });
const openEd = async (page: Page, w: number, id = STYLE_ID, h = 900) => {
  await size(page, w, h);
  await page.goto(`/admin/lp-editor/${id}`);
  await expect(page.locator("[data-lp-canvas]")).toBeVisible();
  await expect(page.locator('[contenteditable="plaintext-only"]').first()).toBeVisible();
};
const rect = (loc: Locator) =>
  loc.evaluate((el) => {
    const q = el.getBoundingClientRect();
    return { x: q.x, y: q.y + scrollY, w: q.width, h: q.height, r: q.right, b: q.bottom + scrollY };
  });
const rgb = (s: string): Rgba => {
  const m = /rgba?\(([^)]+)\)/.exec(s);
  if (!m) throw new Error(`色を読めません: ${s}`);
  const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return { r: r / 255, g: g / 255, b: b / 255, a };
};
const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 };
const noOverflow = async (page: Page, label: string) => {
  const d = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(d.sw, `${label}: 横にはみ出す`).toBeLessThanOrEqual(d.cw);
};

// ───────────────────────── D1(決め 1)─────────────────────────
test.describe("D1: 未入力の欄の破線は、どの見た目・どの形でも、濃い黄土色の 2px 破線 + 白い 5px の縁", () => {
  const THEMES: { name: string; theme: Record<string, unknown> }[] = [
    ...(["minimal", "natural", "pop", "classic", "bold"] as const).map((style) => ({ name: style, theme: { style, color: { kind: "style" }, density: "normal", font: "sans" } })),
    { name: "natural + sage", theme: { style: "natural", color: { kind: "preset", id: "sage" }, density: "normal", font: "sans" } },
    { name: "natural + rose", theme: { style: "natural", color: { kind: "preset", id: "rose" }, density: "normal", font: "sans" } },
  ];
  const read = (m: Locator) =>
    m.evaluate((el) => {
      const c = getComputedStyle(el);
      return { accent: !!el.closest('[class~="bg-(--lp-accent)"]'), color: c.outlineColor, w: c.outlineWidth, st: c.outlineStyle, shadow: c.boxShadow, hover: el.matches(":hover") };
    });

  for (const t of THEMES) {
    test(`${t.name}: 見出し 4 つの形(中央・左右・写真・小さい)と質問・行動の欄で、同じ破線と縁(ふだん・マウスが乗ったとき)`, async ({ page }) => {
      await install(
        "style",
        [sec("hero", "hc", "center", { title: "" }), sec("hero", "hs", "split", { title: "" }), sec("hero", "hp", "photo", { title: "" }), sec("hero", "hk", "compact", { title: "" }), faqEmpty("fx", 2), sec("cta", "ct", null, { title: "" })],
        t.theme as never,
      );
      await openEd(page, 1100);
      const marks = page.locator("[data-lp-canvas] .lp-need-mark");
      const n = await marks.count();
      expect(n, "未入力の欄").toBeGreaterThan(5);
      let accent = 0;
      for (let i = 0; i < n; i++) {
        const m = marks.nth(i);
        await m.scrollIntoViewIfNeeded();
        for (const label of ["ふだん", "マウスが乗ったとき"]) {
          if (label !== "ふだん") {
            await m.hover();
          }
          const o = await read(m);
          if (label !== "ふだん") expect(o.hover, `${i}: マウスが乗っていない`).toBe(true);
          expect(o.color, `${t.name} ${i} ${label}`).toBe("rgb(133, 86, 0)");
          expect(o.w, `${t.name} ${i} ${label}`).toBe("2px");
          expect(o.st, `${t.name} ${i} ${label}`).toBe("dashed");
          expect(o.shadow, `${t.name} ${i} ${label}: 白い 5px の縁`).toBe("rgb(255, 255, 255) 0px 0px 0px 5px");
          expect(ratio(rgb(o.color), WHITE), `${t.name} ${i} ${label}: 破線と縁の白との差`).toBeGreaterThanOrEqual(3);
          if (label === "ふだん" && o.accent) accent++;
        }
      }
      if (t.name === "natural") expect(accent, "強調色の帯の上の欄(写真を大きくする形の見出し)").toBeGreaterThan(0);
    });
  }

  test("書いている最中(フォーカス): 縁は付かず、いつもの枠(rgb(65, 36, 251))になる。縁の白が、書いている欄に重ならない", async ({ page }) => {
    await install("style", [faqEmpty("fx", 1)], { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    await openEd(page, 1100);
    const m = page.locator("[data-lp-canvas] .lp-need-mark").first();
    await m.click();
    const o = await m.evaluate((el) => {
      const c = getComputedStyle(el);
      return { focused: el === document.activeElement, shadow: c.boxShadow, color: c.outlineColor, offset: c.outlineOffset, w: c.outlineWidth };
    });
    expect(o.focused).toBe(true);
    expect(o.shadow, "書いている最中は縁なし").toBe("none");
    expect(o.color).toBe("rgb(65, 36, 251)");
    expect(o.w).toBe("2px");
  });
});

// ───────────────────────── D2(決め 2)─────────────────────────
test.describe("D2: 管理画面の枠は、強調色・2px・離れ 2px。LP の中は今までと同じ", () => {
  /** いま Tab で止まっている要素の枠 */
  const ringOf = (page: Page) =>
    page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      const c = getComputedStyle(e);
      return { tag: e.tagName, text: (e.textContent ?? "").trim().slice(0, 12), fv: e.matches(":focus-visible"), inRoot: !!e.closest("[data-lp-root]"), w: c.outlineWidth, st: c.outlineStyle, color: c.outlineColor, offset: c.outlineOffset, bg: getComputedStyle(document.body).backgroundColor };
    });

  test("明るい管理画面: 最初に止まるリンクの枠が rgb(65, 36, 251)・2px・実線・離れ 2px(白との差 3:1 以上)", async ({ page }) => {
    await size(page, 1100);
    await page.goto("/admin/lp");
    await page.keyboard.press("Tab");
    const r = await ringOf(page);
    expect(r.fv).toBe(true);
    expect([r.w, r.st, r.color, r.offset]).toEqual(["2px", "solid", "rgb(65, 36, 251)", "2px"]);
    expect(ratio(rgb(r.color), rgb(r.bg))).toBeGreaterThanOrEqual(3);
  });

  test("暗い管理画面: 枠が rgb(165, 150, 255)・2px・離れ 2px(地との差 3:1 以上)", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await size(page, 1100);
    await page.goto("/admin/lp");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.keyboard.press("Tab");
    const r = await ringOf(page);
    expect(r.fv).toBe(true);
    expect([r.w, r.st, r.color, r.offset]).toEqual(["2px", "solid", "rgb(165, 150, 255)", "2px"]);
    expect(ratio(rgb(r.color), rgb(r.bg))).toBeGreaterThanOrEqual(3);
  });

  /** LP の中に、リンクを 1 つ足して、キーボードで止める(Tab を 1 回押したあとの focus()) */
  const probeInRoot = async (page: Page, rootSel: string) => {
    await page.keyboard.press("Tab");
    return page.evaluate((sel) => {
      const root = document.querySelector(sel)!;
      const a = document.createElement("a");
      a.href = "#d3-probe";
      a.textContent = "d3 probe";
      root.appendChild(a);
      // 「今までの式」を、同じ [data-lp-root] の中で計算した色(参照)
      const ref = document.createElement("i");
      ref.style.color = "color-mix(in srgb, var(--ring) 60%, transparent)";
      root.appendChild(ref);
      a.focus();
      const c = getComputedStyle(a);
      const out = { fv: a.matches(":focus-visible"), w: c.outlineWidth, st: c.outlineStyle, color: c.outlineColor, offset: c.outlineOffset, refColor: getComputedStyle(ref).color };
      a.remove();
      ref.remove();
      return out;
    }, rootSel);
  };

  test("編集画面の LP の中([data-lp-root]): 今までと同じ(半透明の灰色・2px・実線・離れ 1px)", async ({ page }) => {
    await install("style", [faqEmpty("fx", 1)], { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    await openEd(page, 1100);
    const r = await probeInRoot(page, "[data-lp-canvas] [data-lp-root]");
    expect(r.fv).toBe(true);
    // main で測った値(--ring は #a3a6ab の 60%)
    expect([r.w, r.st, r.color, r.offset]).toEqual(["2px", "solid", "color(srgb 0.639216 0.65098 0.670588 / 0.6)", "1px"]);
    expect(r.color).toBe(r.refColor);
  });

  test("公開ページの LP の中([data-lp-root]): 今までと同じ(公開ページの枠は変えない)", async ({ page }) => {
    await publishDirect("style");
    await size(page, 1100);
    await page.goto(`/${PAGE_SLUG.style}`);
    await expect(page.locator("[data-lp-root]").first()).toBeVisible();
    const r = await probeInRoot(page, "[data-lp-root]");
    expect(r.fv).toBe(true);
    expect([r.w, r.st, r.color, r.offset]).toEqual(["2px", "solid", "color(srgb 0.639216 0.65098 0.670588 / 0.6)", "1px"]);
    expect(r.color).toBe(r.refColor);
  });

  test("自分の枠を持つ部品は、そのまま: スタイル選びのボタンは 2px・離れ 1px・自分の色 rgb(22, 24, 29)(main と同じ)。影の枠(FOCUS_RING)の部品は outline なし(管理画面の枠が重ならない)", async ({ page }) => {
    await install("style", [faqEmpty("fx", 1)], { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    await openEd(page, 1100);
    await page.keyboard.press("Tab");
    const opt = page.locator('[data-color-kind="brand"]');
    await opt.focus();
    const b = await opt.evaluate((el) => {
      const c = getComputedStyle(el);
      return { fv: el.matches(":focus-visible"), w: c.outlineWidth, st: c.outlineStyle, offset: c.outlineOffset, color: c.outlineColor };
    });
    expect(b.fv).toBe(true);
    expect([b.w, b.st, b.offset, b.color]).toEqual(["2px", "solid", "1px", "rgb(22, 24, 29)"]);
    // 影の枠: 公開の前の確認の「先に直す」ボタン
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    const fix = dlg.getByRole("button", { name: "先に直す(一覧へ)" });
    await page.keyboard.press("Tab"); // キーボードで操作した状態にしてから、止める
    await fix.focus();
    const s = await fix.evaluate((el) => {
      const c = getComputedStyle(el);
      return { fv: el.matches(":focus-visible"), st: c.outlineStyle };
    });
    expect(s.fv).toBe(true);
    expect(s.st).toBe("none");
  });

  test("枠が、main より親の overflow で切れない: 一覧・設定・ページの設定・編集画面の上の帯で、Tab で止まる所すべて", async ({ page }) => {
    const id = await makePage("D3 枠", { published: true });
    await install("style", [faqEmpty("fx", 1)], { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    const clipped: string[] = [];
    for (const [url, w] of [["/admin/lp", 1100], ["/admin/lp", 390], ["/admin/settings", 1100], ["/admin/settings", 390], [`/admin/lp/${id}`, 1100], ["/admin/lp-editor/" + STYLE_ID, 1100]] as const) {
      await size(page, w);
      await page.goto(url);
      await expect(page.locator("body")).toBeVisible();
      await page.keyboard.press("Tab");
      for (let i = 0; i < 40; i++) {
        const r = await page.evaluate(() => {
          const e = document.activeElement as HTMLElement | null;
          if (!e || e === document.body || e.closest("[data-lp-root]")) return null;
          const cs = getComputedStyle(e);
          if (cs.outlineStyle === "none") return null; // 影の枠の部品は、別
          const q = e.getBoundingClientRect();
          if (q.width === 0 || q.height === 0) return null;
          const w = parseFloat(cs.outlineWidth);
          const off = parseFloat(cs.outlineOffset);
          if (off < 0) return null; // 内側へ入る枠は、切れない
          // 今までの離れ: 管理画面の標準(いまは 2px)なら main では 1px。自分の離れを持つ部品は、変わっていない
          const offOld = off === 2 ? 1 : off;
          // 枠(太さ w・離れ off)が、親の端から room の所で切れたとき、見える太さ(0.5px 未満の差は、見分けられないので数えない)
          const visible = (o: number, room: number) => Math.max(0, Math.min(w, Math.min(o + w, room) - o));
          const worse: string[] = [];
          for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (s.overflowX === "visible" && s.overflowY === "visible") continue;
            const r = a.getBoundingClientRect();
            const scrollY = s.overflowY !== "visible" && s.overflowY !== "hidden" && s.overflowY !== "clip";
            const edges: [string, number][] = [["左", q.left - r.left], ["右", r.right - q.right]];
            if (!scrollY) edges.push(["上", q.top - r.top], ["下", r.bottom - q.bottom]);
            for (const [name, room] of edges) {
              const was = visible(offOld, room);
              const now = visible(off, room);
              if (now < was - 0.5) worse.push(`${name}の端 ${a.tagName}.${(a.className.toString() || "").slice(0, 30)}(余り ${Math.round(room * 100) / 100}px: 見える太さ ${was}px → ${now}px)`);
            }
          }
          return { text: `${e.tagName} ${(e.textContent ?? "").trim().slice(0, 10)}`, worse };
        });
        if (r) for (const x of r.worse) clipped.push(`${url}@${w} ${r.text}: ${x}`);
        await page.keyboard.press("Tab");
      }
    }
    expect(clipped, "main より切れる枠").toEqual([]);
  });
});

// ───────────────────────── D4(決め 4)─────────────────────────
test.describe("D4: 削除に失敗した知らせは、「削除」ボタンの 4px 下、枠の下端まで 7px 以上", () => {
  test("ページの設定の幅 640 と 1100", async ({ page }) => {
    page.on("dialog", (d) => void d.accept());
    let failing = false;
    await page.route((u) => /^\/admin\/lp\/\d+$/.test(u.pathname), async (route: Route) => (failing && route.request().method() === "POST" ? route.abort("failed") : route.fallback()));
    for (const w of [640, 1100]) {
      const id = await makePage("D3 設定の知らせ", { published: true });
      failing = false;
      await size(page, w, 800);
      await page.goto(`/admin/lp/${id}`);
      const del = page.locator("main button.btn-danger", { hasText: "削除" }).first();
      await expect(del).toBeVisible();
      failing = true;
      await del.click();
      const alert = page.locator("main [role=alert]").filter({ hasText: "削除できませんでした" });
      await expect(alert).toBeVisible();
      const d = await rect(del);
      const a = await rect(alert);
      const card = await rect(del.locator("xpath=ancestor::section[1]"));
      expect(a.y - d.b, `${w}: 削除ボタンと知らせの間`).toBeGreaterThanOrEqual(3.5);
      expect(a.y - d.b, `${w}: 削除ボタンと知らせの間`).toBeLessThanOrEqual(4.5);
      expect(card.b - a.b, `${w}: 知らせの下から枠の下端まで`).toBeGreaterThanOrEqual(7);
      failing = false;
    }
  });
});

// ───────────────────────── D5(決め 5)─────────────────────────
test.describe("D5: 編集画面の「見本の文」の札は、青(一覧の札と同じ)。「未入力」は橙のまま", () => {
  const style = (loc: Locator) =>
    loc.evaluate((el) => {
      const c = getComputedStyle(el);
      return [c.color, c.backgroundColor, c.borderTopColor];
    });
  const LIGHT = ["rgb(29, 79, 150)", "rgb(238, 244, 255)", "rgb(211, 226, 251)"];
  const DARK = ["rgb(191, 219, 254)", "rgb(29, 43, 62)", "rgb(35, 53, 76)"];
  for (const [theme, want] of [["light", LIGHT], ["dark", DARK]] as const) {
    for (const w of [1100, 390]) {
      test(`${theme} ${w}: 画面の中の札 = ${want[0]}・${want[1]}・${want[2]}${w >= 640 ? "。一覧の見本の文の札と同じ・「未入力」の札は橙" : ""}`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        await installDoc(sampleDoc([faqEmpty("fx", 2)]));
        await openEd(page, w);
        // 札は、セクションを選んだとき・マウスを乗せたときだけ表に出る(ふだんは隠れている)。色は、隠れていても測れる
        const tag = page.getByTestId("sample-tag").first();
        await expect(tag).toBeAttached();
        expect(await style(tag)).toEqual(want);
        if (w >= 640) {
          const list = page.getByTestId("fix-list");
          await expect(list).toBeVisible();
          expect(await style(list.locator('[data-fix-kind="sample"] > span:last-child').first())).toEqual(want);
          const amber = await style(list.locator('[data-fix-kind="empty"] > span:last-child').first());
          expect(amber, "未入力の札は青ではない").not.toEqual(want);
          if (theme === "light") expect(amber).toEqual(["rgb(133, 86, 0)", "rgb(255, 246, 229)", "rgb(242, 222, 176)"]);
        }
      });
    }
  }
});

// ───────────────────────── D10(決め 10)─────────────────────────
test.describe("D10: 「もう一度保存」の押す所は高さ 24px 以上。上の帯の高さ・ほかの部品の場所は変わらない", () => {
  test("幅 640・700・767・1100", async ({ page }) => {
    let failing = true;
    await page.route(/\/admin\/lp-editor\//, async (route) => {
      const req = route.request();
      if (failing && req.method() === "POST" && (req.postData() ?? "").includes('"sections"')) return route.abort("failed");
      return route.fallback();
    });
    for (const w of [640, 700, 767, 1100]) {
      const id = await makePage("D3 ページ", { published: true, kind: "style", publishedKind: "input" });
      await openEd(page, w, id, 800);
      await field(page, "見出しを入力").click();
      await page.keyboard.press("End");
      await page.keyboard.type("です");
      await expect(page.locator("header p[aria-live]")).toContainText("保存できません");
      const header = page.locator("header").first();
      const retry = header.getByRole("button", { name: "もう一度保存", exact: true });
      await expect(retry).toBeVisible();
      const hb = (await header.boundingBox())!;
      const rb = (await retry.boundingBox())!;
      expect(hb.height, `${w}: 上の帯の高さ`).toBe(56);
      expect(rb.height, `${w}: 「もう一度保存」の高さ`).toBeGreaterThanOrEqual(24);
      // 字の幅で決まる数字(幅・x)は固定しない。「ほかの部品の場所は変わらない」は、同じ実行の中で比べる:
      // 「もう一度保存」にだけ上下の margin・padding を 0 にした状態(= main と同じ箱)と、何も当てない状態(= この PR の形)を測る
      const snap = () =>
        header.evaluate((el) => {
          const r = (e: Element) => {
            const q = e.getBoundingClientRect();
            return { x: q.x, y: q.y, w: q.width, h: q.height };
          };
          const retryBtn = [...el.querySelectorAll("button")].find((b) => b.textContent?.trim() === "もう一度保存")!;
          const others = [...el.querySelectorAll("button, a")].filter((e) => e !== retryBtn && e.getBoundingClientRect().width > 0);
          const q = retryBtn.getBoundingClientRect();
          return {
            header: r(el),
            ps: [...el.querySelectorAll("p")].map(r),
            others: others.map((e) => ({ name: e.getAttribute("aria-label") ?? (e.textContent ?? "").trim(), ...r(e) })),
            retryX: q.x,
            retryCenterY: q.y + q.height / 2,
            retryH: q.height,
          };
        });
      const now = await snap();
      await retry.evaluate((el) => {
        for (const k of ["margin-top", "margin-bottom", "padding-top", "padding-bottom"]) (el as HTMLElement).style.setProperty(k, "0", "important");
      });
      const mainLike = await snap();
      await retry.evaluate((el) => {
        for (const k of ["margin-top", "margin-bottom", "padding-top", "padding-bottom"]) (el as HTMLElement).style.removeProperty(k);
      });
      expect(mainLike.retryH, `${w}: (比べ方の確認) 上下を 0 にすると、ボタンは今より低い`).toBeLessThan(now.retryH - 10);
      const same = (label: string, a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => {
        for (const k of ["x", "y", "w", "h"] as const) expect(a[k], `${w}: ${label} の ${k}`).toBeCloseTo(b[k], 0);
      };
      same("上の帯", now.header, mainLike.header);
      expect(now.ps.length, `${w}: p の数`).toBe(mainLike.ps.length);
      expect(now.ps.length, `${w}: p がある(ページ名・保存の知らせ)`).toBeGreaterThanOrEqual(2);
      for (const [k, q] of now.ps.entries()) same(`p[${k}]`, q, mainLike.ps[k]);
      expect(now.others.length, `${w}: ほかのボタン・リンクの数`).toBe(mainLike.others.length);
      expect(now.others.length, `${w}: ほかのボタン・リンクがある`).toBeGreaterThan(4);
      for (const [k, q] of now.others.entries()) {
        expect(q.name, `${w}: ほかの部品 ${k} の順`).toBe(mainLike.others[k].name);
        same(`ほかの部品「${q.name}」`, q, mainLike.others[k]);
      }
      expect(now.retryX, `${w}: 「もう一度保存」の x`).toBeCloseTo(mainLike.retryX, 0);
      expect(now.retryCenterY, `${w}: 見た目の中心の高さは動かない`).toBeCloseTo(mainLike.retryCenterY, 0);
    }
    failing = false;
  });
});

// ───────────────────────── D11(決め 11)─────────────────────────
test.describe("D11: 一覧の説明の文(「消えます」は 1 回だけ)", () => {
  const GONE = "見本の文は、1 文字でも書き換えると消えます。";
  const lead = async (page: Page, w: number) => {
    await openEd(page, w);
    const list = page.locator("[data-fix-list]");
    await expect(list).toBeVisible();
    const p = list.locator("p").first();
    const h = (await p.boundingBox())!.height;
    const lh = await p.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    return { list, text: (await p.textContent()) ?? "", lines: Math.round(h / lh) };
  };
  test("見本の文 + 未入力: 「…未入力の欄は、書くと一覧から外れます。」。注意の「消えます」と合わせて 1 回。幅 390 でも 4 行以内", async ({ page }) => {
    await installDoc(sampleDoc([faqEmpty("fx", 2)]));
    for (const w of [1100, 390]) {
      const r = await lead(page, w);
      expect(r.text).toBe("押すと、その欄へ移ります。未入力の欄は、書くと一覧から外れます。");
      expect(r.lines, `${w}: 行数`).toBeLessThanOrEqual(4);
      const note = r.list.locator("[data-sample-gone-note]");
      await expect(note).toHaveText(GONE);
      const both = `${r.text}${await note.textContent()}`;
      expect(both.split("消えます").length - 1, `${w}: 「消えます」の数`).toBe(1);
    }
  });
  test("未入力だけ: 「押すと、その欄へ移ります。書くと、この一覧から外れます。」(注意は出ない)", async ({ page }) => {
    await install("style", [faqEmpty("fx", 2)], {});
    const r = await lead(page, 1100);
    expect(r.text).toBe("押すと、その欄へ移ります。書くと、この一覧から外れます。");
    await expect(r.list.locator("[data-sample-gone-note]")).toHaveCount(0);
  });
  test("見本の文だけ: 「押すと、その欄へ移ります。」のまま。注意の文も変わらない", async ({ page }) => {
    await installDoc(sampleDoc());
    const r = await lead(page, 1100);
    expect(r.text).toBe("押すと、その欄へ移ります。");
    await expect(r.list.locator("[data-sample-gone-note]")).toHaveText(GONE);
  });
});

// ───────────────────────── D12(決め 12)─────────────────────────
test.describe("D12: 公開の前の確認の行(幅 640 未満は 2 段・名前は 2 行まで・「ー」が行頭に来ない)", () => {
  const rows = async (page: Page, w: number) => {
    await installDoc(sampleDoc([faqEmpty("fx", 2)]));
    await openEd(page, w);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    return dlg.getByTestId("sample-rows").locator("> li");
  };
  /** 行の中の名前(最初の span)の行数・行頭の文字・抜粋の幅 */
  const measure = (row: Locator) =>
    row.evaluate((li) => {
      const line = li.firstElementChild as HTMLElement; // button または p
      const name = line.children[0] as HTMLElement;
      const excerpt = [...line.children].find((c) => (c.textContent ?? "").startsWith("『")) as HTMLElement | undefined;
      const lh = parseFloat(getComputedStyle(name).lineHeight);
      const starts: string[] = [];
      let lastTop = -1;
      const tw = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
      for (let t = tw.nextNode(); t; t = tw.nextNode()) {
        const s = t.textContent ?? "";
        for (let i = 0; i < s.length; i++) {
          const rg = document.createRange();
          rg.setStart(t, i);
          rg.setEnd(t, i + 1);
          const top = Math.round(rg.getBoundingClientRect().top);
          if (top !== lastTop) {
            starts.push(s[i]);
            lastTop = top;
          }
        }
      }
      const lr = line.getBoundingClientRect();
      const cs = getComputedStyle(line);
      const inner = lr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return { rowH: li.getBoundingClientRect().height, nameLines: Math.round(name.getBoundingClientRect().height / lh), starts, excerptW: excerpt ? excerpt.getBoundingClientRect().width : null, inner, label: (name.textContent ?? "").slice(0, 16) };
    });

  for (const w of [390, 320]) {
    test(`幅 ${w}: 名前は 2 行まで・行頭に「ー」なし・抜粋は行の幅いっぱい・行の高さ 44 以上`, async ({ page }) => {
      const list = await rows(page, w);
      const n = await list.count();
      expect(n).toBeGreaterThan(3);
      let withExcerpt = 0;
      for (let i = 0; i < n; i++) {
        const r = await measure(list.nth(i));
        expect(r.nameLines, `${w} ${r.label}: 名前の行数`).toBeLessThanOrEqual(2);
        expect(r.starts.filter((c) => c === "ー"), `${w} ${r.label}: 行頭の「ー」`).toEqual([]);
        expect(r.rowH, `${w} ${r.label}: 行の高さ`).toBeGreaterThanOrEqual(44);
        if (r.excerptW !== null) {
          withExcerpt++;
          // 抜粋は、行の幅いっぱい(2 段目)。幅 390 で約 324px・幅 320 で約 254px
          expect(r.excerptW, `${w} ${r.label}: 抜粋の幅`).toBeGreaterThanOrEqual(r.inner - 1);
          expect(r.excerptW).toBeGreaterThanOrEqual(w === 390 ? 320 : 250);
        }
      }
      expect(withExcerpt, "抜粋のある行").toBeGreaterThan(1);
    });
  }

  for (const w of [640, 1100]) {
    test(`幅 ${w}: 今まで通り(行の高さ 44〜45・名前と抜粋と札が 1 行に並ぶ)`, async ({ page }) => {
      const list = await rows(page, w);
      const n = await list.count();
      for (let i = 0; i < n; i++) {
        const r = await measure(list.nth(i));
        expect(r.rowH, `${w} ${r.label}: 行の高さ`).toBeGreaterThanOrEqual(44);
        expect(r.rowH, `${w} ${r.label}: 行の高さ`).toBeLessThanOrEqual(45.5);
      }
      const row = list.filter({ has: page.locator("span", { hasText: "『" }) }).first();
      const ys = await row.evaluate((li) => [...(li.firstElementChild as HTMLElement).children].map((c) => Math.round(c.getBoundingClientRect().y + c.getBoundingClientRect().height / 2)));
      expect(new Set(ys).size, `${w}: 名前・抜粋・札の高さがそろう(1 行)`).toBeLessThanOrEqual(2);
      expect(Math.max(...ys) - Math.min(...ys), `${w}: 1 行`).toBeLessThanOrEqual(6);
    });
  }
});

// ───────────────────────── D13(決め 13)─────────────────────────
test.describe("D13: 下線は文字だけ。▾▴ には引かない。押す所の高さは 44 以上", () => {
  const check = async (summary: Locator, text: string) => {
    await expect(summary).toBeVisible();
    const r = await summary.evaluate((el, t) => {
      const kids = [...el.querySelectorAll("*")].map((k) => ({ t: (k.textContent ?? "").trim(), d: getComputedStyle(k).textDecorationLine, hidden: k.getAttribute("aria-hidden") }));
      const line = (e: Element) => getComputedStyle(e).textDecorationLine;
      // 下線の付く所 = 文字の要素。▾▴ を含む要素には付かない
      const underlined = kids.filter((k) => k.d.includes("underline")).map((k) => k.t);
      const marks = [...el.querySelectorAll("span")].filter((s) => /[▾▴]/.test(s.textContent ?? ""));
      return { self: line(el), underlined, markLines: marks.map(line), markText: marks.map((m) => (m.textContent ?? "").trim()), h: el.getBoundingClientRect().height, t };
    }, text);
    expect(r.self, "summary 自体には下線なし").toBe("none");
    expect(r.underlined, "下線の付く所").toContain(text);
    for (const u of r.underlined) expect(/[▾▴]/.test(u), `下線の付く所に ▾▴ が入っている: ${u}`).toBe(false);
    expect(r.h).toBeGreaterThanOrEqual(44);
    return r;
  };
  test("設定 → 検索と AI への表示の「詳しく見る」「閉じる」(幅 390)", async ({ page }) => {
    await size(page, 390);
    await page.goto("/admin/settings/search");
    const d = page.locator("details[data-switch-more]").first();
    const s = d.locator("summary");
    await check(s, "詳しく見る");
    await s.click();
    await expect(d).toHaveAttribute("open", "");
    await check(s, "閉じる");
  });
  test("かんたん開設の「札の見かた」(幅 390)", async ({ page }) => {
    const id = await makePage("D3 かんたん開設", { setup: true });
    await size(page, 390);
    await page.goto(`/admin/lp/setup/${id}?step=3`);
    const legend = page.getByTestId("fix-legend");
    await expect(legend).toBeVisible();
    await check(legend.locator("summary"), "札の見かた");
  });
});

// ───────────────────────── D14・D16a(決め 14・16a)─────────────────────────
test.describe("D14: 設定の店舗情報は、幅 320 で 1 列(名前・電話・営業時間が 250px 以上)。幅 359 以上は今のまま", () => {
  const read = (page: Page) =>
    page.evaluate(() => {
      const box = (sel: string) => {
        const e = document.querySelector<HTMLElement>(sel)!;
        const q = e.getBoundingClientRect();
        return { x: q.x, w: q.width, right: q.right, cw: e.clientWidth, sw: e.scrollWidth };
      };
      const times = [...document.querySelectorAll<HTMLInputElement>("main input[type=time]")].slice(0, 2).map((e) => ({ w: e.getBoundingClientRect().width, cw: e.clientWidth, sw: e.scrollWidth }));
      return { name: box("#shopName"), phone: box("#shopPhone"), note: box("#shopPhoneNote"), times };
    });
  // main で測った幅(入力欄の外の幅): 名前・電話・営業時間 1 つ
  const MAIN: Record<number, [number, number, number]> = { 359: [112.4, 168.6, 140.5], 360: [112.8, 169.2, 141], 390: [124.8, 187.2, 156], 640: [281, 281, 281], 1100: [361, 361, 361] };
  test("幅 320: 名前・電話は 250px 以上、営業時間は 150px 以上で時刻の文字が切れない。横にはみ出さない", async ({ page }) => {
    await size(page, 320);
    await page.goto("/admin/settings");
    await expect(page.locator("#shopName")).toBeVisible();
    const r = await read(page);
    expect(r.name.cw, "名前").toBeGreaterThanOrEqual(250);
    expect(r.phone.cw, "電話").toBeGreaterThanOrEqual(250);
    expect(r.times.length).toBe(2);
    for (const t of r.times) {
      expect(t.cw, "営業時間").toBeGreaterThanOrEqual(150);
      expect(t.sw, "時刻の文字が切れない").toBeLessThanOrEqual(t.cw);
    }
    expect(r.name.sw).toBeLessThanOrEqual(r.name.cw);
    expect(r.phone.sw).toBeLessThanOrEqual(r.phone.cw);
    expect(r.phone.x, "電話の左端 = 名前の左端(1 列)").toBeCloseTo(r.name.x, 0);
    expect(r.note.w, "電話の補足は行の幅いっぱい").toBeGreaterThanOrEqual(r.phone.w - 1);
    await noOverflow(page, "320");
  });
  for (const w of [359, 360, 390, 640, 1100]) {
    test(`幅 ${w}: 今まで通り(名前・電話・営業時間の幅は main と同じ・2 列なら補足は 2 列ぶん)`, async ({ page }) => {
      await size(page, w);
      await page.goto("/admin/settings");
      await expect(page.locator("#shopName")).toBeVisible();
      const r = await read(page);
      const [n, p, t] = MAIN[w];
      expect(r.name.w, "名前").toBeCloseTo(n, 0);
      expect(r.phone.w, "電話").toBeCloseTo(p, 0);
      expect(r.times[0].w, "営業時間").toBeCloseTo(t, 0);
      expect(r.note.right, "電話の補足は、電話の右端まで").toBeGreaterThanOrEqual(r.phone.right - 1);
      await noOverflow(page, String(w));
    });
  }
});

// ───────────────────────── D16b(決め 16b)─────────────────────────
test.describe("D16b: 見出しの帯。操作がある画面だけ、幅 640 未満で折り返す。操作のない画面は 1px も変わらない", () => {
  const header = (page: Page) =>
    page.evaluate(() => {
      const h2 = document.querySelector("main h2");
      const hd = h2?.parentElement;
      if (!hd) return null;
      const q = hd.getBoundingClientRect();
      const act = hd.lastElementChild!.getBoundingClientRect();
      const next = hd.nextElementSibling?.getBoundingClientRect();
      // 操作の中のボタン・リンクの字が、途中で折れていないか(字を包む箱の行の数 = 1)
      const lines = [...hd.lastElementChild!.querySelectorAll("a, button")].map((e) => {
        const rg = document.createRange();
        rg.selectNodeContents(e);
        return new Set([...rg.getClientRects()].filter((c) => c.width > 0).map((c) => Math.round(c.top))).size;
      });
      const btnH = [...hd.lastElementChild!.querySelectorAll("a, button")].map((e) => e.getBoundingClientRect().height);
      return { h: q.height, mb: getComputedStyle(hd).marginBottom, titleW: h2!.getBoundingClientRect().width, actW: act.width, actR: act.right, nextGap: next ? next.top - q.bottom : null, lines, btnH };
    });
  const WIDTHS = [320, 390, 640, 1100];
  // main で測った高さ(幅 320・390・640・1100)。下の余白は、どれも 20px
  const NO_ACTION: Record<string, number[]> = {
    "/admin/settings": [30, 30, 30, 30],
    "/admin/marketing": [30, 30, 30, 30],
    "/admin/settings/google": [36, 36, 30, 30],
    "/admin/settings/permissions": [36, 36, 30, 30],
    "/admin/settings/search": [36, 36, 30, 30],
    "/admin/settings/ai": [36, 36, 30, 30],
    "/admin/settings/api": [36, 36, 30, 30],
    "/admin/settings/instagram": [36, 36, 30, 30],
    "/admin/lp/setup": [36, 36, 30, 30],
    "/admin/lp/site": [36, 36, 30, 30],
    "/admin/marketing/reviews": [36, 36, 30, 30],
    // 操作が 1 行に入る画面(幅 320 でも、タイトルは 95px で 1 行のまま)
    "/admin/lp/new": [44, 44, 44, 44],
    "/admin/lp/new?mode=template": [44, 44, 44, 44],
  };
  for (const [url, hs] of Object.entries(NO_ACTION)) {
    test(`${url}: 高さ ${hs.join("・")}(幅 ${WIDTHS.join("・")})・下の余白 20px。main と同じ`, async ({ page }) => {
      for (const [i, w] of WIDTHS.entries()) {
        await size(page, w);
        await page.goto(url);
        await expect(page.locator("main h2").first()).toBeVisible();
        const r = (await header(page))!;
        expect(r.h, `${w}: 帯の高さ`).toBe(hs[i]);
        expect(r.mb, `${w}: 下の余白`).toBe("20px");
        await noOverflow(page, `${url} ${w}`);
      }
    });
  }

  test("/admin/lp/<id>(「プレビュー」「ページを編集」の 2 つ): 幅 320・390 は操作が次の行の右端へ。タイトル 96px 以上・右端 w-16 以内・横にはみ出さない。幅 640 以上は今まで通り(高さ 30)。操作の幅は字の幅で決まるので、数字では固定せず、幅の違う画面どうしで比べる", async ({ page }) => {
    const id = await makePage("D3 ヘッダ", { published: true });
    const got: Record<number, NonNullable<Awaited<ReturnType<typeof header>>>> = {};
    for (const w of WIDTHS) {
      await size(page, w);
      await page.goto(`/admin/lp/${id}`);
      await expect(page.locator("main h2").first()).toBeVisible();
      const r = (await header(page))!;
      got[w] = r;
      expect(r.mb, `${w}: 下の余白`).toBe("20px");
      expect(r.lines, `${w}: 操作のボタン・リンクは 2 つ。字は 1 行のまま`).toEqual([1, 1]);
      if (w < 640) {
        expect(r.titleW, `${w}: タイトルの幅`).toBeGreaterThanOrEqual(96);
        expect(r.actR, `${w}: 操作の右端`).toBeLessThanOrEqual(w - 16);
        expect(r.h, `${w}: 2 行`).toBeGreaterThan(60);
      } else {
        expect(r.h, `${w}: 帯の高さ`).toBe(30);
        expect(r.actR, `${w}: 操作の右端`).toBeLessThanOrEqual(w - 16);
      }
      await noOverflow(page, `${w}`);
    }
    // 同じ実行の中で比べる: 折り返す幅(320・390)どうし、1 行の幅(640・1100)どうしで、操作の幅・ボタンの高さが同じ(つぶれていない)
    expect(got[320].actW, "320 と 390 で、操作の幅が同じ").toBeCloseTo(got[390].actW, 0);
    expect(got[640].actW, "640 と 1100 で、操作の幅が同じ").toBeCloseTo(got[1100].actW, 0);
    for (const [a, b] of [[320, 390], [640, 1100]] as const) {
      expect(got[a].btnH.length).toBe(got[b].btnH.length);
      for (const [k, h] of got[a].btnH.entries()) expect(h, `${a} と ${b} で、ボタン ${k} の高さが同じ`).toBeCloseTo(got[b].btnH[k], 0);
    }
  });
});
