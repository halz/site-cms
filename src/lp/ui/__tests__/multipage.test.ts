// 複数ページ(サイト共通のナビ・フッター)の表示を固定するテスト。
// - ページ 1 つのサイト・保存済みのページは、これまでと 1 バイトも変わらない(site を渡さない出力と、ページ内のリンクを渡した出力が同じ)
// - ページ間のナビでは、<main>・「本文へ移動」・現在地(aria-current)・フッターの 4 つの形が出る
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_FIXED_CTA, LP_PALETTES, LP_PALETTE_IDS, type LpDoc } from "@/lp/core/doc";
import { allTypesDoc, EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { DEFAULT_LP_SITE, type LpNavPage, type LpSiteView, resolveNav } from "@/lp/core/site";
import { LpView } from "../lp-view";

const pages: LpNavPage[] = [
  { id: 1, slug: "top", title: "トップ", isHome: true, published: true },
  { id: 2, slug: "menu", title: "メニュー・料金", isHome: false, published: true },
  { id: 3, slug: "about", title: "お店について", isHome: false, published: true },
  { id: 4, slug: "draft", title: "準備中", isHome: false, published: false },
];
const site = { ...DEFAULT_LP_SITE, nav: { ...DEFAULT_LP_SITE.nav, items: [{ to: "page:2", label: "" }, { to: "page:3", label: "" }, { to: "page:4", label: "" }] } };
const view = (currentId: number, opts: { preview?: boolean } = {}): LpSiteView => ({ nav: resolveNav(site, pages, currentId, opts), footer: site.footer });
const render = (doc: LpDoc, data = FULL_DATA, s?: LpSiteView, motion = true) => renderToStaticMarkup(createElement(LpView, { doc, data, motion, ...(s ? { site: s } : {}) }));

const docs = {
  standard: allTypesDoc("standard"),
  parallax: allTypesDoc("parallax"),
  fixedBottom: { ...allTypesDoc("standard"), fixedCta: { ...DEFAULT_LP_FIXED_CTA, mode: "bottom" as const } },
  noHeader: { ...allTypesDoc("standard"), header: { ...allTypesDoc("standard").header, enabled: false } },
};

describe("ページ 1 つのサイトは、これまでと同じ出力", () => {
  const onePage = resolveNav(site, [pages[0], { ...pages[1], published: false }], 1);
  it("公開ページが 1 つなら、ナビはページ内のリンク(anchors)", () => expect(onePage.mode).toBe("anchors"));
  it.each(Object.keys(docs) as (keyof typeof docs)[])("%s: site を渡さない出力と 1 バイトも違わない", (name) => {
    const before = render(docs[name]);
    expect(render(docs[name], FULL_DATA, { nav: onePage, footer: site.footer })).toBe(before);
    // ナビの設定が「ページの中のリンク」でも同じ
    expect(render(docs[name], FULL_DATA, { nav: resolveNav({ ...site, nav: { ...site.nav, kind: "anchors" } }, pages, 1), footer: site.footer })).toBe(before);
  });
  it("お店の情報が空でも同じ(フッターが出ない・これまでの条件のまま)", () => {
    const before = render(docs.standard, EMPTY_DATA);
    expect(render(docs.standard, EMPTY_DATA, { nav: onePage, footer: site.footer })).toBe(before);
    expect(before).not.toContain("<footer");
  });
  it("ページ内のリンクの出力には、複数ページ用の印が出ない", () => {
    const html = render(docs.standard);
    for (const mark of ["lp-main", "lp-skip", "data-pages", "lp-header-pnav", "data-lp-footer", "<main"]) expect(html).not.toContain(mark);
  });
});

describe("ページ間のナビ", () => {
  const nav = view(2);
  const html = render(docs.standard, FULL_DATA, nav);
  it("mode = pages(公開 3 ページ。下書きは出ない)", () => {
    expect(nav.nav.mode).toBe("pages");
    expect(nav.nav.items.map((i) => i.label)).toEqual(["ホーム", "メニュー・料金", "お店について"]);
    expect(html).not.toContain("準備中");
  });
  it("<main>・「本文へ移動」・行き先の目印がある", () => {
    expect(html).toContain("<main");
    expect(html).toContain('href="#lp-main"');
    expect(html).toContain("本文へ移動");
    expect(html).toContain('id="lp-main"');
  });
  it("現在のページだけに aria-current が付く(PC の並び・メニューの面・フッターの一覧の 3 か所)", () => {
    const current = [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
    expect(current.length).toBe(3);
    for (const a of current) expect(a).toContain('href="/menu"');
  });
  it("ホームは / へ、ほかは /<URL 名> へ。ページ内のリンク(#lp-sec-…)は出ない", () => {
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/about"');
    expect(html).not.toMatch(/lp-header-(?:plink|sheet)[^>]*href="#lp-sec/);
  });
  it("現在のページがナビに無いページ(下書き・ナビの外)では、aria-current が出ない", () => {
    const other = render(docs.standard, FULL_DATA, view(99));
    expect(other).not.toContain("aria-current");
  });
  it("position: fixed を使わない(LpRoot が container なので、固定すると位置がずれる)", () => {
    expect(html).not.toMatch(/class="[^"]*(?:^|\s)fixed(?:\s|")/);
    expect(html).not.toContain("position:fixed");
  });
  it("パララックスでも出る(<main> では包まない・本文の目印は出る)", () => {
    const p = render(docs.parallax, FULL_DATA, nav);
    expect(p).toContain("本文へ移動");
    expect(p).toContain('id="lp-main"');
    expect(p).not.toContain("<main");
  });
  it("ヘッダーを出さないページでは、ナビも「本文へ移動」も出ない", () => {
    const h = render(docs.noHeader, FULL_DATA, nav);
    expect(h).not.toContain("本文へ移動");
    expect(h).not.toContain("lp-header-pnav");
  });
  it("プレビューでは、行き先が /admin/lp-preview/<id> で、下書きのページに「未公開」が付く(公開ページには出ない)", () => {
    const pv = render(docs.standard, FULL_DATA, view(1, { preview: true }));
    expect(pv).toContain('href="/admin/lp-preview/2"');
    expect(pv).toContain("未公開");
    expect(html).not.toContain("未公開");
  });
  it("ナビの数・文字数で、横並びの目安(fit)が変わる", () => {
    expect(nav.nav.fit).toBe("md");
    const long = resolveNav({ ...site, nav: { ...site.nav, items: Array.from({ length: 7 }, (_, i) => ({ to: `page:${i + 2}`, label: "" })) } }, [pages[0], ...Array.from({ length: 7 }, (_, i) => ({ id: i + 2, slug: `p${i}`, title: `ページ${i}`, isHome: false, published: true }))], 1);
    expect(long.fit).toBe("menu");
  });
});

describe("フッター", () => {
  const withFooter = (data = FULL_DATA) => render(docs.standard, data, view(1));
  it("店舗情報・ページ一覧・SNS があれば rich", () => expect(withFooter()).toContain('data-lp-footer="rich"'));
  it("店舗情報が空でも、ページの一覧があれば出る(1 ページのときの「空のフッターは出さない」は変わらない)", () => {
    const html = render(docs.standard, EMPTY_DATA, view(1));
    expect(html).toContain("<footer");
    expect(html).toContain('aria-label="ページ一覧"');
  });
  it("ページ一覧にも、現在のページの aria-current が付く", () => {
    const html = withFooter();
    expect(html.match(/aria-current="page"/g)?.length).toBeGreaterThanOrEqual(3);
  });
  it("ページの一覧をオフにすると、一覧は出ない", () => {
    const off = { nav: view(1).nav, footer: { ...site.footer, pages: false } };
    expect(render(docs.standard, FULL_DATA, off)).not.toContain('aria-label="ページ一覧"');
  });
  it("何も出すものが無ければ、フッターごと出ない", () => {
    const none = { nav: view(1).nav, footer: { pages: false, hours: false, sns: false, note: "" } };
    expect(render(docs.standard, EMPTY_DATA, none)).not.toContain("<footer");
  });
});

// ---- 色(5 配色すべてで、文字と背景のコントラストが足りる) ----
const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** fg を alpha の割合で bg に混ぜた色 */
const mix = (fg: string, bg: string, alpha: number) => rgb(fg).map((v, i) => v * alpha + rgb(bg)[i] * (1 - alpha));

describe.each(LP_PALETTE_IDS)("配色 %s のコントラスト(4.5:1 以上)", (id) => {
  const p = LP_PALETTES[id];
  it("フッターの補助の文字(文字色を地に 72% 混ぜた色)が、フッターの地(surface)の上で読める", () => expect(ratio(mix(p.fg, p.surface, 0.72), rgb(p.surface))).toBeGreaterThanOrEqual(4.5));
  it("ナビのリンク(文字色 82%)が、ヘッダーの地(bg)の上で読める", () => expect(ratio(mix(p.fg, p.bg, 0.82), rgb(p.bg))).toBeGreaterThanOrEqual(4.5));
  it("現在のページのリンク(強調の色 78% + 文字色 22%)が、ヘッダーの地(bg)の上で読める", () => expect(ratio(mix(p.accent, p.fg, 0.78), rgb(p.bg))).toBeGreaterThanOrEqual(4.5));
  it("メニューの面でも同じ(地は bg)", () => expect(ratio(mix(p.accent, p.fg, 0.78), rgb(p.bg))).toBeGreaterThanOrEqual(4.5));
});
