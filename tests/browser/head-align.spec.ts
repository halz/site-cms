// 見出しの型(P6b)の英字ラベルの寄せ: 見出しが中央のスタイル(ミニマル・ナチュラル・ポップ・和)では、英字ラベル(自動で入るもの・欄に入れたもの・和の「其の◯」を含む箱)も、見出しと同じ中央にそろう。
// 見出しが左の配置(アクセスの 2 段の左・基本情報・力強い)は、英字ラベルの左端が見出しの左端と同じ。
// 英字ラベルを持つ全種類 × 全デザイン案 × 5 スタイル × 幅 320・390・1100・1920 を、本物の Chromium で測る(中心・左端のずれ)。
import type { Page } from "@playwright/test";
import { CHAPTERS } from "@/lp/core/chapters";
import { LP_SECTION_TYPES, LP_SECTIONS, type LpSectionType } from "@/lp/core/doc";
import { LP_PRESET_IDS, LP_STYLE_IDS } from "@/lp/core/style";
import { expect, openDb, resetPage, test } from "./fixtures";
import { install, preview, sec } from "./rhythm-docs";

const THEME = (style: string) => ({ style, color: { kind: "style" }, density: "normal", font: "sans" });
const TYPES = LP_SECTION_TYPES.filter((t) => CHAPTERS[t].label !== null);
const WIDTHS = [320, 390, 1100, 1920] as const;
const tag = (t: LpSectionType, v: string) => `T-${t}-${v}`;

/** 1 ページに入れるセクションの数(セクション数の上限があるので、全部の種類 × デザイン案は、いくつかのページに分けて入れる) */
const CHUNK = 18;
const PIXEL = "/site-assets/00000000000000000000000000000001";
const sections = (eyebrow: string | null) =>
  TYPES.flatMap((type) =>
    LP_SECTIONS[type].variants.map((v) => {
      const patch: Record<string, unknown> = type === "campaign" ? { title: tag(type, v.id) } : { heading: tag(type, v.id) };
      // 中身が空だと出ない種類には、中身を入れる
      if (type === "gallery") patch.images = Array.from({ length: 4 }, () => ({ src: PIXEL, caption: "" }));
      if (type === "voices") patch.items = Array.from({ length: 3 }, (_, i) => ({ text: "とても良かったです。", name: `お客様 ${i + 1}`, attribute: "" }));
      // SNS・動画は、表示できる項目が 1 つも無いと出ない。アカウントの行き先だけ(外の表示を読み込まない)を入れる
      if (type === "sns")
        patch.items = [
          { kind: "x", url: "https://x.com/sample_shop", title: "" },
          { kind: "youtube", url: "https://www.youtube.com/@sampleshop", title: "" },
          { kind: "tiktok", url: "https://www.tiktok.com/@sample.shop", title: "" },
        ];
      if (eyebrow !== null) patch.eyebrow = eyebrow;
      return sec(type, `a-${type}-${v.id}`, v.id, patch);
    }),
  );
const chunks = <T,>(xs: T[]): T[][] => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));

