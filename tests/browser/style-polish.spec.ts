// スタイルの見た目の小さな修正(P5c。design/style-review-p5.md 5.1・5.2・5.4・5.5)を、本物の Chromium で確かめる:
//  ・左寄せのスタイル(力強い)だけ、中央に置いた細い枠を見出しの左端にそろえる(幅 1100)。中央寄せの 4 スタイルは変わらない。色帯の最後の予約は中央のまま
//  ・薄い強調色(白・クリーム・薄いピンク・薄い水色)は、ボタンに内側の線が付き、色帯は反転の色になる。濃い色は変わらない
//  ・お店の色を直した理由の知らせ(最大 2 つ。role=status)
//  ・スタイルを選ぶ画面の「これまでの見た目」の絵が、ナチュラルと形で見分けられる(フォントは読み込まない)
//  ・lp-style.css の主な要素の計算後の値を、5 スタイルで固定する(宣言の順番が変わって見た目が変わったら落ちる)
import type { Page } from "@playwright/test";
import { contrast, needsButtonEdge } from "@/lp/core/color";
import { colorNotice, LP_COLOR_REASON_TEXT, LP_COLOR_TEXT_SHORT } from "@/lp/core/correction";
import { LP_WEB_FONT_BASE } from "@/lp/core/fonts";
import { type LpSection, type LpSectionType, newSection } from "@/lp/core/doc";
import { BTN_EDGE_W, LP_PRESET_IDS, LP_STYLE_IDS, LP_STYLES, type LpStyleId, styledColors } from "@/lp/core/style";
import { expect, openDb, openEditor, resetPage, test } from "./fixtures";
import { PAGE_ID } from "./docs";

type Doc = { theme: Record<string, unknown>; sections: unknown[]; header: Record<string, unknown>; fixedCta: Record<string, unknown> };
async function readDoc(kind: "style" | "styleAll"): Promise<Doc> {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID[kind]] });
  c.close();
  return JSON.parse(String(r.rows[0].draft)) as Doc;
}
/** 書き換える前の共通設定(lp-site・lp)の値。null = もともと無かった。ファイルの最後に戻す(ほかのテストに影響を残さない) */
const settingBackup = new Map<string, string | null>();
async function backupSetting(c: Awaited<ReturnType<typeof openDb>>, key: string) {
  if (settingBackup.has(key)) return;
  const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
  settingBackup.set(key, r.rows.length ? String(r.rows[0].value) : null);
}
test.afterAll(async () => {
  if (!settingBackup.size) return;
  const c = await openDb();
  for (const [key, value] of settingBackup) {
    if (value === null) await c.execute({ sql: "delete from settings where key = ?", args: [key] });
    else await c.execute({ sql: "insert or replace into settings(key, value) values(?, ?)", args: [key, value] });
  }
  c.close();
  settingBackup.clear();
});
async function writeDoc(kind: "style" | "styleAll", doc: Doc) {
  const c = await openDb();
  // 共通のヘッダー・フッターの設定(lp-site)が、ほかのテストで残っていると、ページのヘッダーの設定が使われない。この確かめは、ページ自身のヘッダーを使う。
  // 書き換える前の値は、最初の 1 回だけ控えて、ファイルの最後(afterAll)に戻す
  await backupSetting(c, "lp-site");
  await c.execute("delete from settings where key = 'lp-site'");
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID[kind]] });
  c.close();
}

const LINK = { label: "予約する", kind: "url", url: "https://example.com/reserve" };
const SECTIONS: [LpSectionType, string][] = [
  ["hero", "center"],
  ["concept", "center"],
  ["flow", "vertical"],
  ["price", "list"],
  ["news", "list"],
  ["faq", "list"],
  ["stats", "row"],
  ["cta", "band"],
  ["cta", "card"],
];
/** 確かめる種類のセクションを入れる(ボタンは、予約の設定が無くても出るよう、行き先を決めておく)。ヘッダーは「いつも」出す */
async function seed(theme: Record<string, unknown>, opts: { sections?: [LpSectionType, string][]; header?: boolean } = {}) {
  const doc = await readDoc("styleAll");
  doc.theme = { ...doc.theme, ...theme };
  doc.sections = (opts.sections ?? SECTIONS).map(([type, variant], i) => {
    const s = newSection(type, `x${i}-${type}-${variant}`) as LpSection;
    s.variant = variant;
    const props = s.props as Record<string, unknown>;
    if ("button" in props) props.button = { ...LINK };
    if (type === "news") {
      props.staleDays = 0;
      props.items = [{ date: "2026-12-01", title: "年末年始の営業について", body: "営業時間は 10:00〜19:00 です。", tag: "", url: "", image: null }];
    }
    return s;
  });
  doc.header = { ...doc.header, enabled: opts.header ?? false, show: "always", style: "bar", tone: "glass", showButton: true, button: { ...LINK }, links: [] };
  await writeDoc("styleAll", doc);
}
async function openPreview(page: Page, width = 1100) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-lp-root]")).toHaveAttribute("data-lp-style", /./);
  // 入場の動き(透明度・ずれ)は、位置・幅の測定の邪魔なので止める
  await page.addStyleTag({ content: "[data-lp-root] *{opacity:1 !important;transform:none !important;transition:none !important;animation:none !important}" });
}
const root = (page: Page) => page.locator("[data-lp-root]");

// ---- 1. 左寄せ(5.4) ----

type Box = { left: number; width: number };
async function geometry(page: Page) {
  return await page.evaluate(() => {
    const box = (el: Element | null): { left: number; width: number } | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left * 10) / 10, width: Math.round(r.width * 10) / 10 };
    };
    const sections = [...document.querySelectorAll("[data-lp-root] section")];
    const inSec = (n: number, sel: string) => sections[n]?.querySelector(sel) ?? null;
    // コンテナ(見出しと同じ幅の枠): コンセプトの見出しの左端・幅(内容の箱)
    const stack = sections[1]?.querySelector('[data-lp-k~="stack"], div') as HTMLElement | null;
    const wrapCs = stack ? getComputedStyle(stack) : null;
    const wr = stack?.getBoundingClientRect();
    const wrap = wr && wrapCs ? { left: wr.left + parseFloat(wrapCs.paddingLeft), width: wr.width - parseFloat(wrapCs.paddingLeft) - parseFloat(wrapCs.paddingRight) } : null;
    const h2 = sections[1]?.querySelector("h2");
    const cs = (el: Element | null) => (el ? getComputedStyle(el) : null);
    const body = sections[1]?.querySelector(".lp-body, p.lp-body") ?? null;
    return {
      wrap,
      headLeft: h2 ? h2.getBoundingClientRect().left : null,
      heroCopy: box(inSec(0, "[data-lpm-hero]")),
      heroAlign: cs(inSec(0, "[data-lpm-hero]"))?.textAlign ?? null,
      conceptBody: box(body?.parentElement?.matches('[data-lp-k~="measure"]') ? body.parentElement : body),
      conceptAlign: cs(body)?.textAlign ?? null,
      flow: box(inSec(2, 'ol[data-lp-k~="col"]')),
      price: box(inSec(3, '[data-lp-k~="full"]')),
      news: box(inSec(4, 'ul[data-lp-k~="full"]')),
      faqList: box(inSec(5, "[data-lpm-stagger]")),
      faqRow: box(inSec(5, '[data-lpm-stagger] > [data-lp-k~="read"]')),
      ctaBandBtn: box(sections[7]?.querySelector("a") ?? null),
      vw: document.documentElement.clientWidth,
    } satisfies Record<string, unknown> as Record<string, unknown>;
  });
}
type Geo = {
  wrap: Box;
  headLeft: number;
  heroCopy: Box;
  heroAlign: string;
  conceptBody: Box;
  conceptAlign: string;
  flow: Box;
  price: Box;
  news: Box;
  faqList: Box;
  faqRow: Box;
  ctaBandBtn: Box;
  vw: number;
};

