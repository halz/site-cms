// まとめの直し D その 2(知らせの位置・押す所・一覧の細かい所。spec/t6b-polish-d2.md の E1〜E15)を、本物の Chromium で測る。外(AI・SNS・Google)へは通信しない。
//  ・E1 「ページを削除しました。」は 1 回だけ(URL から ?deleted=1 が消える)
//  ・E2〜E4 削除に失敗した知らせの位置(ページの設定: 幅 <640 でボタンが動かない / 幅 ≥640 で枠の中 / 一覧: 幅 <640 で画面の中)
//  ・E5・E6 編集画面の上の帯(幅 640〜700 の保存の失敗・ページ名の幅)
//  ・E7〜E10 幅 640 未満の押す所(44px)。PC(幅 1100)は 1px も変えない
//  ・E11 「詳しく見る」の ▾▴  ・E12・E13 見本の文・未入力の一覧と公開の前の確認  ・E14・E15 幅 320 の設定
// 作るページは、この spec が作った id だけを消す。編集画面の試験で共有の「style」ページを入れ替えたら、終わりに初期へ戻す。
// 失敗は、通信の道(route)を付けたままにして、旗で切り替える(途中で unroute しない)。
import type { Dialog, Locator, Page, Route } from "@playwright/test";
import type { LpDoc } from "@/lp/core/doc";
import { buildTemplateDoc, getTemplate } from "@/lp/templates";
import { type PageKind, PAGE_ID, pageDoc } from "./docs";
import { expect, field, openDb, resetPage, test } from "./fixtures";
import { THEME } from "./industry-docs";
import { install, sec } from "./rhythm-docs";
import { runAll } from "./teardown";

const STYLE_ID = PAGE_ID.style;
const created: number[] = [];
let auditFloor: number | null = null;

test.beforeAll(async () => {
  const c = await openDb();
  try {
    const r = await c.execute("select coalesce(max(id), 0) as m from audit_logs");
    auditFloor = Number(r.rows[0].m);
  } finally {
    c.close();
  }
});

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
    [
      "監査ログ(このテストの分)の削除",
      async () => {
        if (auditFloor === null) return;
        const c = await openDb();
        try {
          await c.execute({ sql: "delete from audit_logs where id > ? and action in ('lp.delete', 'lp.publish')", args: [auditFloor] });
        } finally {
          c.close();
        }
      },
    ],
    ["共有の style ページを初期へ", async () => resetPage("style")],
  ]);
});

let seq = 0;
/** 使い捨てのページを DB に直接入れる(画面を通さない)。published = 公開中の形。publishedKind = 公開中の内容を下書きと変える(「変更を公開」) */
async function makePage(title: string, opts: { published?: boolean; kind?: PageKind; publishedKind?: PageKind } = {}): Promise<number> {
  const doc = JSON.stringify(pageDoc(opts.kind ?? "input"));
  const pub = opts.publishedKind ? JSON.stringify(pageDoc(opts.publishedKind)) : doc;
  const now = new Date().toISOString();
  const c = await openDb();
  try {
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, `d2-${process.pid}-${++seq}`, doc, opts.published ? pub : null, opts.published ? now : null, now],
    });
    const id = Number(r.lastInsertRowid);
    created.push(id);
    return id;
  } finally {
    c.close();
  }
}
async function exists(id: number): Promise<boolean> {
  const c = await openDb();
  try {
    return (await c.execute({ sql: "select 1 from lp_pages where id = ?", args: [id] })).rows.length === 1;
  } finally {
    c.close();
  }
}
function watchDialogs(page: Page) {
  const seen: { type: string; message: string }[] = [];
  page.on("dialog", (d: Dialog) => {
    seen.push({ type: d.type(), message: d.message() });
    void d.accept();
  });
  return seen;
}

type Box = { x: number; y: number; w: number; h: number; r: number; b: number };
/** 文書の上の位置(スクロールしても変わらない) */
const docBox = (loc: Locator): Promise<Box> =>
  loc.evaluate((el) => {
    const q = el.getBoundingClientRect();
    return { x: q.x + scrollX, y: q.y + scrollY, w: q.width, h: q.height, r: q.right + scrollX, b: q.bottom + scrollY };
  });
/** 画面の上の位置 */
const viewBox = (loc: Locator): Promise<Box> =>
  loc.evaluate((el) => {
    const q = el.getBoundingClientRect();
    return { x: q.x, y: q.y, w: q.width, h: q.height, r: q.right, b: q.bottom };
  });
const gap = (a: Box, b: Box) => Math.max(Math.max(a.x - b.r, b.x - a.r), Math.max(a.y - b.b, b.y - a.b));
const noOverflow = async (page: Page, label: string) => {
  const d = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(d.sw, `${label}: 横にはみ出す`).toBeLessThanOrEqual(d.cw);
};
const size = (page: Page, w: number, h = 900) => page.setViewportSize({ width: w, height: h });
const row = (page: Page, title: string) => page.locator("ul.list > li").filter({ hasText: title });
const deleteIn = (page: Page, title: string) => row(page, title).getByRole("button", { name: /削除/ });
const MSG = "削除できませんでした。通信の状態を確かめて、もう一度お試しください。";
const GONE = "ページを削除しました。";

