// メインビジュアルの高さ(P6a。仕様 3.2)を、本物の Chromium で測る:
//  ・次のセクションが、最初の画面に何 px 見えるか。1 つ目の試験の目標(120px 以上)は、この試験が測っている幅 × 高さ(390×844・390×667・1100×720・1920×1080)・
//    ヘッダーあり・なし、写真あり・なし、見本と空のページの初期の内容、店の設定なし、の組み合わせについての目標で、「すべての画面の大きさ・すべての店の設定」の約束ではない
//    (小さな画面や、店名・電話・住所がそろった店の目標は、下の P6b と「店名・電話・住所あり」の試験で別に決めている。決まりは design/design-spec.md 8.3)
//  ・見本 4 つ × 5 スタイルの、ページ全体の高さ(幅 390・1100)
// 測った値は、HERO_MEASURE_OUT(ファイルの名前)があれば JSON で書き出す(PR の表に使う。同じ測り方を、変更前のビルドにも使える)
import { writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { buildTemplateDoc, LP_TEMPLATES } from "@/lp/templates";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { type LpDoc, starterDoc } from "@/lp/core/doc";
import { expect, openDb, resetPage, test } from "./fixtures";
import { PAGE_ID } from "./docs";
import { PIXEL_URL } from "./pixel";
import { restoreSteps, type SavedSetting, takeBaseline, writeSetting } from "./settings-baseline";
import { runAll } from "./teardown";

const VIEWPORTS = [
  { w: 390, h: 844 },
  { w: 390, h: 667 },
  { w: 1100, h: 720 },
  { w: 1920, h: 1080 },
] as const;
const out: Record<string, unknown> = {};
test.afterAll(() => {
  if (process.env.HERO_MEASURE_OUT && Object.keys(out).length) writeFileSync(process.env.HERO_MEASURE_OUT, JSON.stringify(out, null, 1));
});

async function put(doc: LpDoc) {
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify(doc), PAGE_ID.style] });
  c.close();
}
let seq = 0;
const ids = () => `m${++seq}`;
const SAMPLES: { id: string; doc: () => LpDoc }[] = [...LP_TEMPLATES.map((t) => ({ id: t.id, doc: () => buildTemplateDoc(t, ids) })), { id: "default", doc: () => starterDoc(ids) }];

type HeroCase = { id: string; variant: string | null; photo: boolean };
const HERO_CASES: HeroCase[] = [
  { id: "center", variant: null, photo: false },
  { id: "center+photo", variant: null, photo: true },
  { id: "photo-variant+photo", variant: "photo", photo: true },
  { id: "split+photo", variant: "split", photo: true },
];

function withHero(doc: LpDoc, c: HeroCase, header: boolean, style: (typeof LP_STYLE_IDS)[number] = "natural"): LpDoc {
  const d = structuredClone(doc);
  const hero = d.sections.find((s) => s.type === "hero");
  if (hero) {
    if (c.variant) hero.variant = c.variant;
    (hero.props as { image: string | null }).image = c.photo ? PIXEL_URL : null;
  }
  d.header = { ...d.header, enabled: header, show: "always" };
  // 見本はいまは従来方式(スタイルなし)の設定。スタイルのあるページ(新しいページの初期値 = ナチュラル)として測る
  d.theme = { ...d.theme, style, color: { kind: "style" }, font: "style" };
  return d;
}

