// P8 の前の修正(PR #23 の 2 回目の直し)の確認用の画像。POLISH_FIX2_SHOTS にフォルダーを渡したときだけ書き出す(普通の実行では、全部スキップ)。
// 画像だけのテスト: 機能の確認は polish-p8-a(F2)・polish-p8-edit(F13)・unit テストにあり、こちらの有無で変わらない。
//  F2 見出しの型(concept・reasons・faq)× ラベル 3 通り(お知らせ・ご案内 Guide・NEWS)を、編集画面と公開ページで(斜体を出す 2 スタイル × 書体 3 通り × 幅 1100・390)
//  F4 年表(縦)に「令和6年」「2024年春」(5 スタイル × 幅 390・768)  F13 行き先なし・ありのボタンを並べる(灰・橙・紺の帯 × natural・pop、幅 1100)と、公開ページ
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { LP_STYLE_IDS } from "@/lp/core/style";
import { PAGE_ID, PAGE_SLUG } from "./docs";
import { openDb, openEditor, resetPage, test } from "./fixtures";
import { FREEZE, THEME } from "./industry-docs";
import { timelineSec } from "./industry-b-docs";
import { install, preview, sec } from "./rhythm-docs";

const SHOTS = process.env.POLISH_FIX2_SHOTS;
test.skip(!SHOTS, "確認用の画像は POLISH_FIX2_SHOTS があるときだけ");
test.describe.configure({ mode: "serial" });

const GRAY = { kind: "brand", hex: "#808080" } as const;
const ORANGE = { kind: "brand", hex: "#fb8c00" } as const;
const NAVY = { kind: "brand", hex: "#1f3a68" } as const;
const out = (name: string) => {
  mkdirSync(SHOTS!, { recursive: true });
  return `${SHOTS}/${name}.png`;
};
const freeze = (page: Page) => page.addStyleTag({ content: FREEZE });
let slugN = 0;
/** 下書きを、60 秒キャッシュに当たらない URL 名で公開して開く。終わったら、URL 名と共通ヘッダー・ナビの設定を戻す関数を返す */
async function openPublic(page: Page, kind: "style" | "styleAll", tag: string) {
  const slug = `fix2-${tag}-${slugN++}`;
  const c = await openDb();
  const siteBefore = (await c.execute("select value from settings where key = 'lp-site'")).rows[0]?.value ?? null;
  await c.execute({ sql: "update lp_pages set published = draft, published_at = ?, slug = ? where id = ?", args: [new Date().toISOString(), slug, PAGE_ID[kind]] });
  await page.goto(`/${slug}`);
  await page.locator("[data-lp-root]").waitFor();
  return async () => {
    if (siteBefore === null) await c.execute("delete from settings where key = 'lp-site'");
    else await c.execute({ sql: "update settings set value = ? where key = 'lp-site'", args: [String(siteBefore)] });
    await c.execute({ sql: "update lp_pages set slug = ? where id = ?", args: [PAGE_SLUG[kind], PAGE_ID[kind]] });
    c.close();
  };
}

// ---- F2 ----
const TYPES = ["concept", "reasons", "faq"] as const;
const LABELS = ["お知らせ", "ご案内 Guide", "NEWS"] as const;
const f2Sections = () => TYPES.flatMap((t) => LABELS.map((e, i) => sec(t, `${t}${i}`, null, { eyebrow: e, heading: `見出し ${t} ${i}` })));
/** 9 個の「英字ラベル + 見出し」の部分を 1 枚の表(行 = 種類・列 = ラベル)にまとめて撮る */
async function montage(page: Page, path: string, title: string) {
  await freeze(page);
  await page.evaluate(() => document.fonts.ready);
  const cells: string[] = [];
  const n = await page.locator("[data-lp-root] .lp-eyebrow").count();
  for (let i = 0; i < n; i++) {
    const buf = await page.locator("[data-lp-root] .lp-eyebrow").nth(i).locator("xpath=..").screenshot();
    cells.push(`<figure><img src="data:image/png;base64,${buf.toString("base64")}"><figcaption>${TYPES[Math.floor(i / 3)]} / ${LABELS[i % 3]}</figcaption></figure>`);
  }
  const m = await page.context().newPage();
  await m.setViewportSize({ width: 1200, height: 800 });
  await m.setContent(`<body style="margin:0;padding:12px;font:12px sans-serif;background:#fff"><h3 style="margin:0 0 8px">${title}</h3><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${cells.join("")}</div><style>figure{margin:0;border:1px solid #ccc;padding:4px}img{max-width:100%}figcaption{color:#555;padding-top:2px}</style></body>`);
  await m.screenshot({ path, fullPage: true });
  await m.close();
}
for (const style of ["natural", "classic"] as const) {
  for (const font of ["style", "sans", "serif"] as const) {
    for (const width of [1100, 390]) {
      test(`F2 ${style} ${font} ${width}`, async ({ page }) => {
        const theme = { ...THEME(style), font };
        const title = `${style} / 書体 ${font} / 幅 ${width}`;
        await resetPage("styleAll");
        await install("styleAll", f2Sections(), theme);
        await page.setViewportSize({ width, height: 900 });
        await openEditor(page, "styleAll");
        await montage(page, out(`F2-editor-${style}-${font}-w${width}-after`), `編集画面 ${title}`);
        const restore = await openPublic(page, "styleAll", `f2-${style}-${font}-${width}`);
        try {
          await page.setViewportSize({ width, height: 900 });
          await montage(page, out(`F2-public-${style}-${font}-w${width}-after`), `公開ページ ${title}`);
        } finally {
          await restore();
        }
      });
    }
  }
}

