import { describe, expect, it } from "vitest";
import { DEFAULT_LP_HEADER } from "../doc";
import {
  autoAddToNav,
  buildSiteView,
  DEFAULT_SITE_HEADER,
  headerFor,
  initialNav,
  sharedHeaderOf,
  DEFAULT_LP_SITE,
  footerForm,
  type FooterData,
  LP_NAV_MAX,
  type LpNavPage,
  type LpSite,
  mergeSite,
  navFit,
  navLabelFor,
  navTextWidth,
  navUse,
  normalizeLpSite,
  pageLinkMap,
  pageRef,
  parsePageRef,
  rebaseNavForHome,
  resolveFooter,
  resolveNav,
  sharedNoticeText,
} from "../site";

const page = (id: number, over: Partial<LpNavPage> = {}): LpNavPage => ({ id, slug: `p${id}`, title: `ページ${id}`, isHome: false, published: true, ...over });
const site = (items: [number, string?][] = [], over: Partial<LpSite["nav"]> = {}): LpSite => ({
  ...DEFAULT_LP_SITE,
  nav: { ...DEFAULT_LP_SITE.nav, items: items.map(([id, label]) => ({ to: pageRef(id), label: label ?? "" })), ...over },
});
const labels = (r: ReturnType<typeof resolveNav>) => r.items.map((i) => i.label);

describe("normalizeLpSite", () => {
  it("無い・壊れた値は既定に戻す", () => {
    for (const v of [undefined, null, 5, "x", [], { nav: 3, footer: "x" }]) expect(normalizeLpSite(v)).toEqual(DEFAULT_LP_SITE);
  });
  it("page:<id> 以外の行・重複を捨て、8 字・7 件に切る", () => {
    const s = normalizeLpSite({
      nav: {
        homeLabel: "ホームページのトップへ戻る",
        items: [
          { to: "page:1", label: "あいうえおかきくけこ" },
          { to: "page:1", label: "重複" },
          { to: "/menu", label: "slug" },
          { to: "page:0", label: "0" },
          { to: "page:x", label: "x" },
          null,
          ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ to: `page:${n}`, label: "" })),
        ],
      },
      footer: { note: "あ".repeat(100) },
    });
    expect(s.nav.homeLabel).toBe("ホームページのト");
    expect(s.nav.items[0]).toEqual({ to: "page:1", label: "あいうえおかきく" });
    expect(s.nav.items).toHaveLength(LP_NAV_MAX);
    expect(s.nav.items.map((i) => i.to)).toEqual(["page:1", "page:2", "page:3", "page:4", "page:5", "page:6", "page:7"]);
    expect(Array.from(s.footer.note)).toHaveLength(60);
  });
  it("読み直しても変わらない", () => {
    const s = normalizeLpSite({ nav: { kind: "anchors", items: [{ to: "page:3", label: "お店" }], autoAdd: false }, footer: { pages: false, hours: false, sns: false, note: "予約優先" } });
    expect(normalizeLpSite(s)).toEqual(s);
    expect(s.nav.kind).toBe("anchors");
    expect(s.nav.autoAdd).toBe(false);
  });
  it("ヘッダーの共通設定: 既定は null(設定なし)。入れた値は読み直しても同じで、ページ内のリンク(links)は持たない", () => {
    expect(DEFAULT_LP_SITE.header).toBeNull();
    const s = normalizeLpSite({ header: { ...DEFAULT_LP_HEADER, style: "float", tone: "accent", links: [{ sectionId: "x", label: "y" }] } });
    expect(s.header?.style).toBe("float");
    expect(s.header).not.toHaveProperty("links");
    expect(normalizeLpSite(s)).toEqual(s);
    expect(normalizeLpSite({ header: "x" }).header).toBeNull();
  });
  it("page:id の読み書き", () => {
    expect(parsePageRef(pageRef(12))).toBe(12);
    expect(parsePageRef("page:012")).toBeNull();
    expect(parsePageRef(12)).toBeNull();
  });
});

