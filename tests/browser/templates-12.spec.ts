// 見本 12 件(P8。サロン 4・看板屋 4・飲食 4)を、本物の Chromium で確かめる:
//  ・選ぶ画面: 業種の絞り込み(すべて 12・サロン 4・看板屋 4・飲食 4)。幅 390・768・1100 で、12 枚のカードが崩れない(横にはみ出さない・重ならない・サムネイルが描かれる)
//  ・12 件それぞれ: 見本から作る → 編集画面 → プレビュー → 公開ページ。幅 320・390・768・1100 で、横にはみ出さない・コンソールのエラー 0・文字の対比 4.5 以上・触る場所は 44px 以上(全部の幅・フッターも数える。お店の情報が入った状態)
//  ・看板屋の見本の「施工事例」の絞り込み(業種・看板の種類)が、公開ページで動く
//  ・「大きく見る」が、新しいスタイルの見た目で出る
// このテストは、ページを作る・公開するので、終わりに、作ったページと設定を元に戻す(finally)。
// 画像(P8_SHOTS にフォルダーを渡すと、見本 12 件 × 幅 390・1100 の公開ページ全体、選ぶ画面、「大きく見る」、施工事例の絞り込みの前後を書き出す。PR の確認用。ふだんは何も書かない)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { contrast } from "@/lp/core/color";
import { LP_TEMPLATES } from "@/lp/templates";
import { expect, openDb, test } from "./fixtures";
import { FREEZE } from "./industry-docs";

const SHOTS = process.env.P8_SHOTS ?? "";
const shot = async (page: Page, name: string, fullPage = true) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, name), fullPage });
};
const SLUG = (id: string) => `p8t-${id}`;
const WIDTHS = [320, 390, 768, 1100] as const;

/** 写真が無いと、公開ページに何も出さない種類(見本は、写真なしで作るので、数えない。予約・電話・地図は、お店の情報を入れて確かめるので出る) */
const NEEDS_DATA = new Set(["gallery"]);
const INDUSTRY_COUNT = { salon: 4, sign: 4, restaurant: 4 } as const;
/** セクション。ページ間のナビがあるサイトでは <main>(display: contents)の中に並ぶので、両方を見る(他のテストが作ったページの有無に左右されない) */
const SECTIONS = "[data-lp-root] > section, [data-lp-root] > main > section";
const IDS = ["salon-luxe", "salon-natural", "salon-airy", "salon-pop", "sign-local", "sign-catalog", "sign-brand", "sign-sales", "restaurant-wa", "restaurant-greige", "restaurant-mono", "restaurant-street"];

/**
 * 設定(settings テーブル)と、このテストで作ったページ(URL 名 p8t- で始まる)を、元に戻す。
 * 順番が大事: 先に設定を控え、そのあとでページを片づける。片づけは設定に触れない。設定の戻しは、行が途中で消えていても(upsert)、元から無かったときは(delete)、元の状態にする。
 */
type Saved = { had: boolean; value: string | null };
const KEYS = ["lp", "shop"] as const;
const baseline: Record<(typeof KEYS)[number], Saved> = { lp: { had: false, value: null }, shop: { had: false, value: null } };
async function readSetting(key: string): Promise<Saved> {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
    return r.rows.length ? { had: true, value: String(r.rows[0].value) } : { had: false, value: null };
  } finally {
    c.close();
  }
}
async function restoreSetting(key: string, saved: Saved) {
  const c = await openDb();
  try {
    if (saved.had) await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, saved.value] });
    else await c.execute({ sql: "delete from settings where key = ?", args: [key] });
  } finally {
    c.close();
  }
}
async function snapshotSettings() {
  for (const k of KEYS) baseline[k] = await readSetting(k);
}
async function restoreSettings() {
  for (const k of KEYS) await restoreSetting(k, baseline[k]);
  for (const k of KEYS) expect(await readSetting(k), `設定 ${k} が、始める前と同じに戻っている`).toEqual(baseline[k]);
}
async function cleanupPages() {
  const c = await openDb();
  try {
    const rows = await c.execute("select id from lp_pages where slug like 'p8t-%'");
    for (const row of rows.rows) {
      await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [row.id as number] });
      await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [row.id as number] });
      await c.execute({ sql: "delete from lp_pages where id = ?", args: [row.id as number] });
    }
  } finally {
    c.close();
  }
}
/** お店の情報(店名・電話・住所)と予約の行き先を入れる。公開ページに、予約ボタン・電話・住所・地図のリンクが出る(お店が実際に使う状態)。戻すのは restoreSettings */
async function useShopInfo() {
  const c = await openDb();
  try {
    for (const [key, patch] of [
      ["shop", { shopName: "テスト店", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" }],
      ["lp", { bookingUrl: "https://example.com/reserve" }],
    ] as const) {
      const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
      const value = JSON.stringify({ ...(r.rows.length ? (JSON.parse(String(r.rows[0].value)) as object) : {}), ...patch });
      await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, value] });
    }
  } finally {
    c.close();
  }
}
test.beforeAll(async () => {
  await snapshotSettings(); // 先に設定を控える(片づけで設定を消さない)
  await cleanupPages(); // 前の実行の残りのページがあれば、片づける
});
test.afterAll(async () => {
  await cleanupPages();
  await restoreSettings();
});