/** お店の設定(店名・電話・住所)を入れる(アクセス・地図が出る)。終わったら元に戻す */
let shopBefore: string | null | undefined;
async function useShop() {
  const c = await openDb();
  const r = await c.execute("select value from settings where key = 'shop'");
  if (shopBefore === undefined) shopBefore = r.rows.length ? String(r.rows[0].value) : null;
  const value = JSON.stringify({ ...(r.rows.length ? (JSON.parse(String(r.rows[0].value)) as object) : {}), shopName: "テスト店", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" });
  await c.execute({ sql: "insert into settings (key, value) values ('shop', ?) on conflict(key) do update set value = excluded.value", args: [value] });
  c.close();
}
test.afterEach(async () => {
  if (shopBefore === undefined) return;
  const c = await openDb();
  if (shopBefore === null) await c.execute("delete from settings where key = 'shop'");
  else await c.execute({ sql: "update settings set value = ? where key = 'shop'", args: [shopBefore] });
  c.close();
  shopBefore = undefined;
});

type Row = { key: string; align: string; eyebrowW: number; dc: number; dl: number; tooWide: boolean };
const measure = (page: Page) =>
  page.evaluate(() => {
    const rows: { key: string; align: string; eyebrowW: number; dc: number; dl: number; tooWide: boolean }[] = [];
    for (const h of document.querySelectorAll<HTMLElement>("[data-lp-root] h2, [data-lp-root] h3")) {
      const key = h.textContent ?? "";
      if (!key.startsWith("T-")) continue;
      const section = h.closest("section");
      const eb = section?.querySelector<HTMLElement>(".lp-eyebrow");
      if (!eb) continue;
      const a = eb.getBoundingClientRect();
      const b = h.getBoundingClientRect();
      const align = getComputedStyle(h).textAlign;
      rows.push({ key, align, eyebrowW: a.width, dc: Math.abs(a.left + a.width / 2 - (b.left + b.width / 2)), dl: Math.abs(a.left - b.left), tooWide: a.right > document.documentElement.clientWidth + 0.5 });
    }
    return rows;
  });

test.describe("英字ラベルの寄せ(見出しと同じ中央・同じ左端)", () => {
  for (const [name, eyebrow] of [["自動のラベル", null], ["欄に入れたラベル", "ABOUT US"]] as const) {
    test(`${name}: 全種類 × 全デザイン案 × 5 スタイル × 幅 320・390・1100・1920`, async ({ page }) => {
      test.setTimeout(420_000);
      await resetPage("styleAll");
      let checked = 0;
      const seen = new Set<string>();
      const worst: Record<string, number> = {};
      await useShop();
      for (const style of LP_STYLE_IDS) {
        for (const chunk of chunks(sections(eyebrow))) {
          await install("styleAll", chunk, THEME(style));
          for (const width of WIDTHS) {
            await preview(page, "styleAll", width);
            const rows: Row[] = await measure(page);
            for (const r of rows) {
              const where = `${style} ${width} ${r.key}(見出し ${r.align})`;
              const centered = r.align === "center";
              // 見出しが中央 = ラベルの箱も中央(1px 以内)。左 = 左端が同じ(1px 以内)
              if (centered) expect(r.dc, `${where}: ラベルと見出しの中心のずれ`).toBeLessThanOrEqual(1);
              else expect(r.dl, `${where}: ラベルと見出しの左端のずれ`).toBeLessThanOrEqual(1);
              expect(r.tooWide, `${where}: 画面の右へはみ出さない`).toBe(false);
              const k = `${style}/${centered ? "中央" : "左"}`;
              worst[k] = Math.max(worst[k] ?? 0, centered ? r.dc : r.dl);
              seen.add(r.key.split("-")[1]);
              checked++;
            }
          }
        }
      }
      // 空のページを測って通ってしまわないよう、測った数と種類を確かめる(中身のある種類だけが出る。あとの項目の数が多いので、下限は控えめ)
      // データの元(スタッフ・口コミ・Instagram)が無い版の種類(staff・reviews・instagram)は、中身が無く出ない
      expect([...seen].sort(), "測れた種類").toEqual(TYPES.filter((t) => !["staff", "reviews", "instagram"].includes(t)).sort());
      expect(checked).toBeGreaterThan(5 * 4 * 25);
      test.info().annotations.push({ type: "最大のずれ(px)", description: JSON.stringify(worst) });
    });
  }
});

// ---- 色の帯の上の章の番号(和の「其の一」・力強いの「01」): 帯の地との差が 4.5 以上・不透明 100% ----

type Rgba = { r: number; g: number; b: number; a: number };
test.describe("章の番号の色(帯・面の上で読める)", () => {
  const COLORS: ({ kind: "preset"; id: string } | { kind: "brand"; hex: string })[] = [
    ...LP_PRESET_IDS.map((id) => ({ kind: "preset" as const, id })),
    ...["#ffffff", "#ffd400", "#fb8c00", "#1f3a68"].map((hex) => ({ kind: "brand" as const, hex })),
  ];
  const read = (page: Page) =>
    page.evaluate(() => {
      // 色の文字(rgb(...)・color(srgb ...))を 0〜1 の値にする
      const parse = (c: string) => {
        const n = (c.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
        const srgb = c.startsWith("color(");
        const k = srgb ? 1 : 255;
        return { r: n[0] / k, g: n[1] / k, b: n[2] / k, a: n.length > 3 ? n[3] : 1 };
      };
      const bgOf = (el: Element) => {
        for (let e: Element | null = el; e; e = e.parentElement) {
          const c = parse(getComputedStyle(e).backgroundColor);
          if (c.a > 0.99) return c;
        }
        return { r: 1, g: 1, b: 1, a: 1 };
      };
      const out: { key: string; fg: Rgba; bg: Rgba; band: boolean }[] = [];
      for (const eb of document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-ch] .lp-eyebrow")) {
        const cs = getComputedStyle(eb, "::before");
        if (cs.content === "none" || cs.content === "normal") continue;
        const sec = eb.closest("section");
        out.push({ key: sec?.querySelector("h2, h3")?.textContent ?? "", fg: parse(cs.color), bg: bgOf(eb), band: eb.classList.contains("text-current") });
      }
      return out;
    });
  const lum = (c: Rgba) => {
    const f = (x: number) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a: Rgba, b: Rgba) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  for (const style of ["classic", "bold"] as const) {
    test(`${style}: 全種類 × 全デザイン案 × プリセット 8 色 + 白・黄・オレンジ・紺 で、番号と地の差が 4.5 以上・不透明`, async ({ page }) => {
      test.setTimeout(420_000);
      await resetPage("styleAll");
      let bands = 0;
      let all = 0;
      let min = 99;
      await useShop();
      for (const color of COLORS) {
        for (const chunk of chunks(sections(null))) {
          await install("styleAll", chunk, { ...THEME(style), color });
          await preview(page, "styleAll", 1100);
          for (const r of await read(page)) {
            const where = `${style} ${JSON.stringify(color)} ${r.key}${r.band ? "(帯)" : ""}`;
            expect(r.fg.a, `${where}: 番号は不透明`).toBeGreaterThan(0.99);
            const c = ratio(r.fg, r.bg);
            expect(c, `${where}: 番号と地の差`).toBeGreaterThanOrEqual(4.5);
            min = Math.min(min, c);
            all++;
            if (r.band) bands++;
          }
        }
      }
      // 帯の上の番号を、測っている(色の帯のデザインがページにある)
      expect(bands, "帯の上の番号の数").toBeGreaterThan(0);
      expect(all).toBeGreaterThan(12 * 10);
      test.info().annotations.push({ type: "最小のコントラスト", description: `${min.toFixed(2)}(帯 ${bands} / 全体 ${all})` });
    });
  }
});

// ---- 料金(写真つき): 奇数の最後の 1 枚は、全幅にせず、ほかと同じ幅で中央(P6b F2) ----

test.describe("料金の写真カード: 奇数の最後の 1 枚", () => {
  const row = (i: number) => ({ name: `品目 ${i}`, price: "¥1,000", from: false, unit: "", duration: "", desc: "", tag: "", photo: null });
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 行 1〜6 個(PC 1100・1920)。最後の 1 枚の幅は、ほかと同じ。奇数のときは、列の中央`, async ({ page }) => {
      test.setTimeout(120_000);
      await resetPage("styleAll");
      const docs = [1, 2, 3, 4, 5, 6].map((n) => sec("price", `p${n}`, "photo", { heading: `P-${n}`, categories: [{ name: "A", note: "", rows: Array.from({ length: n }, (_, i) => row(i + 1)) }] }));
      await install("styleAll", docs, THEME(style));
      for (const width of [1100, 1920]) {
        await preview(page, "styleAll", width);
        const got = await page.evaluate(() =>
          [...document.querySelectorAll("[data-lp-root] section")].flatMap((section) => {
            const h = section.querySelector("h2")?.textContent ?? "";
            const grid = section.querySelector<HTMLElement>("[data-lp-cols]");
            if (!h.startsWith("P-") || !grid) return [];
            const g = grid.getBoundingClientRect();
            return [{ n: Number(h.slice(2)), cols: Number(grid.dataset.lpCols), gridCenter: g.left + g.width / 2, gridW: g.width, cards: [...grid.children].map((c) => { const r = c.getBoundingClientRect(); return { w: r.width, center: r.left + r.width / 2, top: r.top }; }) }];
          }),
        );
        expect(got.map((x) => x.n), `${style} ${width}: 6 つの料金が出る`).toEqual([1, 2, 3, 4, 5, 6]);
        for (const g of got) {
          const where = `${style} ${width} 行 ${g.n}`;
          expect(g.cards).toHaveLength(g.n);
          if (g.n <= 1) continue;
          const first = g.cards[0].w;
          // 全部のカードが同じ幅(最後の 1 枚が全幅にならない)
          for (const c of g.cards) expect(Math.abs(c.w - first), `${where}: カードの幅がそろう`).toBeLessThanOrEqual(1);
          expect(first, `${where}: 全幅(${g.gridW})にならない`).toBeLessThan(g.gridW * 0.6);
          // 奇数の最後は、前の段の 2 枚の真ん中(= 格子の中央)
          if (g.n % 2 === 1) expect(Math.abs(g.cards[g.n - 1].center - g.gridCenter), `${where}: 最後の 1 枚が中央`).toBeLessThanOrEqual(1);
        }
      }
    });
  }
});