describe("resolveNav", () => {
  const pages = [page(1, { isHome: true, slug: "top" }), page(2, { slug: "menu", title: "ご予約メニュー" }), page(3, { slug: "about" }), page(4, { slug: "draft", published: false })];

  it("ホームが先頭、そのあとは設定の並び。URL はホーム = /、ほか = /<slug>", () => {
    const r = resolveNav(site([[3, "お店"], [2]]), pages, 1);
    expect(r.mode).toBe("pages");
    expect(r.items.map((i) => [i.label, i.href, i.home])).toEqual([
      ["ホーム", "/", true],
      ["お店", "/about", false],
      ["ご予約メニュー", "/menu", false],
    ]);
  });
  it("現在のページだけ current。ナビに無いページを開いたときは、どれも current でない", () => {
    expect(resolveNav(site([[2], [3]]), pages, 3).items.map((i) => i.current)).toEqual([false, false, true]);
    expect(resolveNav(site([[2]]), pages, 1).items.map((i) => i.current)).toEqual([true, false]);
    const none = resolveNav(site([[2]]), [...pages, page(9, { slug: "hidden" })], 9);
    expect(none.items.some((i) => i.current)).toBe(false);
    expect(none.mode).toBe("pages");
    expect(resolveNav(site([[2]]), pages, null).items.some((i) => i.current)).toBe(false);
  });
  it("非公開・削除されたページは出さない(行が設定に残っていても)", () => {
    const r = resolveNav(site([[4], [99], [2]]), pages, 1);
    expect(r.items.map((i) => i.id)).toEqual([1, 2]);
  });
  it("公開しているページがホームだけ(ほかが非公開・削除)なら anchors", () => {
    expect(resolveNav(site([[4], [99]]), pages, 1).mode).toBe("anchors");
    expect(resolveNav(site(), pages, 1).mode).toBe("anchors");
    expect(resolveNav(site([[2]], { kind: "anchors" }), pages, 1).mode).toBe("anchors");
  });
  it("ホームが公開されていなければ、先頭に出さない", () => {
    const r = resolveNav(site([[2], [3]]), [page(1, { isHome: true, published: false }), ...pages.slice(1)], 2);
    expect(r.items.map((i) => i.id)).toEqual([2, 3]);
    expect(r.mode).toBe("pages");
  });
  it("ホームを付け替えると、先頭は新しいホームに変わる(設定の行はそのまま)", () => {
    const s = site([[2], [3]]);
    const swapped = pages.map((p) => ({ ...p, isHome: p.id === 2 }));
    const r = resolveNav(s, swapped, 3);
    expect(r.items.map((i) => [i.id, i.label])).toEqual([
      [2, "ホーム"],
      [3, "ページ3"],
    ]);
  });
  it("同じページを 2 回出さない(設定にホーム自身が入っていても)", () => {
    const r = resolveNav(site([[1], [2]]), pages, 1);
    expect(r.items.map((i) => i.id)).toEqual([1, 2]);
  });
  it("ホームの名前は設定の homeLabel。名前が空なら、ページの名前の先頭 8 字", () => {
    const r = resolveNav(site([[2], [5]], { homeLabel: "トップ" }), [...pages, page(5, { title: "とても長いページの名前です" })], 1);
    expect(labels(r)).toEqual(["トップ", "ご予約メニュー", "とても長いページ"]);
  });
  it("ナビの上限は 7 件 + ホーム", () => {
    const many = [page(1, { isHome: true }), ...Array.from({ length: 10 }, (_, i) => page(i + 2))];
    const r = resolveNav({ ...DEFAULT_LP_SITE, nav: { ...DEFAULT_LP_SITE.nav, items: many.slice(1).map((p) => ({ to: pageRef(p.id), label: "" })) } }, many, 1);
    expect(r.items).toHaveLength(LP_NAV_MAX + 1);
  });
  it("プレビュー: 下書きも並べて draft の印を付け、行き先は /admin/lp-preview/<id>。公開側には印が出ない", () => {
    const pv = resolveNav(site([[2], [4]]), pages, 4, { preview: true });
    expect(pv.items.map((i) => [i.href, i.draft ?? false, i.current])).toEqual([
      ["/admin/lp-preview/1", false, false],
      ["/admin/lp-preview/2", false, false],
      ["/admin/lp-preview/4", true, true],
    ]);
    const pub = resolveNav(site([[2], [4]]), pages, 4);
    expect(pub.items.some((i) => "draft" in i)).toBe(false);
    expect(pub.items.map((i) => i.href)).toEqual(["/", "/menu"]);
  });
});