test.describe("設定の控えと戻し(このテスト自身の確かめ)", () => {
  for (const present of [true, false]) {
    test(`設定 lp の行が${present ? "ある" : "ない"}状態から: 控える → 片づけ → 変える → 戻す で、元と同じ`, async () => {
      try {
        if (present) await restoreSetting("lp", { had: true, value: baseline.lp.value ?? JSON.stringify({ enabled: true }) });
        else await restoreSetting("lp", { had: false, value: null });
        const before = await readSetting("lp");
        expect(before.had).toBe(present);
        await cleanupPages(); // 片づけは、設定に触れない
        expect(await readSetting("lp")).toEqual(before);
        // 途中で行が消えた(ある場合)・知らない行が増えた(ない場合)あとでも、戻せる
        if (before.had) await restoreSetting("lp", { had: false, value: null });
        else await restoreSetting("lp", { had: true, value: JSON.stringify({ stray: true }) });
        expect(await readSetting("lp")).not.toEqual(before);
        await restoreSetting("lp", before);
        expect(await readSetting("lp")).toEqual(before);
      } finally {
        await restoreSetting("lp", baseline.lp);
      }
    });
  }
});

/** コンソールのエラー・未処理の例外を集める(読み込めなかった外部リソースの通知は数えない。外への通信は別の仕組みで 0 件を確かめている) */
function watch(page: Page) {
  const found: string[] = [];
  page.on("pageerror", (e) => found.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (m.text().startsWith("Failed to load resource")) return;
    found.push(`console.error: ${m.text()}`);
  });
  return found;
}