test.describe("左寄せのスタイル(力強い)は、細い枠を見出しの左端にそろえる(幅 1100)", () => {
  test("力強い: 流れ・料金表・お知らせ・よくある質問・コンセプト・メインビジュアルが見出しの左端。色帯の最後の予約は中央", async ({ page }) => {
    test.setTimeout(60_000);
    await resetPage("styleAll");
    await seed({ style: "bold", color: { kind: "style" }, font: "sans" });
    await openPreview(page);
    await expect(root(page)).toHaveAttribute("data-lp-align", "left");
    const g = (await geometry(page)) as unknown as Geo;
    const left = g.wrap.left;
    const near = (a: number, b: number, what: string, tol = 1.5) => expect(Math.abs(a - b), `${what}: ${a} vs ${b}`).toBeLessThanOrEqual(tol);
    near(g.headLeft, left, "見出しの左端 = 内容の左端");
    // 流れ(縦並び): 左端から、幅は min(100%, 44rem)
    near(g.flow.left, left, "流れの左端");
    near(g.flow.width, Math.min(g.wrap.width, 704), "流れの幅");
    // 料金表・お知らせ・よくある質問: 見出しと同じ幅
    near(g.price.left, left, "料金表の左端");
    near(g.price.width, g.wrap.width, "料金表の幅");
    near(g.news.left, left, "お知らせの左端");
    near(g.news.width, g.wrap.width, "お知らせの幅");
    near(g.faqList.left, left, "よくある質問の左端");
    near(g.faqList.width, g.wrap.width, "よくある質問の幅");
    expect(g.faqRow.width, "問いの行は 52rem(832px)まで").toBeLessThanOrEqual(832 + 0.5);
    near(g.faqRow.left, left, "問いの行の左端");
    // コンセプト: 左寄せ・本文は 40em まで
    expect(["left", "start"]).toContain(g.conceptAlign);
    near(g.conceptBody.left, left, "コンセプトの本文の左端");
    expect(g.conceptBody.width, "本文は --lp-measure(40em = 640px)まで").toBeLessThanOrEqual(640 + 0.5);
    // メインビジュアル(テキストの案): 左寄せ・幅は 44rem まで
    expect(["left", "start"]).toContain(g.heroAlign);
    near(g.heroCopy.left, left, "メインビジュアルの文字の左端");
    expect(g.heroCopy.width).toBeLessThanOrEqual(704 + 0.5);
    // 色帯の最後の予約(CTA)は、中央のまま
    near(g.ctaBandBtn.left + g.ctaBandBtn.width / 2, g.vw / 2, "色帯の予約ボタンは中央", 2);
  });

  for (const style of LP_STYLE_IDS.filter((s) => s !== "bold")) {
    test(`${style}(中央寄せ): 細い枠は、これまでどおり中央(幅も同じ)`, async ({ page }) => {
      test.setTimeout(60_000);
      await resetPage("styleAll");
      await seed({ style, color: { kind: "style" }, font: "sans" });
      await openPreview(page);
      await expect(root(page)).toHaveAttribute("data-lp-align", "center");
      const g = (await geometry(page)) as unknown as Geo;
      const centered = (b: Box, what: string) => expect(Math.abs(b.left + b.width / 2 - (g.wrap.left + g.wrap.width / 2)), `${what} は中央`).toBeLessThanOrEqual(1.5);
      // これまでの幅のまま(max-w-[640px]・720px・760px・3xl = 768px)
      expect(g.flow.width).toBe(640);
      expect(g.price.width).toBe(720);
      expect(g.news.width).toBe(760);
      expect(g.faqList.width).toBe(768);
      centered(g.flow, "流れ");
      centered(g.price, "料金表");
      centered(g.news, "お知らせ");
      centered(g.faqList, "よくある質問");
      centered(g.heroCopy, "メインビジュアル");
      expect(g.heroAlign).toBe("center");
      expect(g.conceptAlign).toBe("center");
      centered(g.ctaBandBtn, "色帯の予約ボタン");
    });
  }
});

// ---- 2. 薄い強調色: ボタンの線・色帯の反転(5.1) ----

const LIGHT = ["#ffffff", "#fff8e7", "#ffe4e1", "#e0f2fe"];
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
type BtnRead = { shadow: string; bg: string; color: string; label: string };
async function readButtons(page: Page): Promise<{ hero: BtnRead; cta: BtnRead; header: BtnRead | null; band: BtnRead; bandSection: { bg: string; color: string } }> {
  return await page.evaluate(() => {
    const read = (el: Element | null): BtnRead | null => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { shadow: cs.boxShadow, bg: cs.backgroundColor, color: cs.color, label: (el.textContent ?? "").trim() };
    };
    const sections = [...document.querySelectorAll("[data-lp-root] section")];
    const btnIn = (n: number) => sections[n]?.querySelector('a[data-lp-btn]') ?? null;
    const band = sections[sections.length - 2];
    const bcs = getComputedStyle(band);
    return {
      hero: read(btnIn(0))!,
      cta: read(btnIn(sections.length - 1))!,
      header: read(document.querySelector("[data-lp-root] .lp-header:not([data-tone='accent']) .lp-header-cta")),
      band: read(band.querySelector("a[data-lp-btn]"))!,
      bandSection: { bg: bcs.backgroundColor, color: bcs.color },
    };
  });
}
const SECTIONS_BTN: [LpSectionType, string][] = [
  ["hero", "center"],
  ["concept", "center"],
  ["stats", "row"],
  ["cta", "band"],
  ["cta", "card"],
];

test.describe("薄い強調色: ボタンに内側の線・色帯は反転(5 スタイル × 薄い 4 色 + 濃い 1 色)", () => {
  for (const style of LP_STYLE_IDS) {
    test(`${style}`, async ({ page }) => {
      test.setTimeout(120_000);
      for (const hex of [...LIGHT, "#1f3a68"]) {
        await resetPage("styleAll");
        await seed({ style, color: { kind: "brand", hex }, font: "sans" }, { sections: SECTIONS_BTN, header: true });
        await openPreview(page);
        const c = styledColors(style, { kind: "brand", hex });
        const light = LIGHT.includes(hex);
        const w = BTN_EDGE_W[style];
        const b = await readButtons(page);
        const ctx = `${style} ${hex}`;
        const popShadow = style === "pop" ? `${rgb(c.fg)} 3px 3px 0px 0px` : null;
        const edge = `${rgb(c.accentText)} 0px 0px 0px ${w}px inset`;
        for (const [name, btn] of [["メインビジュアルの主ボタン", b.hero], ["CTA のボタン", b.cta], ...(b.header ? [["ヘッダーの予約ボタン", b.header] as const] : [])] as const) {
          expect(btn.bg, `${ctx} ${name} の地は accent`).toBe(rgb(c.accent));
          if (light) {
            expect(btn.shadow, `${ctx} ${name}`).toContain(edge);
            if (popShadow && name !== "ヘッダーの予約ボタン") expect(btn.shadow, `${ctx} ${name} ポップの影と両立`).toContain(popShadow);
          } else {
            expect(btn.shadow, `${ctx} ${name}`).not.toContain("inset");
          }
        }
        // 線の色(accentText)は、地・面の両方で 4.5:1 以上
        expect(contrast(c.accentText, c.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.accentText, c.surface)).toBeGreaterThanOrEqual(4.5);
        // 色帯(accent の地): 薄い色は反転(地 = fg・文字 = bg)・濃い色は accent のまま。帯の上の白いボタンには線を付けない
        if (light) {
          expect(b.bandSection.bg, `${ctx} 帯は反転`).toBe(rgb(c.fg));
          expect(b.bandSection.color, `${ctx} 帯の文字`).toBe(rgb(c.bg));
          expect(b.band.bg, `${ctx} 帯の上のボタンは明るい地`).toBe(rgb(c.bg));
          expect(b.band.color, `${ctx} 帯の上のボタンの文字`).toBe(rgb(c.fg));
        } else {
          expect(b.bandSection.bg, `${ctx} 帯は accent のまま`).toBe(rgb(c.accent));
          expect(b.bandSection.color).toBe(rgb(c.accentFg));
        }
        expect(b.band.shadow, `${ctx} 帯の上のボタンには線を付けない`).not.toContain("inset");
        // ボタンの大きさは線で変わらない(内側の影)
        const h = await page.locator("[data-lp-root] a[data-lp-k~='btn']").first().evaluate((el) => (el as HTMLElement).offsetHeight);
        expect(h, `${ctx} ボタンの高さ`).toBeGreaterThanOrEqual(48);
      }
    });
  }

  test("ヘッダーの予約ボタン(薄い色)にも線が付く", async ({ page }) => {
    await resetPage("styleAll");
    await seed({ style: "natural", color: { kind: "brand", hex: "#ffffff" }, font: "sans" }, { sections: SECTIONS_BTN, header: true });
    await openPreview(page);
    const header = page.locator("[data-lp-root] .lp-header-cta").first();
    await expect(header).toHaveCount(1);
    const c = styledColors("natural", { kind: "brand", hex: "#ffffff" });
    expect(await header.evaluate((el) => getComputedStyle(el).boxShadow)).toContain(`${rgb(c.accentText)} 0px 0px 0px 1.5px inset`);
  });
});

