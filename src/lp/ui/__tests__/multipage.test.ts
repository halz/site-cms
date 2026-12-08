// 複数ページ(サイト共通のナビ・フッター)の表示を固定するテスト。
// - ページ 1 つのサイト・保存済みのページは、これまでと 1 バイトも変わらない(site を渡さない出力と、ページ内のリンクを渡した出力が同じ)
// - ページ間のナビでは、<main>・「本文へ移動」・現在地(aria-current)・フッターの 4 つの形が出る
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LP_FIXED_CTA, LP_PALETTES, LP_PALETTE_IDS, type LpDoc, siteHeaderOf } from "@/lp/core/doc";
import { allTypesDoc, EMPTY_DATA, FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { buildSiteView, DEFAULT_LP_SITE, isSharedSite, type LpNavPage, type LpSiteHeader, type LpSiteView, resolveNav } from "@/lp/core/site";
import { LpView } from "../lp-view";

const pages: LpNavPage[] = [
  { id: 1, slug: "top", title: "トップ", isHome: true, published: true },
  { id: 2, slug: "menu", title: "メニュー・料金", isHome: false, published: true },
  { id: 3, slug: "about", title: "お店について", isHome: false, published: true },
  { id: 4, slug: "draft", title: "準備中", isHome: false, published: false },
];
const site = { ...DEFAULT_LP_SITE, nav: { ...DEFAULT_LP_SITE.nav, items: [{ to: "page:2", label: "" }, { to: "page:3", label: "" }, { to: "page:4", label: "" }] } };
const view = (currentId: number, opts: { preview?: boolean } = {}): LpSiteView => ({ nav: resolveNav(site, pages, currentId, opts), footer: site.footer, shared: true });
const render = (doc: LpDoc, data = FULL_DATA, s?: LpSiteView, motion = true) => renderToStaticMarkup(createElement(LpView, { doc, data, motion, ...(s ? { site: s } : {}) }));

const docs = {
  standard: allTypesDoc("standard"),
  parallax: allTypesDoc("parallax"),
  fixedBottom: { ...allTypesDoc("standard"), fixedCta: { ...DEFAULT_LP_FIXED_CTA, mode: "bottom" as const } },
  noHeader: { ...allTypesDoc("standard"), header: { ...allTypesDoc("standard").header, enabled: false } },
};

const baseHeader = siteHeaderOf(allTypesDoc("standard").header);
/** 共通のヘッダー: 浮かせる形・電話ボタンあり(ページの doc.header とは違う見た目) */
const sharedHeader: LpSiteHeader = { ...baseHeader, enabled: true, style: "float", show: "always", phone: true };

describe("ページ 1 つのサイトは、これまでと同じ出力", () => {
  const onePage = resolveNav(site, [pages[0], { ...pages[1], published: false }], 1);
  it("公開ページが 1 つなら、ナビはページ内のリンク(anchors)", () => expect(onePage.mode).toBe("anchors"));
  it.each(Object.keys(docs) as (keyof typeof docs)[])("%s: site を渡さない出力と 1 バイトも違わない", (name) => {
    const before = render(docs[name]);
    expect(render(docs[name], FULL_DATA, { nav: onePage, footer: site.footer, shared: false })).toBe(before);
    // ナビの設定が「ページの中のリンク」でも同じ(公開ページが 1 つのまま)
    const one = [pages[0], { ...pages[1], published: false }];
    expect(render(docs[name], FULL_DATA, buildSiteView({ ...site, nav: { ...site.nav, kind: "anchors" } }, one, 1, { saved: true, homeHeader: null }))).toBe(before);
    // buildSiteView を通しても同じ(共通のヘッダーを設定していても、1 ページなら効かない)
    const shared = { ...site, header: sharedHeader };
    expect(render(docs[name], FULL_DATA, buildSiteView(shared, one, 1, { saved: true, homeHeader: null }))).toBe(before);
  });
  it("お店の情報が空でも同じ(フッターが出ない・これまでの条件のまま)", () => {
    const before = render(docs.standard, EMPTY_DATA);
    expect(render(docs.standard, EMPTY_DATA, { nav: onePage, footer: site.footer, shared: false })).toBe(before);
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
  it("「本文へ移動」の行き先は、支援技術から隠さない(aria-hidden を付けない)", () => {
    for (const h of [html, render(docs.parallax, FULL_DATA, nav)]) {
      const target = h.match(/<span [^>]*id="lp-main"[^>]*>/)?.[0] ?? "";
      expect(target).not.toBe("");
      expect(target).not.toContain("aria-hidden");
      expect(target).toContain('tabindex="-1"');
    }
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

describe("ヘッダーの見た目は、複数ページならサイト共通", () => {
  const a = { ...allTypesDoc("standard"), header: { ...allTypesDoc("standard").header, enabled: true, style: "bar" as const, phone: false } };
  const b = { ...allTypesDoc("standard"), header: { ...allTypesDoc("standard").header, enabled: false, phone: false } };
  const withShared = { ...site, header: sharedHeader };
  const headerOf = (html: string) => html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? "";
  it("lp-site の共通設定があれば、doc.header が違う 2 ページでも同じヘッダー(ページ別の「出さない」も効かない)", () => {
    const ha = headerOf(render(a, FULL_DATA, buildSiteView(withShared, pages, 2, { saved: true, homeHeader: null })));
    const hb = headerOf(render(b, FULL_DATA, buildSiteView(withShared, pages, 2, { saved: true, homeHeader: null })));
    expect(ha).not.toBe("");
    expect(hb).toBe(ha);
    expect(ha).toContain("tel:");
    expect(headerOf(render(a, FULL_DATA))).not.toContain("tel:");
  });
  it("共通設定が無ければ、ホームの公開中のヘッダー → 無ければ既定", () => {
    const home = siteHeaderOf({ ...a.header, phone: true });
    const fromHome = render(b, FULL_DATA, buildSiteView(site, pages, 2, { saved: true, homeHeader: home }));
    expect(headerOf(fromHome)).toContain("tel:");
    const dflt = render(b, FULL_DATA, buildSiteView(site, pages, 2, { saved: true, homeHeader: null }));
    expect(dflt).toContain("<header");
  });
  it("ページ内のリンク(links)はページごとのまま(ナビが anchors のとき)", () => {
    const anchors = { ...withShared, nav: { ...withShared.nav, kind: "anchors" as const } };
    const html = render(a, FULL_DATA, buildSiteView(anchors, pages, 2, { saved: true, homeHeader: null }));
    expect(html).toContain("<header");
    expect(html).not.toContain("lp-header-pnav");
  });
  it("複数ページで、ナビが anchors でも、共通のフッターの設定(ひとこと・営業時間・SNS)は出る。ページ一覧だけは pages のとき", () => {
    const anchors = { ...site, nav: { ...site.nav, kind: "anchors" as const }, footer: { ...site.footer, note: "共通のひとこと" } };
    const html = render(a, FULL_DATA, buildSiteView(anchors, pages, 2, { saved: true, homeHeader: null }));
    expect(html).toContain("共通のひとこと");
    expect(html).not.toContain('aria-label="ページ一覧"');
    const pg = render(a, FULL_DATA, buildSiteView({ ...anchors, nav: { ...anchors.nav, kind: "pages" } }, pages, 2, { saved: true, homeHeader: null }));
    expect(pg).toContain('aria-label="ページ一覧"');
  });
});

// 共通設定を使うか(shared)は、ナビの項目数ではなく「lp-site があり、公開ページが 2 つ以上」で決まる。公開・プレビュー・編集画面で同じ
describe("共通のヘッダー・フッターを使う条件(公開ページ数 + lp-site)", () => {
  const headerOf = (html: string) => html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? "";
  const a = { ...allTypesDoc("standard"), header: { ...allTypesDoc("standard").header, enabled: false, phone: false } };
  const withShared = { ...DEFAULT_LP_SITE, header: sharedHeader, footer: { ...DEFAULT_LP_SITE.footer, note: "共通のひとこと" } };
  const two = [pages[0], pages[1]];
  /** 公開・プレビュー・編集画面(preview + 下書きも並べる)で同じ条件になる */
  const views = (s: typeof withShared, ps: LpNavPage[], saved = true) => ({
    公開: buildSiteView(s, ps.filter((p) => p.published), 1, { saved, homeHeader: null }),
    プレビュー: buildSiteView(s, ps, 1, { saved, preview: true, homeHeader: null }),
    編集: buildSiteView(s, ps, 1, { saved, preview: true, homeHeader: null }),
  });

  it("公開 2 ページ・ナビが 1 項目(ホームだけ)でも、共通のヘッダー・フッターが効く(公開・プレビュー・編集で同じ)", () => {
    const s = { ...withShared, nav: { ...withShared.nav, items: [] } };
    for (const [name, v] of Object.entries(views(s, two))) {
      expect(v.nav.items.length, name).toBe(1);
      expect(v.shared, name).toBe(true);
      expect(v.nav.mode, name).toBe("anchors");
      const html = render(a, FULL_DATA, v);
      expect(headerOf(html), name).toContain("tel:"); // ページの「出さない」は効かず、共通のヘッダー
      expect(html, name).toContain("共通のひとこと");
      expect(html, name).not.toContain('aria-label="ページ一覧"');
    }
  });
  it("公開 1 ページ + 未公開 1 ページ: ナビに 2 項目あっても共通設定は使わない(公開・プレビュー・編集で同じ)。プレビューでは未公開ページへのリンクだけ出る", () => {
    const ps = [pages[0], { ...pages[1], published: false }];
    const s = { ...withShared, nav: { ...withShared.nav, items: [{ to: "page:2", label: "" }] } };
    const v = views(s, ps);
    expect(v.公開.nav.items.length).toBe(1);
    expect(v.プレビュー.nav.items.length).toBe(2);
    for (const [name, x] of Object.entries(v)) {
      expect(x.shared, name).toBe(false);
      expect(x.header, name).toBeNull();
      const html = render(a, FULL_DATA, x);
      expect(headerOf(html), name).toBe(""); // ページ自身の「ヘッダーを出さない」のまま
      expect(html, name).not.toContain("共通のひとこと");
    }
    // 公開は、site を渡さない出力と 1 バイトも違わない
    expect(render(a, FULL_DATA, v.公開)).toBe(render(a, FULL_DATA));
    expect(render(docs.standard, FULL_DATA, v.公開)).toBe(render(docs.standard, FULL_DATA));
  });
  it("lp-site が無い(saved = false)サイトは、公開ページが 2 つ以上でも、これまでと同じ出力", () => {
    for (const [name, v] of Object.entries(views(withShared, pages, false))) {
      expect(v.shared, name).toBe(false);
      expect(v.header, name).toBeNull();
    }
    const v = views(DEFAULT_LP_SITE as typeof withShared, pages, false).公開;
    for (const name of Object.keys(docs) as (keyof typeof docs)[]) expect(render(docs[name], FULL_DATA, v)).toBe(render(docs[name], FULL_DATA));
  });
  it("公開 2 ページ・ナビ 2 項目以上: ページどうしのナビ(pages)と共通設定の両方", () => {
    const v = views({ ...withShared, nav: { ...withShared.nav, items: [{ to: "page:2", label: "" }] } }, two).公開;
    expect(v.shared).toBe(true);
    expect(v.nav.mode).toBe("pages");
  });
  it("isSharedSite: 公開が 2 以上かつ saved のときだけ", () => {
    expect(isSharedSite(true, pages)).toBe(true);
    expect(isSharedSite(false, pages)).toBe(false);
    expect(isSharedSite(true, [pages[0], pages[3]])).toBe(false);
    expect(isSharedSite(true, [])).toBe(false);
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
    const off = { nav: view(1).nav, footer: { ...site.footer, pages: false }, shared: true };
    expect(render(docs.standard, FULL_DATA, off)).not.toContain('aria-label="ページ一覧"');
  });
  it("何も出すものが無ければ、フッターごと出ない", () => {
    const none = { nav: view(1).nav, footer: { pages: false, hours: false, sns: false, note: "" }, shared: true };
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
  // 共通のヘッダー(色: 強調 = accent の帯・予約ボタン)も、どの配色でも読める
  it("ヘッダーの色が「強調」: 帯(accent)の上の文字(accentFg)が読める", () => expect(ratio(rgb(p.accentFg), rgb(p.accent))).toBeGreaterThanOrEqual(4.5));
  it("ヘッダーの色が「地の色」「すりガラス」: 地(bg)の上の文字(fg)が読める", () => expect(ratio(rgb(p.fg), rgb(p.bg))).toBeGreaterThanOrEqual(4.5));
  it("ヘッダーのボタン: 強調の帯の上(accentFg の地に accent の文字)も、それ以外(accent の地に accentFg の文字)も読める", () => expect(ratio(rgb(p.accent), rgb(p.accentFg))).toBeGreaterThanOrEqual(4.5));
});