describe("navFit(横に並べられるか)", () => {
  it("件数と字数で 3 段に分ける", () => {
    expect(navFit(["ホーム", "メニュー"])).toBe("md");
    expect(navFit(["ホーム", "メニュー", "お店", "アクセス"])).toBe("md"); // 4 件・14 字
    expect(navFit(["ホーム", "メニュー", "お店について", "アクセス"])).toBe("lg"); // 4 件・17 字
    expect(navFit(["ホーム", "メニュー", "お店", "アクセス", "お知らせ"])).toBe("lg"); // 5 件
    expect(navFit(["あ".repeat(8), "い".repeat(8), "う".repeat(8), "え".repeat(8)])).toBe("menu"); // 32 字
    expect(navFit(Array.from({ length: 7 }, () => "ああ"))).toBe("menu"); // 7 件
  });
  it("半角は 0.5 字", () => {
    expect(navTextWidth("Menu")).toBe(2);
    expect(navTextWidth("ホームA")).toBe(4);
  });
});

describe("ヘッダーの共通設定(複数ページのときだけ効く)", () => {
  const pages = [page(1, { isHome: true }), page(2), page(3)];
  const shared = normalizeLpSite({ header: { ...DEFAULT_LP_HEADER, style: "float" } });
  const home = normalizeLpSite({ header: { ...DEFAULT_LP_HEADER, tone: "accent" } }).header;
  it("共通設定 → ホームの公開中のヘッダー → 既定、の順", () => {
    expect(sharedHeaderOf(shared, home)).toBe(shared.header);
    expect(sharedHeaderOf(DEFAULT_LP_SITE, home)).toBe(home);
    expect(sharedHeaderOf(DEFAULT_LP_SITE, null)).toBe(DEFAULT_SITE_HEADER);
  });
  it("2 ページ以上のナビなら、サイトの見た目を渡す(下書きのページしか無いナビ・1 ページなら渡さない)", () => {
    expect(buildSiteView(site([[2], [3]], { kind: "anchors" }), pages, 1, { saved: true, homeHeader: home }).header).toBe(home);
    expect(buildSiteView(site([[2], [3]]), pages, 1, { saved: true, homeHeader: null }).header).toBe(DEFAULT_SITE_HEADER);
    expect(buildSiteView(site([[2]]), [page(1, { isHome: true }), page(2, { published: false })], 1, { saved: true, homeHeader: home }).header).toBeNull();
  });
  it("headerFor: 共通設定があれば、見た目は共通・ページ内のリンクはそのページのもの。無ければ doc.header そのまま", () => {
    const doc = { header: { ...DEFAULT_LP_HEADER, enabled: false, links: [{ sectionId: "a", label: "A" }] } };
    expect(headerFor(doc, undefined)).toBe(doc.header);
    expect(headerFor(doc, { header: null })).toBe(doc.header);
    const h = headerFor(doc, buildSiteView(site([[2], [3]]), pages, 1, { saved: true, homeHeader: shared.header }));
    expect(h.enabled).toBe(true);
    expect(h.style).toBe("float");
    expect(h.links).toEqual(doc.header.links);
  });
});