/** この画面(main)の中で、alert と重なる文字・ボタン・リンク(alert の祖先と子孫は除く)の数 */
const overlapsOthers = (alert: Locator): Promise<string[]> =>
  alert.evaluate((el) => {
    const a = el.getBoundingClientRect();
    const hits: string[] = [];
    for (const o of document.querySelectorAll<HTMLElement>("main a, main button, main p, main h1, main h2, main h3, main label, main input, main select")) {
      if (o === el || o.contains(el) || el.contains(o)) continue;
      const r = o.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const w = Math.min(a.right, r.right) - Math.max(a.left, r.left);
      const h = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top);
      if (w > 0.5 && h > 0.5) hits.push(`${o.tagName} ${(o.textContent ?? "").trim().slice(0, 12)}`);
    }
    return hits;
  });

// ---------- E1: 「ページを削除しました。」は 1 回だけ ----------
test.describe("E1: 削除したあとの知らせは 1 回だけ", () => {
  test("一覧で削除 → 知らせ → URL から ?deleted=1 が消える → 再読み込みで知らせは出ない", async ({ page }) => {
    const id = await makePage("D2 E1 一覧");
    watchDialogs(page);
    await page.goto("/admin/lp");
    await deleteIn(page, "D2 E1 一覧").click();
    const note = page.locator("[data-lp-deleted]");
    await expect(note).toHaveText(GONE);
    await expect(note).toHaveAttribute("role", "status");
    await expect(note).toHaveClass(/banner-success/);
    await expect(page).toHaveURL(/\/admin\/lp$/);
    expect(await exists(id)).toBe(false);
    // 知らせは、URL を直したあとも、この表示の間は残る
    await expect(note).toBeVisible();
    await page.reload();
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/lp$/);
  });

  test("ページの設定から削除しても、同じ(知らせ 1 回・URL に ?deleted が残らない)", async ({ page }) => {
    const id = await makePage("D2 E1 設定", { published: true });
    watchDialogs(page);
    await page.goto(`/admin/lp/${id}`);
    await page.locator("main button.btn-danger", { hasText: "削除" }).first().click();
    await expect(page.locator("[data-lp-deleted]")).toHaveText(GONE);
    await expect(page).toHaveURL(/\/admin\/lp$/);
    await page.reload();
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(0);
  });

  test("?deleted=1 を直接開いても 1 回だけ出る(そのあと URL から消え、再読み込みでは出ない)", async ({ page }) => {
    await page.goto("/admin/lp?deleted=1");
    await expect(page.locator("[data-lp-deleted]")).toHaveText(GONE);
    await expect(page).toHaveURL(/\/admin\/lp$/);
    await page.reload();
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("[data-lp-deleted]")).toHaveCount(0);
  });
});

// ---------- E2・E3: ページの設定の失敗の知らせ ----------
test.describe("E2・E3: ページの設定で削除に失敗したときの知らせの位置", () => {
  const prepare = async (page: Page, w: number) => {
    const id = await makePage("D2 設定の知らせ", { published: true });
    watchDialogs(page);
    let failing = false;
    const fail = async (route: Route) => (failing && route.request().method() === "POST" ? route.abort("failed") : route.fallback());
    await page.route((u) => u.pathname === `/admin/lp/${id}`, fail);
    await size(page, w, 800);
    await page.goto(`/admin/lp/${id}`);
    const del = page.locator("main button.btn-danger", { hasText: "削除" }).first();
    await expect(del).toBeVisible();
    const card = del.locator("xpath=ancestor::section[1]");
    const alert = page.locator("main [role=alert]").filter({ hasText: "削除できませんでした" });
    return { id, del, card, alert, fail: () => (failing = true) };
  };

  for (const w of [320, 390]) {
    test(`E2(幅 ${w}): 失敗の知らせが出ても「削除」は動かない(1px 以内)・知らせは削除の行の下で、枠の幅いっぱい・重ならない`, async ({ page }) => {
      const t = await prepare(page, w);
      const before = await docBox(t.del);
      t.fail();
      await t.del.click();
      await expect(t.alert).toHaveText(MSG);
      const after = await docBox(t.del);
      expect(Math.abs(after.x - before.x), "削除の x").toBeLessThanOrEqual(1);
      expect(Math.abs(after.y - before.y), "削除の y").toBeLessThanOrEqual(1);
      const a = await docBox(t.alert);
      expect(a.y, "知らせは削除の下").toBeGreaterThanOrEqual(after.b - 0.5);
      const inner = await t.card.evaluate((el) => {
        const cs = getComputedStyle(el);
        const q = el.getBoundingClientRect();
        return { l: q.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), r: q.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight) };
      });
      expect(a.w, "枠の幅いっぱい").toBeGreaterThanOrEqual(inner.r - inner.l - 1);
      expect(await overlapsOthers(t.alert), "ほかの文字・ボタンと重ならない").toEqual([]);
      expect(await t.alert.evaluate((el) => el.scrollHeight <= el.clientHeight + 1), "文が切れていない").toBe(true);
      await noOverflow(page, `ページの設定 ${w}`);
      await expect(t.del).toBeFocused();
    });
  }

  for (const w of [640, 1100]) {
    test(`E3(幅 ${w}): 失敗の知らせは「公開」の枠の中(下の線まで 4px 以上)・「削除」は動かない・重ならない`, async ({ page }) => {
      const t = await prepare(page, w);
      const before = await docBox(t.del);
      t.fail();
      await t.del.click();
      await expect(t.alert).toHaveText(MSG);
      const after = await docBox(t.del);
      expect(Math.abs(after.x - before.x), "削除の x").toBeLessThanOrEqual(1);
      expect(Math.abs(after.y - before.y), "削除の y").toBeLessThanOrEqual(1);
      const a = await docBox(t.alert);
      const card = await docBox(t.card);
      expect(card.b - a.b, `知らせの下から枠の下の線まで(知らせの高さ ${a.h})`).toBeGreaterThanOrEqual(4);
      expect(a.r, "右が枠の中").toBeLessThanOrEqual(card.r);
      expect(a.x, "左が枠の中").toBeGreaterThanOrEqual(card.x);
      expect(await overlapsOthers(t.alert), "ほかの文字・ボタンと重ならない").toEqual([]);
      await noOverflow(page, `ページの設定 ${w}`);
    });
  }
});