// ---- F4 ----
const YEAR_ITEMS = (years: string[]) => years.map((year, i) => ({ year, title: `出来事 ${i + 1}`, body: "どんな出来事だったかを書きます。", image: null }));
for (const style of LP_STYLE_IDS) {
  for (const width of [390, 768]) {
    test(`F4 ${style} ${width}`, async ({ page }) => {
      await resetPage("styleAll");
      await install("styleAll", [sec("hero", "h", "center"), timelineSec("vertical", 4, "tl", { items: YEAR_ITEMS(["令和6年", "2024年春", "令和元年", "1998年"]) })], THEME(style));
      await preview(page, "styleAll", width);
      await freeze(page);
      await page.locator("section.lp-ind").filter({ has: page.locator(".lp-ind-tli") }).first().screenshot({ path: out(`F4-timeline-vertical-${style}-w${width}-after`) });
    });
  }
}

// ---- F13 ----
const LABEL = "ご予約はこちら";
const btn = (url: string) => ({ kind: "url", label: LABEL, url });
/** 2 つのセクションを含む範囲を撮る(キャンバスの中のスクロール位置に左右されないよう、箱を測って clip する) */
async function pair(page: Page, ids: [string, string], path: string) {
  const first = page.locator(`[data-section-id="${ids[0]}"]`);
  await first.scrollIntoViewIfNeeded();
  const r = await page.evaluate((i) => {
    const a = document.querySelector(`[data-section-id="${i[0]}"]`)!.getBoundingClientRect();
    const b = document.querySelector(`[data-section-id="${i[1]}"]`)!.getBoundingClientRect();
    return { x: a.left, y: Math.min(a.top, b.top), width: Math.max(a.right, b.right) - a.left, height: Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top) };
  }, ids);
  await page.screenshot({ path, clip: r });
}
for (const [cname, color] of [["gray", GRAY], ["orange", ORANGE], ["navy", NAVY]] as const) {
  for (const style of ["natural", "pop"] as const) {
    test(`F13 ${cname} ${style}`, async ({ page }) => {
      await resetPage("style");
      await install("style", [sec("cta", "dead", "band", { heading: "ご予約(行き先なし)", body: "お待ちしています", button: btn("") }), sec("cta", "live", "band", { heading: "ご予約(行き先あり)", body: "お待ちしています", button: btn("https://example.com/") })], THEME(style, color));
      await page.setViewportSize({ width: 1100, height: 1400 });
      await openEditor(page, "style");
      // 薄さを見せる画像なので、不透明度は固定しない(FREEZE は opacity: 1 に固定する)。動きだけ止める
      await page.addStyleTag({ content: "[data-lp-root] *{transition:none !important;animation:none !important}" });
      await pair(page, ["dead", "live"], out(`F13-button-dead-and-live-editor-${cname}-${style}-w1100-after`));
      const restore = await openPublic(page, "style", `f13-${cname}-${style}`);
      try {
        await freeze(page);
        await page.screenshot({ path: out(`F13-button-public-${cname}-${style}-w1100-after`), fullPage: true });
      } finally {
        await restore();
      }
    });
  }
}