describe("mergeSite(保存の直前に読み直した値に、画面の変更を重ねる)", () => {
  const base = site([[2], [3]]);
  it("ヘッダーの共通設定も、変えていなければ読み直した値のまま・変えていれば画面の値", () => {
    const current = normalizeLpSite({ ...site([[2], [3]]), header: { ...DEFAULT_LP_HEADER, style: "float" } });
    expect(mergeSite(current, base, { ...base, nav: { ...base.nav, homeLabel: "トップ" } }).header).toEqual(current.header);
    const next = normalizeLpSite({ ...base, header: { ...DEFAULT_LP_HEADER, tone: "base" } });
    expect(mergeSite(current, base, next).header?.tone).toBe("base");
  });
  it("画面を開いたあとに別の人が足したページを落とさない", () => {
    const current = site([[2], [3], [5, "新着"]]);
    const next = site([[3], [2, "メニュー"]]); // 並べ替え + 名前
    const m = mergeSite(current, base, next);
    expect(m.nav.items).toEqual([
      { to: "page:3", label: "" },
      { to: "page:2", label: "メニュー" },
      { to: "page:5", label: "新着" },
    ]);
  });
  it("画面で外したものは、読み直した値からも外れる", () => {
    const m = mergeSite(site([[2], [3]]), base, site([[3]]));
    expect(m.nav.items.map((i) => i.to)).toEqual(["page:3"]);
  });
  it("変えていない値は、読み直した値のまま(別の人の変更を上書きしない)", () => {
    const current = { ...site([[2], [3]], { homeLabel: "トップ", autoAdd: false }), footer: { ...DEFAULT_LP_SITE.footer, note: "駐車場あり" } };
    const next = { ...base, nav: { ...base.nav, kind: "anchors" as const } }; // 画面ではナビの形だけ変えた
    const m = mergeSite(current, base, next);
    expect(m.nav.kind).toBe("anchors");
    expect(m.nav.homeLabel).toBe("トップ");
    expect(m.nav.autoAdd).toBe(false);
    expect(m.footer.note).toBe("駐車場あり");
  });
  it("一覧を変えていなければ、読み直した一覧のまま", () => {
    const current = site([[2], [3], [5]]);
    expect(mergeSite(current, base, { ...base, nav: { ...base.nav, homeLabel: "トップ" } }).nav.items).toEqual(current.nav.items);
  });
  it("後に保存した人が勝つ(同じ項目を両方が変えたら、画面の値)", () => {
    const current = { ...site([[2], [3]]), footer: { ...DEFAULT_LP_SITE.footer, note: "A" } };
    const next = { ...base, footer: { ...DEFAULT_LP_SITE.footer, note: "B" } };
    expect(mergeSite(current, base, next).footer.note).toBe("B");
  });
});

describe("autoAddToNav(初めて公開したページを末尾へ)", () => {
  it("足す", () => {
    const r = autoAddToNav(site([[2]]), { id: 3, title: "新しいページ", isHome: false });
    expect(r.added).toBe(true);
    expect(r.site.nav.items.map((i) => i.to)).toEqual(["page:2", "page:3"]);
  });
  it("オフ・ホーム・すでに入っている・7 件のときは足さない", () => {
    expect(autoAddToNav(site([], { autoAdd: false }), { id: 3, title: "x", isHome: false }).added).toBe(false);
    expect(autoAddToNav(site(), { id: 3, title: "x", isHome: true }).added).toBe(false);
    expect(autoAddToNav(site([[3]]), { id: 3, title: "x", isHome: false }).added).toBe(false);
    expect(autoAddToNav(site([[2], [3], [4], [5], [6], [7], [8]]), { id: 9, title: "x", isHome: false }).added).toBe(false);
  });
});