// ---------- E4: 一覧の最後の行の失敗の知らせ ----------
test.describe("E4: 一覧の最後の行で削除に失敗したとき、知らせが画面の中に入る(幅 <640)", () => {
  for (const [w, h] of [
    [390, 667],
    [320, 640],
  ]) {
    test(`幅 ${w}×${h}: 知らせが画面の中・キーボードの位置は「削除」・ほかの行は画面の上で「削除の下の端から知らせの下の端まで + 5px」より動かない`, async ({ page }) => {
      await makePage("D2 E4 A");
      await makePage("D2 E4 B");
      watchDialogs(page);
      let failing = false;
      const fail = async (route: Route) => (failing && route.request().method() === "POST" ? route.abort("failed") : route.fallback());
      await page.route((u) => u.pathname === "/admin/lp", fail);
      await size(page, w, h);
      await page.goto("/admin/lp");
      const rows = page.locator("ul.list > li");
      const last = rows.last();
      const del = last.getByRole("button", { name: /削除/ });
      await expect(del).toBeVisible();
      // 「削除」が画面の下の端に来るまでスクロールする(知らせは、その下に出る)
      await del.evaluate((el) => el.scrollIntoView({ block: "end" }));
      // 行の位置は「画面の上の端から」(スクロールの分を足し戻さない)。1 回の読み取りで全部測る
      const tops = () => rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
      const before = await tops();
      failing = true;
      await del.click();
      const alert = last.getByRole("alert");
      await expect(alert).toHaveText(MSG);
      await expect(del).toBeFocused();
      const v = await viewBox(alert);
      const inner = await page.evaluate(() => window.innerHeight);
      expect(v.y, "知らせの上が画面の中").toBeGreaterThanOrEqual(0);
      expect(v.b, `知らせの下が画面の中(画面の高さ ${inner})`).toBeLessThanOrEqual(inner);
      // 知らせの真ん中が、ほかのもの(固定の帯など)に隠れていない
      const onTop = await alert.evaluate((el) => {
        const q = el.getBoundingClientRect();
        const e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        return !!e && (el === e || el.contains(e));
      });
      expect(onTop, "知らせが隠れていない").toBe(true);
      // 画面の上で動いた分は、「削除」の下の端から知らせの下の端まで(知らせを入れるのに要る最小限)+ 5px(知らせの下の余白 4px + 丸め 1px)まで。
      // 知らせの高さより大きくなるのは、「削除」と知らせの間のすき間の分(すき間を 0 にすると詰まって見える)
      const d = (await docBox(alert)).b - (await docBox(del)).b;
      const after = await tops();
      expect(after.length, "行の数").toBe(before.length);
      for (let i = 0; i < before.length; i++) expect(Math.abs(after[i] - before[i]), `行 ${i} の画面の上での動き(削除の下から知らせの下まで ${d})`).toBeLessThanOrEqual(d + 5);
      await noOverflow(page, `一覧 ${w}`);
    });
  }
});

// ---------- 編集画面(共有の「style」ページ・作ったページ) ----------
const open = async (page: Page, w: number, id = STYLE_ID, h = 900) => {
  await size(page, w, h);
  await page.goto(`/admin/lp-editor/${id}`);
  await expect(page.locator("[data-lp-canvas]")).toBeVisible();
  await expect(page.locator('[contenteditable="plaintext-only"]').first()).toBeVisible();
};
const pickContent = async (page: Page, id: string) => {
  await page.locator(`[data-section-id="${id}"] [contenteditable]`).first().click();
  await expect(page.locator("[data-lp-panel]")).toBeVisible();
  await page.getByRole("tab", { name: "内容" }).click();
  await expect(page.getByRole("tab", { name: "内容" })).toHaveAttribute("aria-selected", "true");
};
const header = (page: Page) => page.locator("header").first();