/** ヒーロー(最初の section)の高さと、次の section が最初の画面に見える高さ(LP の上端を画面の上端とみなす。プレビューの上の帯 48px は除く) */
async function measure(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>("[data-lp-root]")!;
    const top = root.getBoundingClientRect().top;
    const secs = [...root.querySelectorAll<HTMLElement>(":scope > section")];
    const hero = secs[0].getBoundingClientRect();
    const next = secs[1]?.getBoundingClientRect();
    // 公開ページでは LP の上端 = 画面の上端(プレビューの上の帯 48px は無い)。見える高さは、画面の高さ - 次のセクションの上端
    const vh = window.innerHeight;
    const nextTop = next ? next.top - top : null;
    const h1 = secs[0].querySelector("h1")?.getBoundingClientRect();
    return {
      hero: Math.round(hero.height),
      nextTop: nextTop === null ? null : Math.round(nextTop),
      visible: nextTop === null ? null : Math.round(Math.min(next!.height, vh - nextTop)),
      page: Math.round(root.getBoundingClientRect().height),
      h1Top: h1 ? Math.round(h1.top - top) : null,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}

test.describe("メインビジュアルの高さ: 次のセクションが最初の画面に見える高さ", () => {
  test("測定(見本 4 つ + 空のページ × ヒーロー 4 通り × 画面 4 通り × ヘッダーあり・なし)", async ({ page }) => {
    test.setTimeout(420_000);
    const rows: Record<string, { hero: number; nextTop: number | null; visible: number | null; h1Top: number | null }> = {};
    for (const sample of SAMPLES) {
      for (const hc of HERO_CASES) {
        for (const header of [false, true]) {
          await resetPage("style");
          await put(withHero(sample.doc(), hc, header));
          for (const vp of VIEWPORTS) {
            await page.setViewportSize({ width: vp.w, height: vp.h });
            await page.goto(`/admin/lp-preview/${PAGE_ID.style}`);
            await expect(page.locator("[data-lp-root] > section").first()).toBeVisible();
            const m = await measure(page);
            rows[`${sample.id} | ${hc.id} | ${vp.w}x${vp.h} | header:${header ? "on" : "off"}`] = m;
          }
        }
      }
    }
    out.hero = rows;
    if (!process.env.HERO_MEASURE_ONLY) {
      // 目標: すべての組み合わせ(写真の有無・3 つのデザイン案・ヘッダーあり・なし・4 つの画面)で、次のセクションが 120px 以上見える
      for (const [k, v] of Object.entries(rows)) expect(v.visible, k).toBeGreaterThanOrEqual(120);
    }
  });

  test("測定(見本 4 つ × 5 スタイルのページ全体の高さ。幅 390・1100)", async ({ page }) => {
    test.setTimeout(420_000);
    const rows: Record<string, number> = {};
    for (const t of LP_TEMPLATES) {
      for (const style of LP_STYLE_IDS) {
        await resetPage("style");
        const doc = buildTemplateDoc(t, ids);
        doc.theme = { ...doc.theme, style, color: { kind: "style" }, font: "style", density: undefined };
        await put(doc);
        for (const w of [390, 1100]) {
          await page.setViewportSize({ width: w, height: 900 });
          await page.goto(`/admin/lp-preview/${PAGE_ID.style}`);
          await expect(page.locator("[data-lp-root] > section").first()).toBeVisible();
          const m = await measure(page);
          rows[`${t.id} | ${style} | ${w}`] = m.page;
          expect(m.overflowX, `${t.id} ${style} ${w}`).toBeLessThanOrEqual(0);
        }
      }
    }
    out.pageHeights = rows;
  });
});

// 5 スタイル × スマホ 2 通り(390×844・390×667)。ねらい(P6b。G1・G3): 次のセクションが、844 の画面で 120px 以上・667 の小さな画面で 80px 以上、最初の画面に見える。
// 測った値は、HERO_MEASURE_OUT があれば out.styles に書き出す(変更前のビルドにも同じ測り方を使える)。HERO_MEASURE_ONLY があれば、目標の判定はしない(測るだけ)
const MOBILE = [
  { w: 390, h: 844, goal: 120 },
  { w: 390, h: 667, goal: 80 },
] as const;
test.describe("メインビジュアルの高さ(スマホ): 5 スタイル", () => {
  test("測定(見本 4 つ + 空のページ × ヒーロー 4 通り × 5 スタイル × 390×844・390×667 × ヘッダーあり)", async ({ page }) => {
    test.setTimeout(420_000);
    const rows: Record<string, { hero: number; visible: number | null; h1Top: number | null }> = {};
    const short: string[] = [];
    for (const sample of SAMPLES) {
      for (const hc of HERO_CASES) {
        for (const style of LP_STYLE_IDS) {
          await resetPage("style");
          await put(withHero(sample.doc(), hc, true, style));
          for (const vp of MOBILE) {
            await page.setViewportSize({ width: vp.w, height: vp.h });
            await page.goto(`/admin/lp-preview/${PAGE_ID.style}`);
            await expect(page.locator("[data-lp-root] > section").first()).toBeVisible();
            const m = await measure(page);
            const key = `${sample.id} | ${hc.id} | ${style} | ${vp.w}x${vp.h}`;
            rows[key] = { hero: m.hero, visible: m.visible, h1Top: m.h1Top };
            if (m.visible !== null && m.visible < vp.goal) short.push(`${key}: ${m.visible}px(目標 ${vp.goal}px)`);
            expect(m.overflowX, key).toBeLessThanOrEqual(0);
          }
        }
      }
    }
    out.styles = rows;
    out.styleShortfalls = short;
    if (!process.env.HERO_MEASURE_ONLY) expect(short, "目標に届かない組み合わせ").toEqual([]);
  });
});


// 店名・電話・住所がそろった店(決め 9。design/design-spec.md 8.3)。予約ボタン「ご予約はこちら」と、画面の下に固定の電話の帯(高さ 56px)が出る。
// 次のセクションの「見える分」は、上の measure() と同じ数え方(先頭が終わったあと、画面の中にある次のセクションの高さ)。固定の帯に隠れる分も数に含める。
// 決まり: 390×667 で 60px 以上・390×844 で 120px 以上。条件は、デザイナーが測った「左右に分ける + 写真」・ヘッダーあり・ナチュラル・見本 5 つ(サロン 2・飲食 2 + 空のページの初期の内容)。
// ほかの組み合わせ(看板屋の見本・ほかのスタイル・ほかの先頭の形)は、この試験の対象ではない。目標に届かない組み合わせは、PR の表に書いてある(製品のコードは変えていない)
const SHOP_FULL = { shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" };
const SHOP_SAMPLE_IDS = ["salon-airy", "salon-pop", "restaurant-greige", "restaurant-mono", "default"];
const SHOP_GOALS = [
  { w: 390, h: 667, goal: 60 },
  { w: 390, h: 844, goal: 120 },
] as const;
test.describe("メインビジュアルの高さ(スマホ): 店名・電話・住所がそろった店", () => {
  const KEYS = ["shop"] as const;
  let baseline: Record<(typeof KEYS)[number], SavedSetting> | null = null;
  test.afterAll(async () => {
    await runAll(restoreSteps(KEYS, () => baseline));
  });

  test("店名・電話・住所あり × 「左右に分ける + 写真」・ヘッダーあり・ナチュラル × 見本 5 つ: 390×667 で 60px 以上・390×844 で 120px 以上", async ({ page }) => {
    test.setTimeout(120_000);
    baseline = await takeBaseline(KEYS);
    const shop = baseline.shop.value ? (JSON.parse(baseline.shop.value) as object) : {};
    await writeSetting("shop", { ...shop, ...SHOP_FULL });
    const samples = SAMPLES.filter((x) => SHOP_SAMPLE_IDS.includes(x.id));
    expect(samples.map((x) => x.id).sort(), "見本 5 つが全部ある").toEqual([...SHOP_SAMPLE_IDS].sort());
    const split = HERO_CASES.find((c) => c.id === "split+photo")!;
    let withBar = 0;
    for (const sample of samples) {
      await resetPage("style");
      await put(withHero(sample.doc(), split, true, "natural"));
      for (const vp of SHOP_GOALS) {
        await page.setViewportSize({ width: vp.w, height: vp.h });
        await page.goto(`/admin/lp-preview/${PAGE_ID.style}`);
        await expect(page.locator("[data-lp-root] > section").first()).toBeVisible();
        const key = `${sample.id} | ${vp.w}x${vp.h}`;
        const m = await measure(page);
        // 条件が空振りにならないように: 予約ボタン(先頭の中の「予約」のリンク)と、固定の電話の帯(画面の下に出ている)が、本当に出ているかを調べる
        const readShown = () =>
          page.evaluate(() => {
            const root = document.querySelector<HTMLElement>("[data-lp-root]")!;
            const hero = root.querySelector<HTMLElement>(":scope > section")!;
            const button = Array.from(hero.querySelectorAll("a")).some((a) => /予約/.test(a.textContent ?? ""));
            const bar = root.querySelector<HTMLElement>("[data-lp-fixed-cta] .lp-fixed-bar");
            const r = bar?.getBoundingClientRect();
            const tel = Array.from(bar?.querySelectorAll(".lp-fixed-label") ?? []).some((e) => e.textContent === "電話");
            // 「ある」だけでなく「見えている」こと: 自分と親が display:none・visibility:hidden・opacity:0 でなく、大きさがある(checkVisibility は祖先もたどる)
            const seen = (el: Element | null | undefined): boolean => {
              if (!el) return false;
              for (let n: Element | null = el; n; n = n.parentElement) {
                const c = getComputedStyle(n);
                if (c.display === "none" || c.visibility === "hidden" || c.visibility === "collapse" || Number(c.opacity) === 0) return false;
              }
              const b = el.getBoundingClientRect();
              return b.width > 0 && b.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
            };
            const buttonEl = Array.from(hero.querySelectorAll("a")).find((a) => /予約/.test(a.textContent ?? ""));
            const telEl = Array.from(bar?.querySelectorAll(".lp-fixed-label") ?? []).find((e) => e.textContent === "電話");
            return {
              button,
              bar: !!r && r.height >= 50 && r.bottom <= window.innerHeight + 0.5,
              tel,
              buttonSeen: seen(buttonEl),
              barSeen: seen(bar),
              telSeen: seen(telEl),
            };
          });
        // 予約ボタンは、読み込んだあとに少しずつ現れる(動き: opacity 0 → 1)。現れ終わるのを、状態で待つ(固定の待ち時間は使わない)
        let shown = await readShown();
        await expect
          .poll(
            async () => {
              shown = await readShown();
              return shown.buttonSeen && (sample.id === "restaurant-mono" || (shown.barSeen && shown.telSeen));
            },
            { message: `${key}: 予約ボタン・固定の電話の帯・電話のバッジが見える状態になる` },
          )
          .toBe(true);
        expect(shown.button, `${key}: 予約ボタンが出ている`).toBe(true);
        expect(shown.buttonSeen, `${key}: 予約ボタンが見えている(自分も親も隠れていない・大きさがある)`).toBe(true);
        // 飲食のモノクロの見本は、固定の電話の帯が出ない設定(測ったとおり)。ほかの 4 つは、帯が出ていることを確かめる
        if (sample.id !== "restaurant-mono") {
          expect(shown.bar && shown.tel, `${key}: 固定の電話の帯が出ている`).toBe(true);
          expect(shown.barSeen, `${key}: 固定の電話の帯が見えている`).toBe(true);
          expect(shown.telSeen, `${key}: 電話のバッジが見えている`).toBe(true);
          withBar++;
        }
        expect(m.visible, `${key}: 次のセクションがある`).not.toBeNull();
        expect(m.visible!, `${key}: 次のセクションが ${vp.goal}px 以上見える`).toBeGreaterThanOrEqual(vp.goal);
        expect(m.overflowX, key).toBeLessThanOrEqual(0);
      }
    }
    expect(withBar, "固定の電話の帯が出ている測定が 8 件(見本 4 つ × 画面 2 つ)ある").toBe(8);
  });
});