describe("initialNav(lp-site を自動の書き込みで初めて作るときの、ナビの行)", () => {
  it("公開中のページをすべて入れる。ホームは行に入れず(先頭に自動で出る)、並びはページ一覧の順。下書きは入れない", () => {
    const pages = [page(1, { isHome: true }), page(4), page(3, { published: false }), page(2), page(5)];
    const r = initialNav(pages);
    expect(r.items.map((i) => i.to)).toEqual(["page:4", "page:2", "page:5"]);
    expect(r).toMatchObject({ published: 4, pages: 4, left: 0 });
    // 実際のナビ: ホームが先頭
    expect(resolveNav({ ...DEFAULT_LP_SITE, nav: { ...DEFAULT_LP_SITE.nav, items: r.items } }, pages, null).items.map((i) => i.id)).toEqual([1, 4, 2, 5]);
  });
  it("付け替えたあとのホーム(homeId)を、行から外す。前のホームは行に入る", () => {
    const pages = [page(1, { isHome: true }), page(2), page(3), page(4)];
    const r = initialNav(pages, 3);
    expect(r.items.map((i) => i.to)).toEqual(["page:1", "page:2", "page:4"]);
    expect(r.pages).toBe(4);
    expect(initialNav(pages, null).items).toHaveLength(4); // ホームを外す
  });
  it(`上限(${LP_NAV_MAX} 件)を超えるぶんは入れず、left に数を返す`, () => {
    const pages = [page(1, { isHome: true }), ...Array.from({ length: 9 }, (_, i) => page(10 + i))];
    const r = initialNav(pages);
    expect(r.items).toHaveLength(LP_NAV_MAX);
    expect(r).toMatchObject({ published: 10, pages: LP_NAV_MAX + 1, left: 2 });
    expect(r.items[0].to).toBe("page:10");
  });
  it("公開中のページの数(published)を返す(2 未満なら、呼ぶ側は共通設定を作らない)", () => {
    expect(initialNav([page(1, { isHome: true }), page(2, { published: false })]).published).toBe(1);
  });
});

describe("sharedNoticeText(共通に切り替わったお知らせの文)", () => {
  it("何が変わったか(共通のヘッダー・フッター、ナビに入れたページの数)を書く", () => {
    const t = sharedNoticeText("publish", { pages: 5, left: 0 });
    expect(t).toContain("公開しました。");
    expect(t).toContain("全ページのヘッダーとフッターが共通");
    expect(t).toContain("ナビに公開中の 5 ページ");
    expect(t).not.toContain("入りきらない");
  });
  it("ホームの付け替えと、入りきらなかったページ", () => {
    const t = sharedNoticeText("home", { pages: 8, left: 2 });
    expect(t).toContain("ホームを付け替えました。");
    expect(t).toContain("入りきらない 2 ページは、ナビに入れていません。");
  });
});

describe("rebaseNavForHome(ホームの付け替えで、ナビから消えるページが出ない)", () => {
  const all = [page(1, { isHome: true, title: "トップページ" }), page(2), page(3), page(4)];
  const shown = (s: LpSite, pages: LpNavPage[]) => new Set(resolveNav({ ...s, nav: { ...s.nav, kind: "pages" } }, pages, null).items.map((i) => i.id));
  const swap = (pages: LpNavPage[], to: number | null) => pages.map((p) => ({ ...p, isHome: p.id === to }));

  it("新しいホームがナビにいたとき: 元のホームがその位置に入る。出るページの集まりは同じ", () => {
    const before = site([[2], [3], [4]]);
    const { site: after, dropped } = rebaseNavForHome(before, { oldHome: all[0], newHomeId: 3 });
    expect(dropped).toBe(false);
    expect(after.nav.items.map((i) => i.to)).toEqual(["page:2", "page:1", "page:4"]);
    expect(shown(after, swap(all, 3))).toEqual(shown(before, all));
    // 付け替えないままだと、元のホームは消える(この処理が必要な理由)
    expect(shown(before, swap(all, 3)).has(1)).toBe(false);
  });
  it("新しいホームがナビにいなかったとき: 元のホームを先頭に足す", () => {
    const before = site([[2]]);
    const { site: after } = rebaseNavForHome(before, { oldHome: all[0], newHomeId: 4 });
    expect(after.nav.items.map((i) => i.to)).toEqual(["page:1", "page:2"]);
    expect(shown(after, swap(all, 4))).toEqual(new Set([4, 1, 2]));
  });
  it("ホームの指定を外したとき: 元のホームは普通のページとしてナビに残る", () => {
    const before = site([[2]]);
    const { site: after } = rebaseNavForHome(before, { oldHome: all[0], newHomeId: null });
    expect(shown(after, swap(all, null))).toEqual(new Set([1, 2]));
  });
  it("元のホームがすでに一覧にいても、重複しない", () => {
    const { site: after } = rebaseNavForHome(site([[1], [2]]), { oldHome: all[0], newHomeId: 2 });
    expect(after.nav.items.map((i) => i.to)).toEqual(["page:1"]);
  });
  it("元のホームが無い(最初のホーム)・同じページを指定し直したときは、何も変えない", () => {
    const s = site([[2]]);
    expect(rebaseNavForHome(s, { oldHome: null, newHomeId: 2 }).site).toBe(s);
    expect(rebaseNavForHome(s, { oldHome: all[0], newHomeId: 1 }).site).toBe(s);
  });
  it("一覧が 7 件でいっぱいで、新しいホームがその中にいないときだけ外れる(dropped)", () => {
    const full = site([[2], [3], [4], [5], [6], [7], [8]]);
    const r = rebaseNavForHome(full, { oldHome: all[0], newHomeId: 9 });
    expect(r.dropped).toBe(true);
    expect(r.site.nav.items).toHaveLength(7);
  });
});