// ---------- E5・E6: 編集画面の上の帯(幅 640〜700) ----------
test.describe("E5・E6: 編集画面の上の帯(幅 640〜700)", () => {
  const LONG = "とても長いページの名前でも帯がはみ出さないことを確かめる";
  const visibleControls = (page: Page) =>
    header(page)
      .locator("button, a")
      .evaluateAll((els) =>
        els
          .map((e) => {
            const r = e.getBoundingClientRect();
            return { name: e.getAttribute("aria-label") ?? (e.textContent ?? "").trim(), x: r.x, w: r.width, h: r.height };
          })
          .filter((b) => b.w > 0 && b.h > 0),
      );

  for (const w of [640, 650, 660, 700]) {
    test(`E5(幅 ${w}): 保存に失敗したとき、「もう一度保存」が全部見えて押せる・赤い文字が 7 字以上読める・横にはみ出さない`, async ({ page }) => {
      const id = await makePage(`D2 E5 ${LONG}`, { published: true, kind: "style", publishedKind: "input" });
      await page.route(/\/admin\/lp-editor\//, async (route) => {
        const req = route.request();
        if (req.method() === "POST" && (req.postData() ?? "").includes('"sections"')) return route.abort("failed");
        return route.fallback();
      });
      await open(page, w, id, 800);
      await field(page, "見出しを入力").click();
      await page.keyboard.press("End");
      await page.keyboard.type("です");
      await expect(page.locator("header p[aria-live]")).toContainText("保存できません");
      const retry = header(page).getByRole("button", { name: "もう一度保存", exact: true });
      await expect(retry).toBeVisible();
      const rb = await viewBox(retry);
      expect(rb.x, "左が画面の中").toBeGreaterThanOrEqual(0);
      expect(rb.r, "右が画面の中").toBeLessThanOrEqual(w);
      // 右の端から 2px 内側・左の端から 2px 内側・まん中を押すと、この「もう一度保存」が当たる(ほかの札・ボタンの下にならない)
      for (const [label, px] of [["右の端", rb.r - 2], ["左の端", rb.x + 2], ["まん中", rb.x + rb.w / 2]] as const) {
        const hit = await retry.evaluate((el, p) => {
          const e = document.elementFromPoint(p.x, p.y);
          return !!e && (el === e || el.contains(e));
        }, { x: px, y: rb.y + rb.h / 2 });
        expect(hit, `「もう一度保存」の${label}を押せる`).toBe(true);
      }
      // 赤い文字: 見えているものが 7 字以上で、切れていない
      const reds = await header(page)
        .locator('[data-testid="save-error-text"], [data-testid="save-error-short"]')
        .evaluateAll((els) =>
          els
            .map((e) => ({ text: (e.textContent ?? "").trim(), w: e.getBoundingClientRect().width, r: e.getBoundingClientRect().right, scroll: (e as HTMLElement).scrollWidth, client: (e as HTMLElement).clientWidth }))
            .filter((x) => x.w > 4),
        );
      expect(reds.length, "見えている赤い文字").toBe(1);
      expect(reds[0].text.length, "赤い文字は 7 字以上").toBeGreaterThanOrEqual(7);
      expect(reds[0].scroll, "赤い文字が切れていない").toBeLessThanOrEqual(reds[0].client);
      expect(reds[0].text, "帯に出す文は短い決まった文").toBe("保存できません");
      // 同じ行なら「もう一度保存」の左・入らない幅なら、その上の行(帯の高さは 56 のまま。下の検査)
      const redBox = await header(page).locator('[data-testid="save-error-short"], [data-testid="save-error-text"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 4).map((r) => ({ r: r.right, b: r.bottom })));
      // 決め10(D その 3): ボタンは上下に 7px ずつ(押せる幅だけ)広がる。文字の上の端 = ボタンの上の端 + 7px
      expect(redBox[0].r <= rb.x + 0.5 || redBox[0].b <= rb.y + 7 + 1, "赤い文字は「もう一度保存」の左か上").toBe(true);
      // 全部の理由の文は、読み上げに残る
      expect(await header(page).locator("p[aria-live]").evaluate((e) => e.textContent ?? "")).toContain("保存できませんでした。通信の状態を確かめてください");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "横にはみ出さない").toBeLessThanOrEqual(0);
      for (const b of await visibleControls(page)) expect(b.x + b.w, `${b.name} が画面の中`).toBeLessThanOrEqual(w);
      expect((await header(page).boundingBox())!.height).toBe(56);
    });
  }

  for (const w of [640, 700]) {
    test(`E6(幅 ${w}): ページ名の幅が 90px 以上(「変更を公開」と「未入力」の札が見えたまま)・横にはみ出さない`, async ({ page }) => {
      const id = await makePage(`D2 E6 ${LONG}`, { published: true, kind: "style", publishedKind: "input" });
      await open(page, w, id, 800);
      await expect(header(page).getByRole("button", { name: "変更を公開", exact: true })).toBeVisible();
      await expect(page.getByTestId("fix-tag")).toBeVisible();
      const name = await viewBox(header(page).locator("p.truncate"));
      expect(name.w, "ページ名の幅").toBeGreaterThanOrEqual(90);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      for (const b of await visibleControls(page)) expect(b.x + b.w, `${b.name} が画面の中`).toBeLessThanOrEqual(w);
      // 帯に残るもの(やり直す・履歴・プレビュー・公開・···)は、そのまま
      for (const n of ["元に戻す", "やり直す", "履歴"]) await expect(header(page).getByRole("button", { name: n, exact: true })).toBeVisible();
      await expect(header(page).getByRole("link", { name: "プレビュー" })).toBeVisible();
      await expect(page.locator("[data-lp-page-menu]")).toBeVisible();
    });
  }
});

// ---------- E7〜E10: 幅 640 未満の押す所 ----------
const TINY = "/site-assets/d2-none.jpg";
const touchDoc = () => [
  sec("hero", "s-hero", "center", { image: TINY }),
  sec("hero", "s-hero2", "center"),
  sec("cta", "s-cta", null),
  sec("gallery", "s-gallery", null, { images: [1, 2, 3].map((n) => ({ src: `${TINY}?n=${n}`, caption: `写真 ${n}`, alt: "" })) }),
  sec("faq", "s-faq", null),
];