const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("選ぶ画面: 業種の絞り込みと、12 枚のカード", () => {
  const chip = (page: Page, id: string) => page.locator("label", { has: page.locator(`input[name=industry][value=${id}]`) });

  test("すべて 12・サロン 4・看板屋 4・飲食 4(チップの数字と、並ぶカードの数)", async ({ page }) => {
    await page.goto("/admin/lp/new?industry=all");
    const list = page.getByTestId("template-list");
    await expect(list).toHaveAttribute("data-count", "12");
    await expect(chip(page, "all")).toContainText("12");
    for (const [id, n] of Object.entries(INDUSTRY_COUNT)) {
      await expect(chip(page, id)).toContainText(String(n));
      await chip(page, id).click();
      await expect(list).toHaveAttribute("data-count", String(n));
      await expect(page.locator('input[name=template]')).toHaveCount(n);
    }
    await expect(chip(page, "sign")).toContainText("看板屋");
    await chip(page, "all").click();
    await expect(list).toHaveAttribute("data-count", "12");
    await expect(page.locator("input[name=template]")).toHaveCount(12);
    // 見本は、業種の順(サロン → 看板屋 → 飲食)・業種の中は表 A の順
    await expect(page.locator("input[name=template]")).toHaveCount(IDS.length);
    expect(await page.locator("input[name=template]").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual(IDS);
  });

  for (const width of [390, 768, 1100]) {
    for (const filter of ["all", "sign"]) {
      test(`幅 ${width}・${filter === "all" ? "すべて" : "看板屋"}: カードが崩れない(はみ出さない・重ならない・サムネイルが描かれる)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/admin/lp/new?industry=${filter}`);
        const n = filter === "all" ? 12 : 4;
        await expect(page.getByTestId("template-list")).toHaveAttribute("data-count", String(n));
        const cards = page.locator("li:has(> label input[name=template])");
        await expect(cards).toHaveCount(n);
        // 全部のカードを順に画面へ出して、サムネイル(近くに来たら描く)が描かれるのを待つ
        for (let i = 0; i < n; i++) {
          await cards.nth(i).scrollIntoViewIfNeeded();
          await expect(cards.nth(i).locator("[data-thumb]")).toHaveAttribute("data-thumb", "ready");
          await expect(cards.nth(i).locator("[data-thumb] [data-lp-root]")).toBeVisible();
        }
        expect(await overflowX(page)).toBeLessThanOrEqual(0);
        const boxes = await cards.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }));
        for (const [i, b] of boxes.entries()) {
          expect(b.x, `${i} の左端`).toBeGreaterThanOrEqual(-0.5);
          expect(b.x + b.width, `${i} の右端`).toBeLessThanOrEqual(width + 0.5);
          for (const [j, o] of boxes.entries()) {
            if (j <= i) continue;
            const apart = b.x + b.width <= o.x + 0.5 || o.x + o.width <= b.x + 0.5 || b.y + b.height <= o.y + 0.5 || o.y + o.height <= b.y + 0.5;
            expect(apart, `カード ${i} と ${j} が重なっている`).toBe(true);
          }
        }
        // 名前・一言・色の丸が、どのカードにも出ている(はみ出した文字は、省略の「…」で切れる。高さは揃う)
        const labels = IDS.map((id) => LP_TEMPLATES.find((x) => x.id === id)!).filter((x) => filter === "all" || x.industry === filter).map((x) => x.label);
        for (const [i, label] of labels.entries()) await expect(cards.nth(i)).toContainText(label);
        await page.evaluate(() => window.scrollTo(0, 0));
        await shot(page, `picker-${filter}-${width}.png`);
      });
    }
  }

  test("「大きく見る」: 新しいスタイルの見た目(data-lp-style)で、全体が出る", async ({ page }) => {
    for (const [id, label] of [["sign-local", "地域の職人"], ["restaurant-wa", "和モダン"]] as const) {
      await page.setViewportSize({ width: 1100, height: 900 });
      await page.goto(`/admin/lp/new?industry=all&template=${id}`);
      await page.getByRole("button", { name: new RegExp(`^${label}.*を大きく見る$`) }).click();
      const body = page.getByTestId("preview-body");
      await expect(body.locator("[data-lp-style]")).toHaveCount(1);
      await expect(body.locator(SECTIONS).first()).toBeVisible();
      expect(await body.locator(SECTIONS).count()).toBeGreaterThanOrEqual(8);
      await shot(page, `${id}-large-1100.png`, false);
      await page.getByRole("button", { name: "閉じる" }).click();
      await expect(body).toBeHidden();
    }
  });
});

type Pair = { color: string; bg: string; text: string };
/** 画面に見える文字の、色と背景色の組(背景が画像・グラデーションのところは、判定できないので数えない) */
async function textPairs(page: Page): Promise<{ pairs: Pair[]; checked: number; skipped: number }> {
  return page.evaluate(() => {
    const parse = (s: string) => {
      const cm = s.match(/^color\(srgb ([^)]+)\)/); // color-mix() の計算結果
      if (cm) {
        const q = cm[1].split(/[ /]+/).filter(Boolean).map(Number);
        return { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: q.length > 3 ? q[3] : 1 };
      }
      const m = s.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const over = (top: { r: number; g: number; b: number; a: number }, base: { r: number; g: number; b: number }) => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a) });
    const hex = (c: { r: number; g: number; b: number }) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    const seen = new Map<string, Pair>();
    let skipped = 0;
    let checked = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? "").trim();
      const el = n.parentElement;
      if (!text || !el || el.closest("script,style,noscript,[hidden],[aria-hidden=true]")) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width < 1 || r.height < 1 || cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
      // 背景: 親をたどって、色を重ねる。画像・グラデーションがあれば判定できない
      const layers: { r: number; g: number; b: number; a: number }[] = [];
      let imageBg = false;
      let opacity = 1;
      for (let e: Element | null = el; e; e = e.parentElement) {
        const s = getComputedStyle(e);
        opacity *= Number(s.opacity);
        if (s.backgroundImage !== "none") {
          imageBg = true;
          break;
        }
        const c = parse(s.backgroundColor);
        if (c && c.a > 0) {
          layers.push(c);
          if (c.a >= 1) break;
        }
        // ヘッダーの地は、::before で描かれる(帯・浮き型)。ここから上の背景は、ヘッダーの地の下になる
        if (e.classList.contains("lp-header")) {
          const b = getComputedStyle(e, "::before");
          if (b.backgroundImage !== "none") {
            imageBg = true;
            break;
          }
          const bc = parse(b.backgroundColor);
          if (bc && bc.a > 0) layers.push(bc);
        }
      }
      if (imageBg) {
        skipped++;
        continue;
      }
      let bg = { r: 255, g: 255, b: 255 };
      for (const l of layers.reverse()) bg = over(l, bg);
      const fg = parse(cs.color);
      if (!fg) continue;
      checked++;
      const fgc = over({ ...fg, a: fg.a * opacity }, bg);
      const key = `${hex(fgc)}|${hex(bg)}`;
      if (!seen.has(key)) seen.set(key, { color: hex(fgc), bg: hex(bg), text: text.slice(0, 24) });
    }
    return { pairs: [...seen.values()], checked, skipped };
  });
}