// ---- 2b. 右端の固定ボタン(パソコン): 薄い強調色の縁線と、もとの影が両立する(B1) ----

/** 右端の固定ボタン(side)を出す。行き先は共通設定 lp の連絡先 1 件(書き換える前の値は、ファイルの最後に戻す) */
async function seedFixedSide(theme: Record<string, unknown>) {
  await seed(theme, { sections: SECTIONS_BTN, header: false });
  const c = await openDb();
  await backupSetting(c, "lp");
  await c.execute({ sql: "insert or replace into settings(key, value) values('lp', ?)", args: [JSON.stringify({ enabled: true, contacts: [{ id: "fx-link", kind: "url", label: "ご予約", value: "https://example.com/" }] })] });
  c.close();
  const doc = await readDoc("styleAll");
  doc.fixedCta = { mode: "side", items: ["fx-link"] };
  await writeDoc("styleAll", doc);
}
async function readSide(page: Page) {
  return await page.evaluate(() => {
    const el = document.querySelector("[data-lp-root] .lp-fixed-side");
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { display: cs.display, shadow: cs.boxShadow, bg: cs.backgroundColor, rect: { left: r.left, top: r.top, width: r.width, height: r.height }, vw: document.documentElement.clientWidth, vh: window.innerHeight };
  });
}
const SIDE_SHADOW = "rgba(0, 0, 0, 0.12) 0px 4px 16px 0px";

test.describe("右端の固定ボタン: 薄い強調色の縁線(内側の線)と、もとの影が両方ある(5 スタイル)", () => {
  for (const style of LP_STYLE_IDS) {
    test(`${style}`, async ({ page }) => {
      test.setTimeout(120_000);
      // 大きさ・位置の基準: 濃い色(線なし)のときの箱
      await resetPage("styleAll");
      await seedFixedSide({ style, color: { kind: "brand", hex: "#1f3a68" }, font: "sans" });
      await openPreview(page);
      const base = await readSide(page);
      expect(base, `${style} 固定ボタンが出る`).not.toBeNull();
      expect(base!.display).toBe("flex");
      expect(base!.rect.width).toBe(48);
      for (const hex of [...LIGHT, "#ffff00", "#fb8c00", "#1f3a68", "default"]) {
        const color = hex === "default" ? { kind: "style" } : { kind: "brand", hex };
        await seedFixedSide({ style, color, font: "sans" });
        await openPreview(page);
        const side = (await readSide(page))!;
        const ctx = `${style} ${hex}`;
        const c = styledColors(style, color as Parameters<typeof styledColors>[1]);
        expect(side.display, ctx).toBe("flex");
        expect(side.bg, `${ctx} 地は強調色`).toBe(rgb(c.accent));
        if (needsButtonEdge(c)) {
          // 内側の線(太さ 1.5px・ポップ・力強いは 2px。色は accentText)と、もとの影の両方
          expect(side.shadow, `${ctx} 内側の線`).toContain(`${rgb(c.accentText)} 0px 0px 0px ${BTN_EDGE_W[style]}px inset`);
          expect(side.shadow, `${ctx} もとの影`).toContain(SIDE_SHADOW);
        } else {
          expect(side.shadow, `${ctx} 線なし・影だけ`).toBe(SIDE_SHADOW);
        }
        // 大きさ・位置は、線で変わらない(内側の影)
        expect(side.rect, `${ctx} 大きさ・位置`).toEqual(base!.rect);
      }
    });
  }
});