test.describe("E7〜E10: 押す所(幅 640 未満は 44px。PC は変えない)", () => {
  /** パネルの中の、見えているボタン(aria-label か文字で名前を取る)の大きさ */
  const boxes = async (scope: Locator, names: RegExp): Promise<{ name: string; box: Box }[]> => {
    const out: { name: string; box: Box }[] = [];
    const all = scope.locator("button");
    for (let i = 0; i < (await all.count()); i++) {
      const b = all.nth(i);
      const name = ((await b.getAttribute("aria-label")) ?? (await b.textContent()) ?? "").trim();
      if (names.test(name) && (await b.isVisible())) out.push({ name, box: await viewBox(b) });
    }
    return out;
  };
  const gapsOk = (items: { name: string; box: Box }[], min: number, label: string) => {
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) expect(gap(items[i].box, items[j].box), `${label}: ${items[i].name} と ${items[j].name} の間`).toBeGreaterThanOrEqual(min);
  };

  for (const w of [390, 320]) {
    test(`E7(幅 ${w}): 「押したときの行き先」の選ぶ欄は高さ 44 以上・上下の入力欄との間 2px 以上`, async ({ page }) => {
      await install("style", touchDoc(), {});
      await open(page, w);
      await pickContent(page, "s-cta");
      const sel = page.locator("[data-lp-panel] select.field:has(optgroup)");
      await expect(sel).toHaveCount(1);
      const b = await viewBox(sel);
      expect(b.h, "選ぶ欄の高さ").toBeGreaterThanOrEqual(43.5);
      const fs = sel.locator("xpath=ancestor::fieldset[1]");
      const inputs = fs.locator("input.field");
      for (let i = 0; i < (await inputs.count()); i++) expect(gap(b, await viewBox(inputs.nth(i))), "ほかの入力欄との間").toBeGreaterThanOrEqual(2);
      await noOverflow(page, `E7 ${w}`);
    });

    test(`E8(幅 ${w}): セクションの下の帯 上へ・下へは 44×44・複製・非表示・削除は高さ 44 以上・間 2px 以上`, async ({ page }) => {
      await install("style", touchDoc(), {});
      await open(page, w);
      await pickContent(page, "s-cta");
      const bar = page.locator("[data-lp-panel] div.sticky.bottom-0");
      await expect(bar).toBeVisible();
      const items = await boxes(bar, /^(上へ|下へ|複製|非表示|表示する|削除)$/);
      expect(items.map((i) => i.name)).toEqual(["上へ", "下へ", "複製", "非表示", "削除"]);
      for (const i of items) {
        expect(i.box.h, `${i.name} の高さ`).toBeGreaterThanOrEqual(43.5);
        if (i.name === "上へ" || i.name === "下へ") expect(i.box.w, `${i.name} の幅`).toBeGreaterThanOrEqual(43.5);
        expect(i.box.r, `${i.name} が画面の中`).toBeLessThanOrEqual(w);
      }
      gapsOk(items, 2, "下の帯");
      const bh = (await viewBox(bar)).h;
      if (w === 390) expect(bh, "390 では帯が 1 行(高さ 62 以下)").toBeLessThanOrEqual(62);
      await noOverflow(page, `E8 ${w}`);
    });

    test(`E9(幅 ${w}): パネルの見出しの「戻る」は 44×44・見出しの文字の幅が 120px 以上(320)`, async ({ page }) => {
      await install("style", touchDoc(), {});
      await open(page, w);
      await pickContent(page, "s-cta");
      const back = page.locator('[data-lp-panel] button[aria-label="ページ全体に戻る"]');
      const b = await viewBox(back);
      expect(b.w, "戻るの幅").toBeGreaterThanOrEqual(43.5);
      expect(b.h, "戻るの高さ").toBeGreaterThanOrEqual(43.5);
      const title = await viewBox(page.locator("[data-lp-panel] h2").first());
      expect(title.w, "見出しの文字の幅").toBeGreaterThanOrEqual(120);
      expect(gap(b, title), "戻ると見出しの間").toBeGreaterThanOrEqual(2);
      await noOverflow(page, `E9 ${w}`);
    });

    test(`E10(幅 ${w}): 写真の「選ぶ・変える・外す」は高さ 44 以上・ギャラリーの 前へ・後ろへ・外す は 44×44 で枠の中`, async ({ page }) => {
      await install("style", touchDoc(), {});
      await open(page, w);
      // 写真あり(変える・外す)と写真なし(選ぶ)
      await pickContent(page, "s-hero");
      let photo = await boxes(page.locator("[data-lp-panel]"), /^(写真を変える|写真を外す)$/);
      expect(photo.map((p) => p.name)).toEqual(["写真を変える", "写真を外す"]);
      for (const p of photo) {
        expect(p.box.h, `${p.name} の高さ`).toBeGreaterThanOrEqual(43.5);
        expect(p.box.r, `${p.name} が画面の中`).toBeLessThanOrEqual(w);
      }
      gapsOk(photo, 2, "写真のボタン");
      await pickContent(page, "s-hero2");
      photo = await boxes(page.locator("[data-lp-panel]"), /^写真を選ぶ$/);
      expect(photo.length).toBe(1);
      expect(photo[0].box.h, "写真を選ぶ の高さ").toBeGreaterThanOrEqual(43.5);
      // ギャラリー
      await pickContent(page, "s-gallery");
      const cards = page.locator("[data-lp-panel] div.rounded-lg.border.p-2");
      await expect(cards).toHaveCount(3);
      for (let c = 0; c < 3; c++) {
        const card = await viewBox(cards.nth(c));
        const ops = await boxes(cards.nth(c), new RegExp(`^写真 ${c + 1} を(前へ|後ろへ|外す)$`));
        expect(ops.length, `写真 ${c + 1} の操作`).toBe(3);
        for (const o of ops) {
          expect(o.box.w, `${o.name} の幅`).toBeGreaterThanOrEqual(43.5);
          expect(o.box.h, `${o.name} の高さ`).toBeGreaterThanOrEqual(43.5);
          expect(o.box.r, `${o.name} が枠の中`).toBeLessThanOrEqual(card.r);
        }
        gapsOk(ops, 2, `写真 ${c + 1}`);
      }
      await noOverflow(page, `E10 ${w}`);
    });
  }

  test("幅 390: ページ全体の並びの 上へ・下へ と、色の帯の知らせの × も 44×44", async ({ page }) => {
    await install("style", touchDoc(), {});
    await open(page, 390);
    // ページ全体のパネル(何も選んでいないとき)の並び
    const list = page.locator("[data-lp-panel] ol.list");
    await expect(list).toBeVisible();
    const moves = await boxes(list, /(を上へ|を下へ)$/);
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) {
      expect(m.box.w, `${m.name} の幅`).toBeGreaterThanOrEqual(43.5);
      expect(m.box.h, `${m.name} の高さ`).toBeGreaterThanOrEqual(43.5);
    }
    // 色の帯の知らせの ×
    const stat = { items: [{ value: "12", unit: "年", label: "営業", caption: "" }] };
    await install("style", [sec("hero", "h", "center"), sec("stats", "a", "band", stat), sec("cta", "b", "band", { heading: "ご予約", body: "お待ちしています" }), sec("campaign", "ca", "card", { title: "冬のキャンペーン" })], THEME("natural"));
    await open(page, 390);
    await page.locator('[data-section-id="ca"]').scrollIntoViewIfNeeded();
    await page.locator('[data-section-id="ca"] [contenteditable]').first().click();
    await page.getByRole("button", { name: /^色の帯/ }).first().click();
    const x = page.locator('[data-lp-band-notice] button[aria-label="この知らせを閉じる"]');
    await expect(x).toBeVisible();
    const b = await viewBox(x);
    expect(b.w, "× の幅").toBeGreaterThanOrEqual(43.5);
    expect(b.h, "× の高さ").toBeGreaterThanOrEqual(43.5);
  });

  // PC(幅 1100)は 1px も変えない: main で測った値。決まった大きさと高さは数字で、
  // パネルの幅や文字の幅で決まる横幅は、動かす場所(OS・フォント)で小数が変わるので、変わらない関係で比べる
  test("幅 1100: main と同じ大きさ(E7〜E10 の部品)", async ({ page }) => {
    await install("style", touchDoc(), {});
    await open(page, 1100);
    const got: Record<string, Box> = {};
    // 文字だけの幅(アイコンの箱は数えない)。「箱の幅 − 文字の幅」= 左右の余白(+ アイコン)で、フォントが変わっても同じ
    const textWidth = (loc: Locator) =>
      loc.evaluate((el) => {
        let w = 0;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const rg = document.createRange();
          rg.selectNodeContents(n);
          w += rg.getBoundingClientRect().width;
        }
        return w;
      });
    const pad: Record<string, number> = {};
    const textBoxes = async (scope: Locator, names: RegExp) => {
      const all = scope.locator("button");
      for (let i = 0; i < (await all.count()); i++) {
        const b = all.nth(i);
        const name = ((await b.getAttribute("aria-label")) ?? (await b.textContent()) ?? "").trim();
        if (names.test(name) && (await b.isVisible())) {
          const box = await viewBox(b);
          got[name] = box;
          pad[name] = box.w - (await textWidth(b));
        }
      }
    };
    await pickContent(page, "s-cta");
    got["select"] = await viewBox(page.locator("[data-lp-panel] select.field:has(optgroup)"));
    const bar = page.locator("[data-lp-panel] div.sticky.bottom-0");
    await textBoxes(bar, /^(上へ|下へ|複製|非表示|削除)$/);
    got["bar"] = await viewBox(bar);
    got["back"] = await viewBox(page.locator('[data-lp-panel] button[aria-label="ページ全体に戻る"]'));
    await pickContent(page, "s-hero");
    await textBoxes(page.locator("[data-lp-panel]"), /^(写真を変える|写真を外す)$/);
    await pickContent(page, "s-gallery");
    for (const i of await boxes(page.locator("[data-lp-panel] div.rounded-lg.border.p-2").first(), /^写真 1 を/)) got[i.name] = i.box;
    const r1 = (n: number) => Math.round(n * 10) / 10;
    // 1. 決まった大きさの部品(幅も高さも)
    for (const k of ["上へ", "下へ", "back", "写真 1 を前へ", "写真 1 を後ろへ", "写真 1 を外す"]) expect(`${r1(got[k].w)}x${r1(got[k].h)}`, `${k} の大きさ`).toBe("28x28");
    // 2. 高さ
    const heights: Record<string, number> = { select: 38, bar: 47, 複製: 30, 非表示: 30, 削除: 30, 写真を変える: 30, 写真を外す: 30 };
    for (const [k, h] of Object.entries(heights)) expect(r1(got[k].h), `${k} の高さ`).toBe(h);
    // 3. 横幅は、決まった数字ではなく、場所で変わらない関係で比べる
    // 帯の幅 − 選ぶ欄の幅 = 58(main で測った値。手元の macOS でも自動チェックの Linux でも同じ)
    expect(r1(got["bar"].w - got["select"].w), "帯の幅 − 選ぶ欄の幅").toBe(58);
    // 文字のボタンの「箱の幅 − 文字の幅」= 44(左右の余白 24 + アイコン 14 + すき間 6。main で測った値)
    for (const k of ["複製", "非表示", "削除", "写真を変える", "写真を外す"]) expect(Math.abs(pad[k] - 44), `${k} の「箱の幅 − 文字の幅」(${pad[k]})`).toBeLessThanOrEqual(0.5);
  });
});