/**
 * 触る場所(押せるもの)で、44px に満たないもの。QA の数え方と同じ: ページ間のナビのフッターも数える。
 * 数えないのは、見えないものと、文の途中のリンク(inline で、親の文字が自分の文字だけではないもの)だけ。ひとつで置かれたリンク(表の電話など)は数える
 */
async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a[href], button, summary, input:not([type=hidden]), select, textarea, label")]
      .filter((e) => {
        const cs = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        if (cs.display === "none" || cs.visibility === "hidden" || r.width < 2 || r.height < 2) return false;
        if (e.closest("[hidden],[aria-hidden=true],next-route-announcer,.lp-skip")) return false;
        if (e.tagName === "INPUT" && (cs.opacity === "0" || r.width <= 2)) return false; // 札の入力(見えない本体)
        if (cs.display === "inline" && e.parentElement && (e.parentElement.textContent ?? "").trim() !== (e.textContent ?? "").trim()) return false; // 文の途中のリンク
        return Math.round(Math.min(r.width, r.height)) < 44; // 小数点以下の誤差(43.6 など)は丸める
      })
      .map((e) => {
        const r = e.getBoundingClientRect();
        const where = e.closest("[data-lp-footer]") ? "footer" : e.closest(".lp-header") ? "header" : "section";
        return `${where} ${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]} "${(e.textContent ?? "").trim().slice(0, 16) || e.getAttribute("aria-label")}" ${Math.round(r.width)}x${Math.round(r.height)}`;
      }),
  );
}