test.describe("右端の固定ボタン: 画面の端に当たる右の辺には線を引かない(見える 3 辺だけ。画素で見る)", () => {
  /** タブの左端・右端・上端の 1 画素の色(中ほどの高さ)を、実際の画面の画素から読む */
  const pixels = async (page: Page) => {
    // 動きの途中で撮らないよう、動きを終えた状態で画面全体を撮る。大きさ・位置は、撮ったあとに読む
    const png = await page.screenshot({ animations: "disabled" });
    return await page.evaluate(
      async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const cv = document.createElement("canvas");
        cv.width = img.width;
        cv.height = img.height;
        const cx = cv.getContext("2d")!;
        cx.drawImage(img, 0, 0);
        const px = (x: number, y: number) => [...cx.getImageData(x, y, 1, 1).data].slice(0, 3);
        const r = document.querySelector("[data-lp-root] .lp-fixed-side")!.getBoundingClientRect();
        const left = Math.round(r.left);
        const top = Math.round(r.top);
        const right = Math.round(r.right);
        const bottom = Math.round(r.bottom);
        // 上・下の線は、角丸の無い右寄りの位置で見る(ナチュラル・ポップは左の角が大きく丸く、中ほどでは辺が下がる)。縦書きの文字の列(中ほど)も避ける
        const mx = right - 10;
        const my = Math.round((r.top + r.bottom) / 2);
        const bg = px(mx, top + 8); // タブの中(上の余白)の地の色
        // 辺の線は、辺のまわり(小数の位置・丸みで 1〜2 画素動く)から、いちばん地の色から遠い画素として探す。影は薄いので、線(40 以上の差)とは区別できる
        const far = (list: number[][]) => list.reduce((a, c) => (Math.max(...c.map((v, i) => Math.abs(v - bg[i]))) > Math.max(...a.map((v, i) => Math.abs(v - bg[i]))) ? c : a), list[0]);
        return {
          scale: img.width / window.innerWidth,
          left: far([-2, -1, 0, 1, 2, 3].map((d) => px(left + d, my))),
          right: px(right - 1, my),
          top: far(Array.from({ length: 9 }, (_, d) => px(mx, top - 4 + d))),
          bottom: far(Array.from({ length: 9 }, (_, d) => px(mx, bottom - 5 + d))),
          inner: bg,
        };
      },
      png.toString("base64"),
    );
  };
  const hex = (c: number[]) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const dist = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 右の端は地の色(線なし)。左・上・下には線がある。大きさ・位置・影は同じ`, async ({ page }) => {
      test.setTimeout(120_000);
      await resetPage("styleAll");
      for (const hexIn of ["#ffffff", "#fff8e7", "#e0f2fe", "#ffff00"]) {
        const color = { kind: "brand", hex: hexIn };
        const c = styledColors(style, color as Parameters<typeof styledColors>[1]);
        await seedFixedSide({ style, color, font: "sans" });
        await openPreview(page);
        const side = (await readSide(page))!;
        const ctx = `${style} ${hexIn}`;
        expect(needsButtonEdge(c), `${ctx}: 線が付く色`).toBe(true);
        const p = await pixels(page);
        expect(p.scale, `${ctx}: 画面の倍率 1`).toBe(1);
        const bg = [...side.bg.matchAll(/\d+/g)].slice(0, 3).map((m) => Number(m[0]));
        expect(hex(p.right), `${ctx}: 右の端の画素は地の色(線なし)`).toBe(hex(bg));
        // 左の辺・上の辺・下の辺には、線(地と違う色)がある。中の地の色は地のまま
        expect(dist(p.left, bg), `${ctx}: 左の辺に線`).toBeGreaterThan(40);
        expect(dist(p.top, bg), `${ctx}: 上の辺に線`).toBeGreaterThan(40);
        expect(dist(p.bottom, bg), `${ctx}: 下の辺に線`).toBeGreaterThan(40);
        expect(dist(p.inner, bg), `${ctx}: 中は地の色`).toBeLessThanOrEqual(2);
        expect(side.shadow, `${ctx}: 線(輪)ともとの影は、これまでどおり`).toContain(`${rgb(c.accentText)} 0px 0px 0px ${BTN_EDGE_W[style]}px inset`);
        expect(side.shadow).toContain(SIDE_SHADOW);
        expect(side.rect.width, `${ctx}: 幅 48px のまま`).toBe(48);
      }
    });
  }
});

test("右端の固定ボタン: 従来方式(スタイルなし)は、これまでどおり影だけ(線なし)・大きさ 48px", async ({ page }) => {
  await resetPage("styleAll");
  await seedFixedSide({ style: "natural", color: { kind: "brand", hex: "#ffffff" }, font: "sans" });
  const doc = await readDoc("styleAll");
  doc.theme = Object.fromEntries(Object.entries(doc.theme).filter(([k]) => !["style", "color", "density"].includes(k)));
  doc.theme.palette = "linen";
  doc.theme.font = "sans";
  await writeDoc("styleAll", doc);
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-lp-root]")).not.toHaveAttribute("data-lp-style", /./);
  const side = (await readSide(page))!;
  expect(side.display).toBe("flex");
  expect(side.shadow).toBe(SIDE_SHADOW);
  expect(side.rect.width).toBe(48);
});

// ---- 2c. ヘッダーを「強調の色」にしたときの予約ボタン: ヘッダーの地と見分けられる・文字が読める ----

const rgbHex = (css: string) => {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`rgb で読めない色: ${css}`);
  return `#${m[1].split(",").slice(0, 3).map((v) => parseInt(v).toString(16).padStart(2, "0")).join("")}`;
};
test.describe("ヘッダーを強調の色にしたとき: 予約ボタンはヘッダーの地と 3 以上、ボタンの文字は 4.5 以上(5 スタイル × プリセット 8 色 + 白・黄・オレンジ・紺)", () => {
  const COLORS: Parameters<typeof styledColors>[1][] = [
    ...LP_PRESET_IDS.map((id) => ({ kind: "preset", id }) as const),
    ...["#ffffff", "#ffff00", "#fb8c00", "#1f3a68"].map((hex) => ({ kind: "brand", hex }) as const),
  ];
  for (const style of LP_STYLE_IDS) {
    test(`${style}`, async ({ page }) => {
      test.setTimeout(120_000);
      for (const headerStyle of ["bar", "float"]) {
        for (const color of COLORS) {
          await resetPage("styleAll");
          await seed({ style, color, font: "sans" }, { sections: [["hero", "center"]], header: true });
          const doc = await readDoc("styleAll");
          doc.header = { ...doc.header, style: headerStyle, tone: "accent" };
          await writeDoc("styleAll", doc);
          await openPreview(page);
          const v = await page.evaluate(() => {
            const hd = document.querySelector("[data-lp-root] .lp-header")!;
            const cta = hd.querySelector(".lp-header-cta")!;
            return { headerBg: getComputedStyle(hd, "::before").backgroundColor, btnBg: getComputedStyle(cta).backgroundColor, btnText: getComputedStyle(cta).color };
          });
          const ctx = `${style} ${headerStyle} ${JSON.stringify(color)}`;
          expect(contrast(rgbHex(v.btnBg), rgbHex(v.headerBg)), `${ctx} ボタンとヘッダーの地`).toBeGreaterThanOrEqual(3);
          expect(contrast(rgbHex(v.btnText), rgbHex(v.btnBg)), `${ctx} ボタンの文字`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }
});

// ---- 3. 色を直した理由の知らせ(5.2) ----

test.describe("お店の色を直した理由の知らせ", () => {
  test("理由は優先の順に最大 2 つ・role=status の中。色が読める濃さで変化が小さいときは何も出ない", async ({ page }) => {
    test.setTimeout(60_000);
    await resetPage("style");
    await openEditor(page, "style");
    await page.locator('[data-color-kind="brand"]').click();
    const region = page.locator('[data-brand-color] [role="status"]');
    await expect(region).toHaveCount(1);
    const hex = page.getByRole("textbox", { name: "お店の色(6 桁の色コード)" });
    const texts = async (c: string) => {
      await hex.fill(c);
      const want = colorNotice(c, "natural");
      if (want.length) await expect(region.locator("[data-brand-adjusted]")).toHaveText(want);
      else await expect(region.locator("[data-brand-adjusted]")).toHaveCount(0);
      return want;
    };
    expect(await texts("#ffffff")).toEqual([LP_COLOR_REASON_TEXT.edge, LP_COLOR_REASON_TEXT.text]);
    expect(await texts("#ffe4e1")).toEqual([LP_COLOR_REASON_TEXT.edge, LP_COLOR_REASON_TEXT.text]);
    expect(await texts("#ffff00")).toEqual([LP_COLOR_REASON_TEXT.edge, LP_COLOR_REASON_TEXT.chroma]);
    expect(await texts("#aa66aa")).toEqual([LP_COLOR_REASON_TEXT.dark]);
    expect(await texts("#444433")).toEqual([LP_COLOR_REASON_TEXT.gray]);
    expect(await texts("#1f3a68")).toEqual([]);
    // ボタンの色が変わるとき(やわらげた・白黒にした)は、「ボタンはお選びの色のままです」を出さない。画面の文 = 計算の文
    expect(await texts("#ff0000")).toEqual([LP_COLOR_REASON_TEXT.chroma, LP_COLOR_TEXT_SHORT]);
    expect(await texts("#998888")).toEqual([LP_COLOR_REASON_TEXT.gray, LP_COLOR_TEXT_SHORT]);
    await expect(region).not.toContainText("ボタンはお選びの色のまま");
    // ボタンの色が変わらないとき(線を付けただけ)は、今までの文
    expect(await texts("#ffffff")).toEqual([LP_COLOR_REASON_TEXT.edge, LP_COLOR_REASON_TEXT.text]);
    await expect(region).toContainText("ボタンはお選びの色のままです");
    // 見えない微調整(使う色との距離 0.02 未満。P6b T2): 黄・オレンジ・#0087f0 は、ボタンはお選びの色のままなので、全文
    expect(await texts("#ffd400")).toEqual([LP_COLOR_REASON_TEXT.edge, LP_COLOR_REASON_TEXT.text]);
    expect(await texts("#fb8c00")).toEqual([LP_COLOR_REASON_TEXT.text]);
    expect(await texts("#0087f0")).toEqual([LP_COLOR_REASON_TEXT.text]);
    await expect(region).toContainText("ボタンはお選びの色のままです");
    // 入力した色と使う色は、並べて出る
    await expect(page.locator("[data-brand-compare]")).toBeVisible();
    // 画面の上でも、薄い色のページはボタンに線が付く(ルートに印)
    await hex.fill("#ffffff");
    await expect(page.locator("[data-lp-canvas] [data-lp-root]").first()).toHaveAttribute("data-lp-edge", "");
    await hex.fill("#1f3a68");
    await expect(page.locator("[data-lp-canvas] [data-lp-root]").first()).not.toHaveAttribute("data-lp-edge", "");
  });
});

// ---- 4. 「これまでの見た目」の絵(5.5) ----

test.describe("スタイルを選ぶ画面の「これまでの見た目」の絵", () => {
  test("ナチュラルと形で見分けられる(見出し・カード・札・英字ラベル)。フォントは読み込まない", async ({ page }) => {
    test.setTimeout(60_000);
    await resetPage("style");
    // 従来方式のページにする(スタイル・色・密度を持たない)
    const d = await (async () => {
      const c = await openDb();
      const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.style] });
      c.close();
      return JSON.parse(String(r.rows[0].draft)) as Doc;
    })();
    const legacyTheme = Object.fromEntries(Object.entries(d.theme).filter(([k]) => !["style", "color", "density"].includes(k)));
    const c = await openDb();
    await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify({ ...d, theme: { ...legacyTheme, palette: "linen", font: "sans" } }), PAGE_ID.style] });
    c.close();
    const fonts: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith(`${LP_WEB_FONT_BASE}/`)) fonts.push(r.url());
    });
    await openEditor(page, "style");
    const legacy = page.locator("[data-style-option=\"legacy\"] [data-legacy-sample]");
    await expect(legacy).toBeVisible();
    const read = await legacy.evaluate((el) => {
      const cs = (sel: string) => getComputedStyle(el.querySelector(sel)!);
      const heading = cs("[data-legacy-heading]");
      const eyebrow = cs("[data-legacy-eyebrow]");
      const card = cs("[data-legacy-card]");
      const badge = cs("[data-legacy-badge]");
      return {
        heading: { weight: heading.fontWeight, ls: heading.letterSpacing, size: heading.fontSize, family: heading.fontFamily },
        eyebrow: { transform: eyebrow.textTransform, ls: eyebrow.letterSpacing, style: eyebrow.fontStyle, size: parseFloat(eyebrow.fontSize) },
        card: { bg: card.backgroundColor, border: `${card.borderTopWidth} ${card.borderTopStyle}`, radius: card.borderTopLeftRadius },
        badge: { text: (el.querySelector("[data-legacy-badge]")?.textContent ?? "").trim(), bg: badge.backgroundColor, color: badge.color },
        buttonRadius: getComputedStyle(el.querySelector("[data-legacy-card]")!.nextElementSibling!).borderTopLeftRadius,
      };
    });
    expect(read.heading.weight).toBe("600");
    expect(parseFloat(read.heading.ls)).toBeCloseTo(parseFloat(read.heading.size) * 0.04, 1);
    expect(read.heading.family).toMatch(/Hiragino Sans|Noto Sans JP/);
    expect(read.eyebrow.transform).toBe("uppercase");
    expect(parseFloat(read.eyebrow.ls)).toBeCloseTo(read.eyebrow.size * 0.1, 1);
    expect(read.eyebrow.style).toBe("normal");
    expect(read.card.bg, "カードは塗りなし").toBe("rgba(0, 0, 0, 0)");
    expect(read.card.border).toBe("1px solid");
    expect(read.card.radius).toBe("16px");
    expect(read.buttonRadius).toBe("999px");
    expect(read.badge.text).toBe("いまのまま");
    // 絵に残す 3 点(デザイナーの依頼): 破線の枠・見出し 1 つ・薄い色の帯と丸(ボタン)
    const marks = await legacy.evaluate((el) => {
      const sample = getComputedStyle(el);
      const band = el.querySelector("[data-legacy-band]");
      const card = el.querySelector("[data-legacy-card]")!;
      const button = card.nextElementSibling as HTMLElement;
      return {
        frame: { style: sample.borderTopStyle, width: sample.borderTopWidth },
        headings: el.querySelectorAll("[data-legacy-heading]").length,
        band: band ? { bg: getComputedStyle(band).backgroundColor, h: (band as HTMLElement).offsetHeight } : null,
        button: { bg: getComputedStyle(button).backgroundColor, radius: getComputedStyle(button).borderTopLeftRadius },
      };
    });
    expect(marks.frame.style, "破線の枠").toBe("dashed");
    expect(marks.headings, "見出しは 1 つ").toBe(1);
    expect(marks.band, "薄い色の帯がある").not.toBeNull();
    expect(marks.band?.bg, "帯の色 = 配色の面(リネンの #f1ebe1)").toBe("rgb(241, 235, 225)");
    expect(marks.button.radius, "丸(ボタン)").toBe("999px");
    expect(marks.button.bg, "丸の色 = 配色の強調色(リネンの #6b4f3a)").toBe("rgb(107, 79, 58)");
    // 札の地は --muted、文字は --soft(画面の変数)
    const vars = await page.evaluate(() => {
      const probe = document.createElement("span");
      document.body.append(probe);
      const get = (v: string) => {
        probe.style.color = `var(${v})`;
        return getComputedStyle(probe).color;
      };
      const out = { muted: get("--muted"), soft: get("--soft") };
      probe.remove();
      return out;
    });
    expect(read.badge.bg).toBe(vars.muted);
    expect(read.badge.color).toBe(vars.soft);
    // ナチュラルの絵は、そのまま(札なし・カードは塗り)
    const natural = page.locator('[data-style-option="natural"]');
    await expect(natural).toBeVisible();
    expect(await natural.locator("[data-legacy-badge]").count()).toBe(0);
    // この画面を開いても、Web フォントは読み込まない(絵は端末の書体)
    expect(fonts, "フォントのリクエスト").toEqual([]);
  });
});