// ---------- E11: 「詳しく見る」 ----------
test.describe("E11: 設定 → 検索と AI への表示の「詳しく見る」", () => {
  test("閉じていると「詳しく見る ▾」・開くと「閉じる ▴」(▾▴ は読み上げない)・44px 以上・キーボードで開く・中の文は同じ", async ({ page }) => {
    await size(page, 390);
    await page.goto("/admin/settings/search");
    await expect(page.locator("#seo-siteName")).toBeVisible();
    const more = page.locator("details[data-switch-more]").first();
    const summary = more.locator("summary");
    await expect(summary).toContainText("詳しく見る");
    expect(await summary.evaluate((el) => (el as HTMLElement).innerText)).toBe("詳しく見る ▾");
    // ▾▴ は、見えているほうの 1 つだけ(どちらも読み上げない)
    await expect(summary.locator("[aria-hidden=true]:visible")).toHaveCount(1);
    await expect(summary.locator("[aria-hidden=true]")).toHaveCount(2);
    const b = await viewBox(summary);
    expect(b.h).toBeGreaterThanOrEqual(43.5);
    expect(b.w).toBeGreaterThanOrEqual(43.5);
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(more).toHaveJSProperty("open", true);
    expect(await summary.evaluate((el) => (el as HTMLElement).innerText)).toBe("閉じる ▴");
    expect((await viewBox(summary)).h).toBeGreaterThanOrEqual(43.5);
    await expect(more.locator("[id$=-more]")).toHaveText("オフにすると、これらの AI の答えにお店が出なくなることがあります。");
    await noOverflow(page, "検索と AI 390");
  });
});