describe("navUse(非公開・削除の確認に使う)", () => {
  const pages = [page(1, { isHome: true }), page(2, { title: "ご予約メニュー" }), page(3)];
  it("ナビに入っているか・名前", () => {
    expect(navUse(site([[2, "メニュー"]]), pages, 2)).toEqual({ home: false, inItems: true, label: "メニュー" });
    expect(navUse(site([[2]]), pages, 2).label).toBe("ご予約メニュー");
    expect(navUse(site([[2]]), pages, 3)).toEqual({ home: false, inItems: false, label: null });
    expect(navUse(site(), pages, 1).home).toBe(true);
  });
});

describe("navLabelFor(削除の確認の「ナビでの名前」。詳細の画面・一覧・編集画面で同じ答え)", () => {
  const pages = [page(1, { isHome: true }), page(2, { title: "ご予約メニュー" }), page(3)];
  it("ナビの行に入っているページは、その名前(空なら短いタイトル)。入っていなければ null", () => {
    expect(navLabelFor(site([[2, "メニュー"]]), pages, 2)).toBe("メニュー");
    expect(navLabelFor(site([[2]]), pages, 2)).toBe("ご予約メニュー");
    expect(navLabelFor(site([[2]]), pages, 3)).toBeNull();
  });
  it("ホームは、ほかにも公開中のページがあるときだけ「ホームの名前」(ひとつだけなら null)", () => {
    expect(navLabelFor(site(), pages, 1)).toBe(DEFAULT_LP_SITE.nav.homeLabel);
    expect(navLabelFor(site(), [page(1, { isHome: true }), page(2, { published: false })], 1)).toBeNull();
    expect(navLabelFor(site(), [page(1, { isHome: true })], 1)).toBeNull();
  });
  it("ナビが「ページの一覧」でないときは null", () => {
    const off = site([[2, "メニュー"]], { kind: "anchors" });
    expect(navLabelFor(off, pages, 2)).toBeNull();
    expect(navLabelFor(off, pages, 1)).toBeNull();
  });
});