// ---- 4. 数字で見る(力強い)を左にそろえる(デザイナーの G5) ----

/** 数字で見る(row・band・photo)を、個数を変えて並べたページ(写真の上は、写真が無いので色の帯と同じ) */
async function seedStatsPage(style: LpStyleId) {
  const doc = await readDoc("styleAll");
  doc.theme = { ...doc.theme, style, color: { kind: "style" }, font: "sans" };
  const item = (i: number) => ({ value: `${(i + 1) * 12}`, unit: "件", label: `ラベル ${i + 1}`, caption: `補足 ${i + 1}` });
  const mk = (id: string, variant: string, n: number) => {
    const sec = newSection("stats", id) as LpSection;
    sec.variant = variant;
    (sec.props as Record<string, unknown>).items = Array.from({ length: n }, (_, i) => item(i));
    return sec;
  };
  doc.sections = [mk("s-row-1", "row", 1), mk("s-row-2", "row", 2), mk("s-row-3", "row", 3), mk("s-row-4", "row", 4), mk("s-row-5", "row", 5), mk("s-row-6", "row", 6), mk("s-row-7", "row", 7), mk("s-band-4", "band", 4), mk("s-photo-3", "photo", 3)];
  doc.header = { ...doc.header, enabled: false };
  await writeDoc("styleAll", doc);
}
const STATS_IDS = ["row 1 個", "row 2 個", "row 3 個", "row 4 個", "row 5 個", "row 6 個", "row 7 個", "色の帯 4 個", "写真の上 3 個"];
/** 数字で見る 1 つ分の測定: 見出しの左端・各段の先頭の列の数字の左端・はみ出し */
async function statsRead(page: Page) {
  return await page.evaluate(() => {
    const sections = [...document.querySelectorAll<HTMLElement>("[data-lp-root] section")];
    return sections.map((sec, n) => {
      const h2 = sec.querySelector("h2")!.getBoundingClientRect();
      const ul = sec.querySelector("ul")!;
      const ulBox = ul.getBoundingClientRect();
      const lis = [...ul.children] as HTMLElement[];
      const rows = new Map<number, HTMLElement[]>();
      for (const li of lis) {
        const top = Math.round(li.getBoundingClientRect().top);
        rows.set(top, [...(rows.get(top) ?? []), li]);
      }
      const numLeft = (li: HTMLElement) => li.querySelector("p span")!.getBoundingClientRect().left;
      const firsts = [...rows.values()].map((r) => r.reduce((a, b) => (a.getBoundingClientRect().left <= b.getBoundingClientRect().left ? a : b)));
      return {
        n,
        count: lis.length,
        rowCount: rows.size,
        headLeft: h2.left,
        firstNumLefts: firsts.map(numLeft),
        // 先頭の列のラベル・補足の左端も、数字の左端と同じ
        firstTextLefts: firsts.map((li) => [...li.querySelectorAll("p")].slice(1).map((p) => p.getBoundingClientRect().left)).flat(),
        liAlign: [...new Set(lis.map((li) => getComputedStyle(li).textAlign))],
        liItems: [...new Set(lis.map((li) => getComputedStyle(li).alignItems))],
        ulJustify: getComputedStyle(ul).justifyContent,
        overflowRight: Math.max(0, ...lis.map((li) => li.getBoundingClientRect().right - ulBox.right)),
        numOverflow: Math.max(0, ...lis.map((li) => { const p = li.querySelector("p")!; return p.scrollWidth - p.clientWidth; })),
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        lastRowLeft: [...(rows.get([...rows.keys()].at(-1)!) ?? [])].map((li) => li.getBoundingClientRect().left),
      };
    });
  });
}
const settle = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