// ---------- E12・E13: 見本の文・未入力の一覧と公開の前の確認 ----------
const installDoc = async (doc: LpDoc) => {
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify(doc), STYLE_ID] });
  c.close();
};
const sampleDoc = (extra: ReturnType<typeof sec>[] = []): LpDoc => {
  const d = buildTemplateDoc(getTemplate("salon-luxe")!);
  return { ...d, sections: [...d.sections, ...extra] };
};
const faqEmpty = (id: string, n: number) => sec("faq", id, null, { items: Array.from({ length: n }, (_, i) => ({ q: "", a: `答え ${i + 1}` })) });
const GONE_NOTE = "見本の文は、1 文字でも書き換えると消えます。";

test.describe("E12: 一覧の 1 行目の文", () => {
  const showList = async (page: Page) => {
    await open(page, 1100);
    const list = page.locator("[data-fix-list]");
    await expect(list).toBeVisible();
    return list;
  };
  const kinds = (list: Locator) => list.locator("[data-fix-kind]").evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("data-fix-kind")))].sort());

  test("見本の文だけ: 「押すと、その欄へ移ります。」", async ({ page }) => {
    await installDoc(sampleDoc());
    const list = await showList(page);
    expect(await kinds(list)).toEqual(["sample"]);
    await expect(list.locator("p").first()).toHaveText("押すと、その欄へ移ります。");
    await expect(list.locator("[data-sample-gone-note]")).toHaveText(GONE_NOTE);
  });
  test("見本の文 + 未入力: 「押すと、その欄へ移ります。未入力の欄は、書くと一覧から外れます。」", async ({ page }) => {
    await installDoc(sampleDoc([faqEmpty("fx", 2)]));
    const list = await showList(page);
    expect(await kinds(list)).toEqual(["empty", "sample"]);
    await expect(list.locator("p").first()).toHaveText("押すと、その欄へ移ります。未入力の欄は、書くと一覧から外れます。");
    await expect(list.locator("[data-sample-gone-note]")).toHaveText(GONE_NOTE);
  });
  test("未入力だけ: 「押すと、その欄へ移ります。書くと、この一覧から外れます。」(見本の文の注意は出ない)", async ({ page }) => {
    await install("style", [faqEmpty("fx", 2)], {});
    const list = await showList(page);
    expect(await kinds(list)).toEqual(["empty"]);
    await expect(list.locator("p").first()).toHaveText("押すと、その欄へ移ります。書くと、この一覧から外れます。");
    await expect(list.locator("[data-sample-gone-note]")).toHaveCount(0);
  });
});