// 12 件は、お店の情報(店名・電話・住所・予約の行き先)が入った状態で確かめる(お店が実際に使う状態。予約ボタン・電話・住所・地図のリンクが出る)
test.describe("見本 12 件", () => {
  test.beforeAll(useShopInfo);
  test.afterAll(restoreSettings);

  for (const t of LP_TEMPLATES) {
    test(`${t.id}: 見本から作る → プレビュー → 公開ページ(幅 ${WIDTHS.join("・")})`, async ({ page }) => {
      const found = watch(page);
      const slug = SLUG(t.id);
      // 1. 選ぶ画面で、この見本を選んで作る(ホームにしない・サイトの業種は変えない)
      await page.setViewportSize({ width: 1100, height: 900 });
      await page.goto(`/admin/lp/new?industry=all&template=${t.id}`);
      await expect(page.locator(`input[name=template][value=${t.id}]`)).toBeChecked();
      await page.getByRole("button", { name: "これで作る" }).last().click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("ページの名前").fill(`見本 ${t.id}`);
      await dialog.getByLabel("URL 名").fill(slug);
      for (const box of await dialog.locator("input[type=checkbox]").all()) if (await box.isChecked()) await box.uncheck();
      await dialog.getByRole("button", { name: "作成して編集を始める" }).click();
      await page.waitForURL(/\/admin\/lp-editor\/\d+/);
      const id = Number(page.url().match(/lp-editor\/(\d+)/)![1]);
      await expect(page.locator("[data-lp-canvas]")).toBeVisible();

      // 2. プレビュー → 公開ページ(下書きをそのまま公開する)
      const c = await openDb();
      await c.execute({ sql: "update lp_pages set published = draft, published_at = ? where id = ?", args: [new Date().toISOString(), id] });
      c.close();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        for (const url of [`/admin/lp-preview/${id}`, `/${slug}`]) {
          await page.goto(url);
          await expect(page.locator(SECTIONS).first()).toBeVisible();
          await expect(page.locator("[data-lp-style]")).toHaveCount(1);
          await expect(page.locator("next-route-announcer")).toBeAttached(); // hydration が終わるまで
          await expect(page.locator(SECTIONS), "セクションの数").toHaveCount(t.sections.filter((x) => !NEEDS_DATA.has(x.type)).length);
          const where = `${t.id} ${url.startsWith("/admin") ? "プレビュー" : "公開"} 幅 ${width}`;
          expect(await overflowX(page), `${where}: 横にはみ出さない`).toBeLessThanOrEqual(0);
          if (!url.startsWith("/admin")) {
            // 出現の動き(スクロールで現れる)を止めて、全部の文字が見える状態で測る・撮る
            await page.addStyleTag({ content: FREEZE });
            // 文字の対比 4.5 以上
            const { pairs, checked, skipped } = await textPairs(page);
            expect(checked, `${where}: 判定した文字の数(背景が画像・グラデーションで判定できなかった: ${skipped})`).toBeGreaterThan(30);
            const low = pairs.map((p) => ({ ...p, ratio: contrast(p.color, p.bg) })).filter((p) => p.ratio < 4.5);
            expect(low.map((p) => `${p.text} ${p.color} on ${p.bg} = ${p.ratio.toFixed(2)}`), `${where}: 文字の対比 4.5 以上`).toEqual([]);
            // 触る場所は 44px 以上(全部の幅・フッターも数える。お店の情報が入っているので、予約ボタン・店名・電話・地図のリンクも対象)
            expect(await smallTargets(page), `${where}: 触る場所は 44px 以上`).toEqual([]);
            // ヘッダーが最初から出ている見本は、最初の英字・見出しがヘッダーに隠れない(スクロール 0 で、ヘッダーの下より下にある)
            await page.evaluate(() => window.scrollTo(0, 0));
            const hidden = await page.evaluate(() => {
              const header = document.querySelector(".lp-header[data-shown]");
              if (!header) return null;
              const bottom = header.getBoundingClientRect().bottom;
              const first = document.querySelector("[data-lp-root] [data-lpm-hero] :is(.lp-eyebrow, h1), [data-lp-root] > section:first-of-type :is(.lp-eyebrow, h1, h2)");
              return first ? { text: (first.textContent ?? "").slice(0, 20), gap: Math.round((first.getBoundingClientRect().top - bottom) * 10) / 10 } : null;
            });
            if (hidden) expect(hidden.gap, `${where}: 最初の文字「${hidden.text}」がヘッダーの下に出る(隠れない)`).toBeGreaterThanOrEqual(0);
            if (width === 390 || width === 1100) await shot(page, `${t.id}-${width}.png`);
          }
        }
      }

      // 3. 看板屋の見本: 施工事例の絞り込み(業種・看板の種類)が、公開ページで動く
      if (t.industry === "sign") {
        await page.setViewportSize({ width: 1100, height: 900 });
        await page.goto(`/${slug}`);
        await expect(page.locator("next-route-announcer")).toBeAttached();
        await page.addStyleTag({ content: FREEZE });
        const works = page.locator("section.lp-ind-works").first();
        await expect(works).toBeVisible();
        const chips = works.locator(".lp-wf label");
        expect(await chips.count(), "軸が 2 つ(業種・看板の種類)で、札が 4 つ以上").toBeGreaterThanOrEqual(4);
        const all = works.locator("input.lp-wf-in[data-f=all]");
        await expect(all).toBeChecked();
        await works.evaluate((e) => e.scrollIntoView({ block: "start" }));
        await page.evaluate(() => window.scrollBy(0, -80));
        await shot(page, `${t.id}-works-before.png`, false);
        const total = await works.locator(".lp-wf-item, .lp-ind-work").count();
        const names = (await chips.allTextContents()).map((s) => s.trim()).filter((s) => s && s !== "すべて" && !s.startsWith("ほかの事例"));
        expect(names.length).toBeGreaterThanOrEqual(4);
        let narrowed = 0;
        for (const name of names) {
          await chips.getByText(name, { exact: true }).first().click();
          const n = await works.locator(".lp-ind-work:visible").count();
          expect(n, `${name} で 1 件以上残る`).toBeGreaterThanOrEqual(1);
          if (n < total) narrowed++;
          if (narrowed === 1 && n < total) await shot(page, `${t.id}-works-after.png`, false);
        }
        expect(narrowed, "絞り込むと件数が減る札がある").toBeGreaterThanOrEqual(2);
        await chips.getByText("すべて", { exact: true }).first().click();
        await expect(all).toBeChecked();
      }
      expect(found, "コンソールのエラー・未処理の例外").toEqual([]);
    });
  }
});