test.describe("数字で見る: 力強い(左寄せ)は、見出しの左端と先頭の数字の左端をそろえる。ほかの 4 スタイルは中央のまま", () => {
  test("力強い: 幅 320・390・1100・1920 で、各段の先頭の列が見出しと同じ左端。ラベル・補足も左寄せ。はみ出さない", async ({ page }) => {
    test.setTimeout(90_000);
    await resetPage("styleAll");
    await seedStatsPage("bold");
    await openPreview(page, 1100);
    await expect(root(page)).toHaveAttribute("data-lp-align", "left");
    for (const width of [320, 390, 1100, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await settle(page);
      for (const r of await statsRead(page)) {
        const why = `幅 ${width}・${STATS_IDS[r.n]}(${r.count} 個・${r.rowCount} 段)`;
        for (const x of r.firstNumLefts) expect(Math.abs(x - r.headLeft), `${why}: 先頭の数字の左端 ${x} / 見出し ${r.headLeft}`).toBeLessThanOrEqual(1.5);
        for (const x of r.firstTextLefts) expect(Math.abs(x - r.headLeft), `${why}: 先頭のラベル・補足の左端 ${x} / 見出し ${r.headLeft}`).toBeLessThanOrEqual(1.5);
        expect(r.liAlign, `${why}: 文字は左寄せ`).toEqual(["left"]);
        expect(r.liItems, why).toEqual(["flex-start"]);
        expect(r.ulJustify, why).toBe("flex-start");
        expect(r.overflowRight, `${why}: 列が右にはみ出さない`).toBeLessThanOrEqual(0.5);
        expect(r.numOverflow, `${why}: 数字が列からはみ出さない`).toBeLessThanOrEqual(1);
        expect(r.docOverflow, `${why}: 横スクロールが出ない`).toBeLessThanOrEqual(0);
      }
    }
  });

  for (const style of LP_STYLE_IDS.filter((x) => x !== "bold")) {
    test(`${style}(中央寄せ): 数字の列は、これまでどおり中央(文字・並びとも中央)`, async ({ page }) => {
      test.setTimeout(60_000);
      await resetPage("styleAll");
      await seedStatsPage(style);
      await openPreview(page, 1100);
      await expect(root(page)).toHaveAttribute("data-lp-align", "center");
      for (const width of [390, 1100]) {
        await page.setViewportSize({ width, height: 900 });
        await settle(page);
        for (const r of await statsRead(page)) {
          expect(r.liAlign, `幅 ${width} ${STATS_IDS[r.n]}`).toEqual(["center"]);
          expect(r.liItems, `幅 ${width} ${STATS_IDS[r.n]}`).toEqual(["center"]);
          expect(r.ulJustify, `幅 ${width} ${STATS_IDS[r.n]}`).toBe("center");
          expect(r.docOverflow).toBeLessThanOrEqual(0);
        }
      }
    });
  }
});

// ---- 5. 写真の上のメインビジュアルの導入文は、見出しと同じ文字色(デザイナーの G2) ----

async function seedHeroes(style: LpStyleId) {
  const doc = await readDoc("styleAll");
  doc.theme = { ...doc.theme, style, color: { kind: "style" }, font: "sans" };
  const hero = (id: string, variant: string, image: string | null) => {
    const sec = newSection("hero", id) as LpSection;
    sec.variant = variant;
    const props = sec.props as Record<string, unknown>;
    props.image = image;
    props.title = "見出しの文字";
    props.lead = "導入文の文字です。写真の上でも読めること。";
    props.button = { ...LINK };
    return sec;
  };
  const IMG = "/site-assets/00000000000000000000000000000001";
  doc.sections = [hero("h-center-img", "center", IMG), hero("h-photo-img", "photo", IMG), hero("h-center-none", "center", null), hero("h-photo-none", "photo", null), hero("h-split-img", "split", IMG), hero("h-compact", "compact", null)];
  doc.header = { ...doc.header, enabled: false };
  await writeDoc("styleAll", doc);
}
async function heroColors(page: Page) {
  return await page.evaluate(() => {
    const root = document.querySelector("[data-lp-root]")!;
    const probe = document.createElement("span");
    root.append(probe);
    probe.style.color = "var(--lp-muted)";
    const muted = getComputedStyle(probe).color;
    probe.remove();
    return {
      muted,
      heroes: [...root.querySelectorAll("section")].slice(0, 6).map((sec) => {
        const h1 = sec.querySelector("h1");
        const lead = sec.querySelector("[data-lpm-hero] p:nth-of-type(2), p.lp-lead");
        return { h1: h1 ? getComputedStyle(h1).color : null, lead: lead ? getComputedStyle(lead).color : null, leadClass: lead?.className ?? "" };
      }),
    };
  });
}

test.describe("写真の上のメインビジュアル: 導入文は見出しと同じ文字色(5 スタイル)。写真なし・左右分割・小さな案は変えない", () => {
  for (const style of LP_STYLE_IDS) {
    test(`${style}`, async ({ page }) => {
      test.setTimeout(60_000);
      await resetPage("styleAll");
      await seedHeroes(style);
      await openPreview(page, 390);
      const { muted, heroes } = await heroColors(page);
      const [centerImg, photoImg, centerNone, photoNone, splitImg, compact] = heroes;
      // 写真の上(中央寄せ + 写真・写真を大きく + 写真): 見出しと同じ色(透明度も同じ)
      expect(centerImg.lead, "中央寄せ + 写真").toBe(centerImg.h1);
      expect(photoImg.lead, "写真を大きく + 写真").toBe(photoImg.h1);
      expect(centerImg.lead).not.toBe(muted);
      // 写真なし・左右分割(文字は写真の上に載らない)・小さな案: これまでどおり補助の色(写真を大きく + 写真なしは色の面の上で、文字色そのもの)
      expect(centerNone.lead, "中央寄せ + 写真なし").toBe(muted);
      expect(splitImg.lead, "左右分割").toBe(muted);
      expect(compact.lead, "小さな案").toBe(muted);
      expect(photoNone.lead, "写真を大きく + 写真なし(色の面の上)").toBe(photoNone.h1);
    });
  }
});

/** 英字ラベル(最初の p)の見た目: 文字色・地・札の飾り(線・余白・::before / ::after)を、計算後の値で読む */
async function labelLook(page: Page, sectionIndex: number) {
  return await page.evaluate((n) => {
    const sec = document.querySelectorAll("[data-lp-root] section")[n];
    const el = sec.querySelector("[data-lpm-hero] > p")!;
    const pick = (cs: CSSStyleDeclaration, props: string[]) => Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
    const box = ["color", "background-color", "padding-top", "padding-right", "padding-bottom", "padding-left", "border-left-width", "border-left-style", "border-left-color", "border-top-left-radius", "font-size", "letter-spacing", "text-transform", "font-style"];
    const pseudo = ["content", "display", "background-color", "width", "height", "color", "border-top-width"];
    const probe = document.createElement("span");
    document.querySelector("[data-lp-root]")!.append(probe);
    // Tailwind の text-white/85 と同じ作り(色の混ぜ方)で、白 85% の計算後の値を得る
    probe.style.color = "color-mix(in oklab, #fff 85%, transparent)";
    const white85 = getComputedStyle(probe).color;
    probe.remove();
    return { look: pick(getComputedStyle(el), box), before: pick(getComputedStyle(el, "::before"), pseudo), after: pick(getComputedStyle(el, "::after"), pseudo), classes: el.className, white85 };
  }, sectionIndex);
}

test.describe("写真の上のメインビジュアル: 英字ラベルの色・札・飾りは PR #14(3677abf)のまま。変わるのは導入文だけ", () => {
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 5 スタイル × 2 種類 × 幅 390・1100`, async ({ page }) => {
      test.setTimeout(90_000);
      await resetPage("styleAll");
      await seedHeroes(style);
      await openPreview(page, 390);
      for (const width of [390, 1100]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(root(page)).toHaveAttribute("data-lp-style", style);
        const ctx = `${style} 幅 ${width}`;
        // 0: 中央寄せ + 写真 / 1: 写真を大きく + 写真 / 2: 中央寄せ + 写真なし
        const centerImg = await labelLook(page, 0);
        const photoImg = await labelLook(page, 1);
        const centerNone = await labelLook(page, 2);
        // 中央寄せ + 写真: 3677abf では写真なしと同じクラス(lp-eyebrow + 補助の色)だった = 色・札の地・線・飾りが、写真なしの英字ラベルと完全に同じ
        expect(centerImg.look, `${ctx} 中央寄せ + 写真: ラベルの色・札`).toEqual(centerNone.look);
        expect(centerImg.before, `${ctx} 中央寄せ + 写真: ::before`).toEqual(centerNone.before);
        expect(centerImg.after, `${ctx} 中央寄せ + 写真: ::after`).toEqual(centerNone.after);
        expect(centerImg.classes).toContain("lp-eyebrow");
        expect(centerImg.classes).not.toContain("text-current");
        // 固定した値(スタイルの標準色): ナチュラル・和は強調色、ポップは札の地と文字色、力強いは赤い棒(文字は fg)
        expect(centerImg.look["color"], `${ctx} ラベルの文字色`).toBe((PINS[style].label as Record<string, string>).color);
        const c = styledColors(style, { kind: "style" });
        if (style === "pop") {
          expect(centerImg.look["background-color"], `${ctx} ポップの札の地`).not.toBe("rgba(0, 0, 0, 0)");
          expect(centerImg.look["padding-left"]).not.toBe("0px");
        }
        if (style === "bold") {
          const bar = centerImg.look["border-left-width"] !== "0px" ? centerImg.look["border-left-color"] : centerImg.before["background-color"];
          expect(bar, `${ctx} 力強いの赤い棒`).toBe(rgb(c.accent));
        }
        // 写真を大きく + 写真: 白 85%。札の地・飾りは無い
        expect(photoImg.look["color"], `${ctx} 写真を大きく: ラベルは白 85%`).toBe(photoImg.white85);
        expect(photoImg.look["background-color"], ctx).toBe("rgba(0, 0, 0, 0)");
        expect(photoImg.look["padding-left"], ctx).toBe("0px");
        expect(photoImg.classes).toContain("lp-latin");
        // 導入文だけが、見出しと同じ色
        const { heroes } = await heroColors(page);
        expect(heroes[0].lead, `${ctx} 中央寄せ + 写真: 導入文は見出しと同じ`).toBe(heroes[0].h1);
        expect(heroes[1].lead, `${ctx} 写真を大きく + 写真: 導入文は見出しと同じ`).toBe(heroes[1].h1);
      }
    });
  }
});

// ---- 5. lp-style.css の計算後の値(宣言の順番で見た目が変わらないことの固定) ----

type Pin = Record<string, unknown>;
/**
 * 書体を端末の書体(ゴシック)にして、色はスタイルの標準色・幅 1100 で測った値(PIN_DUMP=1 で作り直せる)。
 * 値の意味: 見出し・項目の見出し・ボタン(太さ・角・高さ・色)・英字ラベル・番号・数字・ヘッダーの予約ボタン・色帯と帯の上のボタン・カード
 */
const PINS: Record<LpStyleId, Pin> = {
  minimal: {"h1": {"font-weight": "500", "font-size": "48px", "letter-spacing": "3.84px", "line-height": "69.6px"}, "h2": {"font-weight": "500", "font-size": "28px", "letter-spacing": "3.36px", "line-height": "40.6px"}, "h3": {"font-weight": "500", "font-size": "16px"}, "button": {"border-top-left-radius": "0px", "min-height": "48px", "font-weight": "700", "background-color": "rgb(22, 22, 22)", "color": "rgb(255, 255, 255)", "box-shadow": "none", "border-top-width": "0px"}, "label": {"font-size": "12px", "letter-spacing": "3.36px", "text-transform": "uppercase", "font-style": "normal", "color": "rgb(22, 22, 22)"}, "num": {"font-variant-numeric": "tabular-nums", "font-weight": "500"}, "stat": {"font-size": "35.1668px"}, "header": {"border-top-left-radius": "0px", "font-weight": "700", "background-color": "rgb(22, 22, 22)", "color": "rgb(255, 255, 255)"}, "band": {"bg": "rgb(22, 22, 22)", "color": "rgb(255, 255, 255)", "btn": {"background-color": "rgb(255, 255, 255)", "color": "rgb(22, 22, 22)"}}, "card": {"border-top-left-radius": "2px", "border-top-width": "1px", "background-color": "rgba(0, 0, 0, 0)"}},
  natural: {"h1": {"font-weight": "500", "font-size": "52px", "letter-spacing": "3.12px", "line-height": "75.4px"}, "h2": {"font-weight": "500", "font-size": "32px", "letter-spacing": "2.56px", "line-height": "46.4px"}, "h3": {"font-weight": "500", "font-size": "17px"}, "button": {"border-top-left-radius": "999px", "min-height": "48px", "font-weight": "700", "background-color": "rgb(107, 79, 58)", "color": "rgb(255, 255, 255)", "box-shadow": "none", "border-top-width": "0px"}, "label": {"font-size": "15px", "letter-spacing": "2.4px", "text-transform": "none", "font-style": "italic", "color": "rgb(107, 79, 58)"}, "num": {"font-variant-numeric": "tabular-nums", "font-weight": "500"}, "stat": {"font-size": "35.1668px"}, "header": {"border-top-left-radius": "999px", "font-weight": "700", "background-color": "rgb(107, 79, 58)", "color": "rgb(255, 255, 255)"}, "band": {"bg": "rgb(107, 79, 58)", "color": "rgb(255, 255, 255)", "btn": {"background-color": "rgb(255, 255, 255)", "color": "rgb(107, 79, 58)"}}, "card": {"border-top-left-radius": "14px", "border-top-width": "0px", "background-color": "rgb(241, 235, 225)"}},
  pop: {"h1": {"font-weight": "700", "font-size": "64px", "letter-spacing": "1.28px", "line-height": "86.4px"}, "h2": {"font-weight": "700", "font-size": "40px", "letter-spacing": "0.8px", "line-height": "54px"}, "h3": {"font-weight": "700", "font-size": "18px"}, "button": {"border-top-left-radius": "999px", "min-height": "48px", "font-weight": "700", "background-color": "rgb(194, 65, 12)", "color": "rgb(255, 255, 255)", "box-shadow": "rgb(42, 33, 24) 3px 3px 0px 0px", "border-top-width": "2px"}, "label": {"font-size": "12px", "letter-spacing": "1.2px", "text-transform": "none", "font-style": "normal", "color": "rgb(194, 65, 12)"}, "num": {"font-variant-numeric": "tabular-nums", "font-weight": "600"}, "stat": {"font-size": "35.1668px"}, "header": {"border-top-left-radius": "999px", "font-weight": "700", "background-color": "rgb(194, 65, 12)", "color": "rgb(255, 255, 255)"}, "band": {"bg": "rgb(194, 65, 12)", "color": "rgb(255, 255, 255)", "btn": {"background-color": "rgb(255, 255, 255)", "color": "rgb(194, 65, 12)"}}, "card": {"border-top-left-radius": "24px", "border-top-width": "2px", "background-color": "rgb(255, 239, 201)"}},
  classic: {"h1": {"font-weight": "700", "font-size": "40px", "letter-spacing": "4px", "line-height": "60px"}, "h2": {"font-weight": "700", "font-size": "30px", "letter-spacing": "4.2px", "line-height": "45px"}, "h3": {"font-weight": "700", "font-size": "17px"}, "button": {"border-top-left-radius": "2px", "min-height": "48px", "font-weight": "600", "background-color": "rgb(138, 42, 37)", "color": "rgb(255, 255, 255)", "box-shadow": "none", "border-top-width": "0px"}, "label": {"font-size": "13px", "letter-spacing": "2.6px", "text-transform": "none", "font-style": "italic", "color": "rgb(138, 42, 37)"}, "num": {"font-variant-numeric": "tabular-nums", "font-weight": "500"}, "stat": {"font-size": "35.1668px"}, "header": {"border-top-left-radius": "2px", "font-weight": "600", "background-color": "rgb(138, 42, 37)", "color": "rgb(255, 255, 255)"}, "band": {"bg": "rgb(138, 42, 37)", "color": "rgb(255, 255, 255)", "btn": {"background-color": "rgb(255, 255, 255)", "color": "rgb(138, 42, 37)"}}, "card": {"border-top-left-radius": "0px", "border-top-width": "1px", "background-color": "rgb(235, 226, 208)"}},
  bold: {"h1": {"font-weight": "900", "font-size": "56px", "letter-spacing": "normal", "line-height": "72.8px"}, "h2": {"font-weight": "900", "font-size": "40px", "letter-spacing": "0.4px", "line-height": "52px"}, "h3": {"font-weight": "900", "font-size": "17px"}, "button": {"border-top-left-radius": "4px", "min-height": "48px", "font-weight": "900", "background-color": "rgb(179, 38, 30)", "color": "rgb(255, 255, 255)", "box-shadow": "none", "border-top-width": "0px"}, "label": {"font-size": "12px", "letter-spacing": "1.44px", "text-transform": "uppercase", "font-style": "normal", "color": "rgb(17, 20, 24)"}, "num": {"font-variant-numeric": "tabular-nums", "font-weight": "600"}, "stat": {"font-size": "35.1668px"}, "header": {"border-top-left-radius": "4px", "font-weight": "700", "background-color": "rgb(179, 38, 30)", "color": "rgb(255, 255, 255)"}, "band": {"bg": "rgb(179, 38, 30)", "color": "rgb(255, 255, 255)", "btn": {"background-color": "rgb(255, 255, 255)", "color": "rgb(179, 38, 30)"}}, "card": {"border-top-left-radius": "4px", "border-top-width": "4px", "background-color": "rgb(238, 240, 243)"}},
};
/** 5 スタイルの、主な要素の計算後の値。値の出どころは core/style.ts のトークン(期待値は、そこから求める) */
test.describe("lp-style.css: 主な要素の計算後の値を固定する(5 スタイル・幅 1100)", () => {
  const SEC_PIN: [LpSectionType, string][] = [
    ["hero", "center"],
    ["concept", "center"],
    ["flow", "vertical"],
    ["price", "list"],
    ["stats", "row"],
    ["reasons", "cards"],
    ["cta", "band"],
  ];
  for (const style of LP_STYLE_IDS) {
    test(`${style}`, async ({ page }) => {
      test.setTimeout(90_000);
      await resetPage("styleAll");
      await seed({ style, color: { kind: "style" }, font: "sans" }, { sections: SEC_PIN, header: true });
      await openPreview(page);
      const s = LP_STYLES[style];
      const c = styledColors(style, { kind: "style" });
      const got = await page.evaluate(() => {
        const first = (sel: string) => document.querySelector(sel);
        const cs = (el: Element | null) => (el ? getComputedStyle(el) : null);
        const pick = (el: Element | null, props: string[]) => Object.fromEntries(props.map((p) => [p, cs(el)?.getPropertyValue(p) ?? "(none)"]));
        const sections = [...document.querySelectorAll("[data-lp-root] section")];
        const band = sections[sections.length - 1];
        return {
          h1: pick(first("[data-lp-root] h1"), ["font-weight", "font-size", "letter-spacing", "line-height"]),
          h2: pick(first("[data-lp-root] section:nth-of-type(2) h2, [data-lp-root] h2"), ["font-weight", "font-size", "letter-spacing", "line-height"]),
          h3: pick(first("[data-lp-root] .lp-h3"), ["font-weight", "font-size"]),
          button: pick(first("[data-lp-root] a[data-lp-btn][data-lp-k~='btn']"), ["border-top-left-radius", "min-height", "font-weight", "background-color", "color", "box-shadow", "border-top-width"]),
          label: pick(first("[data-lp-root] .lp-eyebrow"), ["font-size", "letter-spacing", "text-transform", "font-style", "color"]),
          num: pick(first("[data-lp-root] .lp-latin"), ["font-variant-numeric", "font-weight"]),
          stat: pick(first("[data-lp-root] .lp-stat"), ["font-size"]),
          header: pick(first("[data-lp-root] .lp-header-cta"), ["border-top-left-radius", "font-weight", "background-color", "color"]),
          band: { bg: cs(band)!.backgroundColor, color: cs(band)!.color, btn: pick(band.querySelector("a[data-lp-btn]"), ["background-color", "color"]) },
          card: pick(first("[data-lp-root] [data-lp-k~='card'], [data-lp-root] [data-lp-k~='flush']"), ["border-top-left-radius", "border-top-width", "background-color"]),
        };
      });
      const px = (n: number) => `${n}px`;
      expect(got.h2["font-weight"], "h2 太さ").toBe(String(s.weight.head));
      expect(got.h2["font-size"], "h2 大きさ").toBe(s.size.h2.startsWith("clamp") ? got.h2["font-size"] : s.size.h2);
      expect(got.h1["font-weight"], "h1 太さ").toBe(String(s.weight.head));
      expect(got.h3["font-weight"], "項目の見出し 太さ").toBe(String(s.weight.head));
      expect(got.button["border-top-left-radius"], "ボタンの角").toBe(s.radius.btn >= 999 ? "999px" : px(s.radius.btn));
      expect(got.button["min-height"], "ボタンの高さ").toBe("48px");
      expect(got.button["font-weight"], "ボタンの太さ").toBe(style === "bold" ? "900" : String(s.weight.strong));
      expect(got.button["background-color"], "ボタンの地").toBe(rgb(c.accent));
      expect(got.button.color, "ボタンの文字").toBe(rgb(c.accentFg));
      expect(got.label["font-size"], "英字ラベルの大きさ").toBeTruthy();
      expect(got.label["text-transform"], "英字ラベルの大文字").toBe(s.deco.labelCase === "upper" ? "uppercase" : "none");
      expect(got.label.color === rgb(c.accentText) || got.label.color === rgb(c.fg), `英字ラベルの色 ${got.label.color}`).toBe(true);
      expect(got.num["font-variant-numeric"], "番号の数字").toContain("tabular-nums");
      expect(got.header["border-top-left-radius"], "ヘッダーの予約ボタンの角").toBe(s.radius.btn >= 999 ? "999px" : px(s.radius.btn));
      expect(got.header["font-weight"], "ヘッダーの予約ボタンの太さ").toBe(String(s.weight.strong));
      expect(got.header["background-color"], "ヘッダーの予約ボタンの地").toBe(rgb(c.accent));
      expect(got.header.color, "ヘッダーの予約ボタンの文字").toBe(rgb(c.accentFg));
      expect(got.band.bg, "色帯の地").toBe(rgb(c.accent));
      expect(got.band.color, "色帯の文字(accentFg・不透明 100%)").toBe(rgb(c.accentFg));
      expect(got.band.btn["background-color"], "色帯の上のボタンの地").toBe(rgb(c.accentFg));
      expect(got.band.btn.color, "色帯の上のボタンの文字").toBe(rgb(c.accent));
      expect(got.card["border-top-left-radius"], "カードの角").toBe(px(s.radius.card));
      // 全体を、書き写した値(PINS)としても固定する(宣言の順番が変わって、どれかが変わったら落ちる)。値を作り直すとき: PIN_DUMP=1 で、この値を出す
      if (process.env.PIN_DUMP) console.log(`PIN ${style} ${JSON.stringify(got)}`);
      else expect(got).toEqual(PINS[style]);
    });
  }
});