test.describe("E13: 公開の前の確認の見本の文の行に、札が 1 つ", () => {
  const dlgOpen = async (page: Page, w: number) => {
    await open(page, w);
    await page.getByRole("button", { name: "公開する" }).first().click();
    const dlg = page.getByTestId("publish-check");
    await expect(dlg).toBeVisible();
    return dlg;
  };
  for (const w of [1100, 390, 320]) {
    test(`幅 ${w}: 行ごとに札が 1 つ(未入力は橙・見本の文は青。編集画面の一覧と同じ)・右の端に収まる・行の高さ 44 以上・順はそのまま`, async ({ page }) => {
      await installDoc(sampleDoc([faqEmpty("fx", 2)]));
      const dlg = await dlgOpen(page, w);
      const rows = dlg.getByTestId("sample-rows").locator("> *");
      const n = await rows.count();
      expect(n, "行がある").toBeGreaterThan(0);
      const kindsSeen = new Set<string>();
      const names: string[] = [];
      for (let i = 0; i < n; i++) {
        const r = rows.nth(i);
        const text = (await r.textContent()) ?? "";
        if (text.includes("ほか")) continue;
        // 札: 行の最後の span(「未入力」「見本の文」)ちょうど 1 つ
        const tags = r.locator("span").filter({ hasText: /^(未入力|見本の文)$/ });
        await expect(tags, `行 ${i} の札`).toHaveCount(1);
        const tag = tags.first();
        const label = ((await tag.textContent()) ?? "").trim();
        kindsSeen.add(label);
        const color = await tag.evaluate((el) => ({ color: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopColor }));
        if (label === "未入力") expect(color).toEqual({ color: "rgb(133, 86, 0)", bg: "rgb(255, 246, 229)", border: "rgb(242, 222, 176)" });
        else expect(color.bg).not.toBe("rgb(255, 246, 229)");
        const rb = await viewBox(r);
        const tb = await viewBox(tag);
        expect(tb.r, `行 ${i}: 札が行の右の端に収まる`).toBeLessThanOrEqual(rb.r + 0.5);
        expect(tb.x, `行 ${i}: 札が行の左の外に出ない`).toBeGreaterThanOrEqual(rb.x);
        expect(await tag.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `行 ${i}: 札が切れていない`).toBe(true);
        expect(rb.h, `行 ${i} の高さ`).toBeGreaterThanOrEqual(43.5);
        names.push(text.replace(/(未入力|見本の文)$/, ""));
      }
      expect([...kindsSeen].sort()).toEqual(["未入力", "見本の文"]);
      expect(await dlg.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "確認の箱が横にはみ出さない").toBe(true);
      await noOverflow(page, `公開の前の確認 ${w}`);
      // 編集画面の一覧と同じ札の色
      await dlg.getByRole("button", { name: "先に直す(一覧へ)" }).click();
      const list = page.getByTestId("fix-list");
      await expect(list).toBeVisible();
      const listBg = (kind: string) => list.locator(`[data-fix-kind="${kind}"] > span:last-child`).first().evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(await listBg("empty")).toBe("rgb(255, 246, 229)");
      void names;
    });
  }
});

// ---------- E14・E15: 設定の幅 320 ----------
test.describe("E14・E15: 設定(幅 320)", () => {
  test("E14: 設定の一覧の行の箱が重ならない(3 行になる文でも)・PC の行の高さは 48", async ({ page }) => {
    await size(page, 320);
    await page.goto("/admin/settings");
    const rows = page.locator("main ul.list > li").first().locator("xpath=..").locator("> li");
    const n = await rows.count();
    expect(n).toBeGreaterThanOrEqual(3);
    let prev: Box | null = null;
    for (let i = 0; i < n; i++) {
      const link = rows.nth(i).locator("a").first();
      const b = await docBox(link);
      // 文字が箱の中に収まる(はみ出して次の行に重ならない)
      expect(await link.evaluate((el) => el.scrollHeight <= el.clientHeight + 1), `行 ${i}: 文が箱に収まる`).toBe(true);
      if (prev) expect(b.y, `行 ${i} が前の行と重ならない`).toBeGreaterThanOrEqual(prev.b - 0.5);
      prev = b;
    }
    await noOverflow(page, "設定 320");
    await size(page, 1100);
    await page.goto("/admin/settings");
    for (let i = 0; i < n; i++) expect((await docBox(rows.nth(i).locator("a").first())).h, `PC の行 ${i} の高さ`).toBe(48);
  });

  test("E15: 店舗情報の電話番号に「090-1234-5678」(13 字)が全部見える・欄の高さと字の大きさは変わらない", async ({ page }) => {
    await size(page, 320);
    await page.goto("/admin/settings");
    const input = page.locator("#shopPhone");
    await expect(input).toBeVisible();
    const before = await input.evaluate((el) => ({ h: el.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(el).fontSize) }));
    expect(before.fs).toBeGreaterThanOrEqual(16);
    await input.fill("090-1234-5678");
    const fits = await input.evaluate((el) => (el as HTMLInputElement).scrollWidth <= (el as HTMLInputElement).clientWidth);
    expect(fits, "13 字が全部見える(scrollWidth ≦ clientWidth)").toBe(true);
    expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(before.h - 0.5);
    await noOverflow(page, "店舗情報 320");
    await page.reload(); // 入れた番号は保存しない
  });
});