describe("フッター", () => {
  const shop = { name: "サンプル食堂", phone: "03-0000-0000", address: "東京都〇〇区", openMin: 600, closeMin: 1140, closedWeekdays: [2] };
  const data = (over: Partial<FooterData["shop"]> = {}, ig = true): FooterData => ({ shop: { ...shop, ...over }, instagram: ig ? { profileUrl: "https://instagram.com/x" } : null });
  const pages = [page(1, { isHome: true }), page(2), page(3)];
  const nav2 = resolveNav(site([[2], [3]]), pages, 1);
  const nav1 = resolveNav(site(), [pages[0]], 1);

  it("塊が 3 つ(店舗情報・ページ・SNS) = 充実 / 2 つ = 2 分割 / 1 つ = 簡素 / 0 = 店名だけ", () => {
    expect(footerForm(resolveFooter(DEFAULT_LP_SITE.footer, nav2, data())!)).toBe("rich");
    expect(footerForm(resolveFooter(DEFAULT_LP_SITE.footer, nav2, data({}, false))!)).toBe("split");
    expect(footerForm(resolveFooter(DEFAULT_LP_SITE.footer, nav2, data({ address: "", phone: "" }, false))!)).toBe("split"); // 住所・電話が無くても、営業時間があれば店舗情報の塊
    const noHours = { ...DEFAULT_LP_SITE, footer: { ...DEFAULT_LP_SITE.footer, hours: false } };
    expect(footerForm(resolveFooter(noHours.footer, nav2, data({ address: "", phone: "" }, false))!)).toBe("simple"); // ページ一覧だけ
    expect(footerForm(resolveFooter(DEFAULT_LP_SITE.footer, nav1, data({}, false))!)).toBe("simple"); // 店舗情報だけ
    expect(footerForm(resolveFooter(noHours.footer, nav1, data({ address: "", phone: "" }, false))!)).toBe("name"); // 店名だけ
  });
  it("店舗情報が空でも、ページ一覧があれば出す(店名が無くても)", () => {
    const c = resolveFooter(DEFAULT_LP_SITE.footer, nav2, data({ name: "", address: "", phone: "" }, false));
    expect(c?.pages).toHaveLength(3);
    expect(c?.name).toBe("");
    expect(footerForm(c!)).toBe("simple");
  });
  it("何も出すものが無ければ null(空のフッターは出さない)", () => {
    expect(resolveFooter(DEFAULT_LP_SITE.footer, nav1, data({ name: "", address: "", phone: "" }, false))).toBeNull();
    // ページ一覧・SNS をオフにして、店舗情報も空
    const off = { ...DEFAULT_LP_SITE, footer: { ...DEFAULT_LP_SITE.footer, pages: false, sns: false } };
    expect(resolveFooter(off.footer, nav2, data({ name: "", address: "", phone: "" }))).toBeNull();
  });
  it("営業時間・SNS・ページ一覧はオフにできる。ページ一覧は 2 ページ以上のときだけ", () => {
    const off = { ...DEFAULT_LP_SITE, footer: { pages: false, hours: false, sns: false, note: "予約優先です" } };
    const c = resolveFooter(off.footer, nav2, data())!;
    expect(c.pages).toBeNull();
    expect(c.hours).toBeNull();
    expect(c.sns).toEqual([]);
    expect(c.note).toBe("予約優先です");
    expect(resolveFooter(DEFAULT_LP_SITE.footer, nav1, data())!.pages).toBeNull();
    expect(resolveFooter(DEFAULT_LP_SITE.footer, nav2, data())!.hours).toBe("10:00〜19:00・火曜定休");
  });
});

describe("文章の中のページへのリンクの行き先(pageLinkMap)", () => {
  const pages = [page(1, { isHome: true, slug: "top" }), page(2, { slug: "menu" }), page(3, { slug: "news", published: false })];
  it("公開ページ: 公開中のページだけ。ホームは /、それ以外は /<URL 名>。未公開・消えたページは無い", () => {
    expect(pageLinkMap(pages)).toEqual({ 1: "/", 2: "/menu" });
    expect(pageLinkMap(pages)[3]).toBeUndefined();
  });
  it("URL 名を変えると、行き先も変わる(ID で持つので、リンクは切れない)", () => {
    expect(pageLinkMap(pages.map((p) => (p.id === 2 ? { ...p, slug: "price" } : p)))[2]).toBe("/price");
  });
  it("プレビュー・編集画面: 下書きのページも含めて、/admin/lp-preview/<ID>(ナビと同じ)", () => {
    expect(pageLinkMap(pages, { preview: true })).toEqual({ 1: "/admin/lp-preview/1", 2: "/admin/lp-preview/2", 3: "/admin/lp-preview/3" });
  });
  it("buildSiteView が pageLinks に持つ(ナビの行き先と同じ形)", () => {
    const v = buildSiteView(site([[2]]), pages, 1, { saved: true });
    expect(v.pageLinks).toEqual({ 1: "/", 2: "/menu" });
    expect(v.nav.items.map((i) => i.href)).toEqual(["/", "/menu"]);
    expect(buildSiteView(site([[2]]), pages, 1, { saved: true, preview: true }).pageLinks?.[3]).toBe("/admin/lp-preview/3");
  });
});
