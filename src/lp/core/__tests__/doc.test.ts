import { describe, expect, it } from "vitest";
import { DEFAULT_LP_SNS } from "../sns";
import { DEFAULT_SEO_SETTINGS } from "../seo-settings";
import {
  DEFAULT_LP_HEADER,
  DEFAULT_LP_PARALLAX,
  headerHoursText,
  headerLinks,
  headerView,
  DEFAULT_LP_SETTINGS,
  LP_SECTIONS,
  LP_LAYOUT_IDS,
  LP_MOTION_IDS,
  LP_SECTION_TYPES,
  type LpData,
  type LpDoc,
  lpMeta,
  lpStatus,
  newSection,
  normalizeLpDoc,
  normalizeLpSettings,
  bookingUrlError,
  LP_BUSINESS_KIND_MAX,
  lpPersona,
  parallaxBackdrop,
  offRedirectTarget,
  offRedirectUrlError,
  resolveButton,
  safeUrl,
  sectionsWithHiddenButton,
  slugError,
  staffForLp,
  starterDoc,
  upsertMember, pickReviews,
} from "../doc";

const ids = () => {
  let n = 0;
  return () => `s${++n}`;
};

const DATA: Pick<LpData, "shop" | "booking"> = {
  shop: { name: "Rota Hair", phone: "03-1234-5678", address: "", openMin: 600, closeMin: 1140, closedWeekdays: [] },
  booking: { enabled: true, url: "https://app.example.com/book" },
};

describe("LP の内容", () => {
  it("最初の内容は、正規化しても変わらない", () => {
    const doc = starterDoc(ids());
    expect(doc.sections.map((s) => s.type)).toEqual(["hero", "concept", "reasons", "faq", "access", "cta"]);
    expect(normalizeLpDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it("どの種類も、先頭のデザイン案が既定", () => {
    for (const t of LP_SECTION_TYPES) expect(newSection(t, "x").variant).toBe(LP_SECTIONS[t].variants[0].id);
  });

  it("壊れた値は既定値で埋め、知らない種類のセクションは捨てる", () => {
    const doc = normalizeLpDoc({
      theme: { palette: "neon", font: "serif", motion: "spin" },
      sections: [
        { id: "a", type: "hero", variant: "nope", props: { title: 123, button: { kind: "javascript", url: "javascript:alert(1)" } } },
        { id: "b", type: "unknown", props: {} },
        { id: "a", type: "cta", hidden: true, props: { heading: "予約", button: { label: "電話する", kind: "tel" } } },
        "broken",
      ],
    });
    expect(doc.theme).toEqual({ palette: "linen", font: "serif", motion: "subtle", layout: "standard", parallax: { focusX: 50, focusY: 50, zoom: 100, cardClear: 0, cardBlur: true } });
    expect(doc.sections).toHaveLength(2);
    const [hero, cta] = doc.sections;
    expect(hero).toMatchObject({ id: "a", type: "hero", variant: "center", hidden: false });
    expect(hero.type === "hero" && hero.props.title).toBe("ようこそ、私たちのお店へ。");
    expect(hero.type === "hero" && hero.props.button).toEqual({ label: "ご予約はこちら", kind: "booking", url: "" });
    // 同じ ID が 2 つあれば、後のほうを付け直す
    expect(cta.id).not.toBe("a");
    expect(cta).toMatchObject({ type: "cta", hidden: true, props: { heading: "予約", button: { label: "電話する", kind: "tel", url: "" } } });
    expect(normalizeLpDoc(null)).toEqual({ v: 1, meta: { title: "", description: "" }, theme: { palette: "linen", font: "sans", motion: "subtle", layout: "standard", parallax: { focusX: 50, focusY: 50, zoom: 100, cardClear: 0, cardBlur: true } }, header: DEFAULT_LP_HEADER, fixedCta: { mode: "none", items: [] }, sections: [] });
  });

  it("動き: なし・上品・軽やかを保つ。設定の無い(前に作った)ページは「上品」", () => {
    for (const motion of LP_MOTION_IDS) expect(normalizeLpDoc({ theme: { palette: "sage", font: "sans", motion } }).theme.motion).toBe(motion);
    expect(normalizeLpDoc({ theme: { palette: "sage", font: "sans" } }).theme).toEqual({ palette: "sage", font: "sans", motion: "subtle", layout: "standard", parallax: { focusX: 50, focusY: 50, zoom: 100, cardClear: 0, cardBlur: true } });
    expect(LP_MOTION_IDS).toEqual(["none", "subtle", "lively"]);
  });

  it("レイアウト: 標準・パララックス。設定の無い・知らない値は標準", () => {
    expect(normalizeLpDoc({ theme: { layout: "parallax" } }).theme.layout).toBe("parallax");
  });

  it("パララックスの調整: 範囲の外は端に、数でない値は既定に、小数は整数に丸める", () => {
    const t = (parallax: unknown) => normalizeLpDoc({ theme: { layout: "parallax", parallax } }).theme.parallax;
    expect(t(undefined)).toEqual(DEFAULT_LP_PARALLAX);
    expect(t({ focusX: 12.6, focusY: 80, zoom: 175, cardClear: 35, cardBlur: false })).toEqual({ focusX: 13, focusY: 80, zoom: 175, cardClear: 35, cardBlur: false });
    expect(t({ focusX: -5, focusY: 140, zoom: 40, cardClear: 95 })).toEqual({ focusX: 0, focusY: 100, zoom: 100, cardClear: 60, cardBlur: true });
    expect(t({ focusX: "30", zoom: 999, cardClear: Number.NaN, cardBlur: "yes" })).toEqual({ focusX: 50, focusY: 50, zoom: 250, cardClear: 0, cardBlur: true });
    // 標準のレイアウトでも、調整の値は残す(パララックスに戻したときにそのまま使う)
    expect(normalizeLpDoc({ theme: { layout: "standard", parallax: { zoom: 150 } } }).theme.parallax.zoom).toBe(150);
    expect(normalizeLpDoc({ theme: { layout: "3d" } }).theme.layout).toBe("standard");
    expect(LP_LAYOUT_IDS).toEqual(["standard", "parallax"]);
  });

  it("パララックスの背景: 最初に表示するセクションがメインビジュアルで、写真があるときだけ、その写真", () => {
    const d = starterDoc(ids());
    const withPhoto = d.sections.map((s) => (s.type === "hero" ? { ...s, props: { ...s.props, image: "/site-assets/abc" } } : s)) as LpDoc["sections"];
    expect(parallaxBackdrop(withPhoto)).toBe("/site-assets/abc");
    expect(parallaxBackdrop(d.sections)).toBeNull(); // 写真が無い
    // メインビジュアルを非表示にすると、最初に表示するのはコンセプト → 背景の写真は無し(配色の色)
    expect(parallaxBackdrop(withPhoto.map((s) => (s.type === "hero" ? { ...s, hidden: true } : s)) as LpDoc["sections"])).toBeNull();
    // メインビジュアルが 2 番目なら使わない
    expect(parallaxBackdrop([withPhoto[1], withPhoto[0]])).toBeNull();
    expect(parallaxBackdrop([])).toBeNull();
  });

  it("新しいセクションも、既定値から正規化して変わらない", () => {
    for (const t of LP_SECTION_TYPES) {
      const sec = newSection(t, "x");
      expect(normalizeLpDoc({ sections: [JSON.parse(JSON.stringify(sec))] }).sections[0]).toEqual(sec);
    }
  });

  it("一覧: 上限を超えた項目・壊れた項目・危ない URL の写真は捨てる", () => {
    const doc = normalizeLpDoc({
      sections: [
        { type: "reasons", props: { items: Array.from({ length: 10 }, (_, i) => ({ title: `理由${i}`, body: 1 })) } },
        { type: "gallery", props: { images: [{ src: "javascript:x", caption: "a" }, { src: "/site-assets/abc", caption: 5 }, "broken"] } },
        { type: "staff", props: { members: [{ staffId: 1, bio: "a" }, { staffId: 1, bio: "dup" }, { staffId: -1 }, { staffId: 2, hidden: true, photo: "javascript:x" }] } },
        { type: "campaign", props: { hiddenPromotionIds: [1, 1, "2", 3] } },
        { type: "voices", props: {} },
      ],
    });
    const [reasons, gallery, staff, campaign, voices] = doc.sections;
    expect(reasons.type === "reasons" && reasons.props.items).toHaveLength(6);
    expect(reasons.type === "reasons" && reasons.props.items[0]).toEqual({ title: "理由0", body: "" });
    expect(gallery.type === "gallery" && gallery.props.images).toEqual([{ src: "/site-assets/abc", caption: "", alt: "" }]);
    expect(staff.type === "staff" && staff.props.members).toEqual([
      { staffId: 1, hidden: false, photo: null, bio: "a" },
      { staffId: 2, hidden: true, photo: null, bio: "" },
    ]);
    expect(campaign.type === "campaign" && campaign.props.hiddenPromotionIds).toEqual([1, 3]);
    expect(voices.type === "voices" && voices.props.items).toEqual([]); // お客様の声は見本を入れない
  });

  it("スタッフ紹介: 設定の並び順で、非表示の人は除き、LP の写真・紹介文を添える", () => {
    const staff = [
      { id: 1, name: "佐藤", role: "店長", instagram: null },
      { id: 2, name: "鈴木", role: null, instagram: null },
      { id: 3, name: "田中", role: "スタイリスト", instagram: "tanaka.hair" },
    ];
    const props = { eyebrow: "", heading: "", lead: "", members: [{ staffId: 3, hidden: false, photo: "/site-assets/a", bio: "よろしく" }, { staffId: 2, hidden: true, photo: null, bio: "" }] };
    expect(staffForLp(props, staff)).toEqual([
      { id: 1, name: "佐藤", role: "店長", instagram: null, photo: null, bio: "" },
      { id: 3, name: "田中", role: "スタイリスト", instagram: "tanaka.hair", photo: "/site-assets/a", bio: "よろしく" },
    ]);
    expect(upsertMember(props, 1, { bio: "新しい" })).toEqual([...props.members, { staffId: 1, hidden: false, photo: null, bio: "新しい" }]);
    expect(upsertMember(props, 2, { hidden: false })[1]).toEqual({ staffId: 2, hidden: false, photo: null, bio: "" });
  });

  it("長すぎる文章は切る", () => {
    const doc = normalizeLpDoc({ meta: { title: "あ".repeat(100) }, sections: [{ type: "hero", props: { title: "い".repeat(500) } }] });
    expect(doc.meta.title).toHaveLength(70);
    expect(doc.sections[0].type === "hero" && doc.sections[0].props.title).toHaveLength(120);
  });

  it("URL は http / https とサイト内のパスだけ通す", () => {
    expect(safeUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(safeUrl("/book")).toBe("/book");
    expect(safeUrl("#menu")).toBe("#menu");
    expect(safeUrl("javascript:alert(1)")).toBe("");
    expect(safeUrl("//evil.example.com")).toBe("");
    expect(safeUrl("data:text/html,x")).toBe("");
    expect(safeUrl(null)).toBe("");
  });

  it("状態: 未公開 / 公開中 / 公開中で未公開の変更あり", () => {
    const draft = starterDoc(ids());
    expect(lpStatus({ draft, published: null })).toBe("draft");
    expect(lpStatus({ draft, published: JSON.parse(JSON.stringify(draft)) })).toBe("published");
    const changed: LpDoc = { ...draft, theme: { ...draft.theme, font: "serif" } };
    expect(lpStatus({ draft: changed, published: draft })).toBe("changed");
  });

  it("検索向けのタイトルと説明: 未入力なら LP の名前・店名・メインビジュアルの文章から作る", () => {
    const doc = starterDoc(ids());
    expect(lpMeta(doc, "春のキャンペーン", "Rota Hair")).toEqual({
      title: "春のキャンペーン | Rota Hair",
      description: "ひとりひとりのお客様に、ていねいに向き合います。はじめての方も、お気軽にお越しください。",
    });
    expect(lpMeta({ ...doc, meta: { title: "自分で決めた題", description: "自分で書いた説明" } }, "春", "Rota Hair")).toEqual({ title: "自分で決めた題", description: "自分で書いた説明" });
  });
});

describe("ヘッダー", () => {
  const sec = (type: string, id: string, hidden = false) => ({ id, type, variant: "", hidden, props: {} });
  const sections = [sec("hero", "h"), sec("concept", "c"), sec("menu", "m"), sec("staff", "st", true), sec("access", "a"), sec("cta", "x")];

  it("設定の無い(以前に作った)ページ: 既定のヘッダーと、よく見られるセクションへのリンク(非表示は除く・3 つまで)", () => {
    const d = normalizeLpDoc({ sections });
    expect(d.header).toEqual({ ...DEFAULT_LP_HEADER, links: [{ sectionId: "m", label: "" }, { sectionId: "a", label: "" }] });
    expect(DEFAULT_LP_HEADER).toMatchObject({ enabled: true, show: "hero", style: "bar", tone: "glass", brand: "name", showButton: true, phone: false, progress: false });
  });

  it("新しい LP: アクセスへのリンクつき", () => {
    const d = starterDoc((() => { let n = 0; return () => `s${++n}`; })());
    expect(d.header.enabled).toBe(true);
    expect(headerLinks(d).map((l) => l.label)).toEqual(["アクセス"]);
  });

  it("壊れた値は既定に、無くなったセクション・重なったリンクは捨て、5 つまで", () => {
    const h = normalizeLpDoc({
      sections,
      header: {
        enabled: false,
        show: "sometimes",
        style: "float",
        tone: "neon",
        brand: "logo",
        logo: "javascript:alert(1)",
        links: [{ sectionId: "m", label: "メニューと料金のご案内です" }, { sectionId: "m", label: "重なり" }, { sectionId: "gone" }, { sectionId: "h" }, { sectionId: "c" }, { sectionId: "a" }, { sectionId: "x" }, { sectionId: "st" }],
        showButton: "yes",
        button: { label: "Web 予約", kind: "tel" },
        phone: true,
        hours: 1,
        progress: true,
      },
    }).header;
    expect(h).toMatchObject({ enabled: false, show: "hero", style: "float", tone: "glass", brand: "logo", logo: null, showButton: true, button: { label: "Web 予約", kind: "tel", url: "" }, phone: true, instagram: false, hours: false, progress: true });
    expect(h.links.map((l) => l.sectionId)).toEqual(["m", "h", "c", "a", "x"]);
    expect(h.links[0].label).toBe("メニューと料金のご案内です".slice(0, 16));
  });

  it("出すリンク: ページの順・非表示のセクションは出さない・名前が空なら既定の名前", () => {
    const d = normalizeLpDoc({ sections, header: { links: [{ sectionId: "a", label: "" }, { sectionId: "st", label: "スタッフ" }, { sectionId: "m", label: "料金" }] } });
    expect(headerLinks(d)).toEqual([
      { id: "m", label: "料金" },
      { id: "a", label: "アクセス" },
    ]);
  });

  it("ヘッダーの中身: 選んだものだけを決めて渡す(お店の情報をまるごと渡さない)", () => {
    const data = {
      shop: { name: " Rota Hair ", phone: "03-1234-5678", address: "東京都", openMin: 600, closeMin: 1140, closedWeekdays: [2] },
      menus: [],
      staff: [{ id: 1, name: "非表示の人", role: null, instagram: null }],
      booking: { enabled: true, url: "/book?from=lp" },
      map: { embedUrl: null, directionsUrl: null, live: true },
      instagram: { username: "rota", profileUrl: "https://www.instagram.com/rota/", connected: false, posts: [] },
      googleReviews: null,
      promotions: [],
      contacts: [],
      sns: DEFAULT_LP_SNS,
      today: "2026-03-10",
    };
    const v = headerView({ ...DEFAULT_LP_HEADER, brand: "logo", logo: "/site-assets/x", phone: true, instagram: true, hours: true }, data);
    expect(v).toEqual({
      name: "Rota Hair",
      logo: "/site-assets/x",
      cta: { href: "/book?from=lp", label: "予約する", external: false },
      tel: { href: "tel:0312345678", number: "03-1234-5678" },
      instagram: "https://www.instagram.com/rota/",
      hours: "10:00〜19:00・火曜定休",
    });
    expect(JSON.stringify(v)).not.toContain("非表示の人");
    expect(headerView({ ...DEFAULT_LP_HEADER, showButton: false }, { ...data, shop: { ...data.shop, phone: "" } })).toMatchObject({ logo: null, cta: null, tel: null, instagram: null, hours: null });
  });

  it("営業時間の表示", () => {
    expect(headerHoursText({ name: "", phone: "", address: "", openMin: 600, closeMin: 1140, closedWeekdays: [4, 2] })).toBe("10:00〜19:00・火・木曜定休");
    expect(headerHoursText({ name: "", phone: "", address: "", openMin: 570, closeMin: 1230, closedWeekdays: [] })).toBe("9:30〜20:30");
  });
});

describe("URL 名", () => {
  it("半角の英小文字・数字・ハイフンだけ", () => {
    expect(slugError("spring-campaign")).toBeNull();
    expect(slugError("2026")).toBeNull();
    expect(slugError("")).toMatch("入力してください");
    expect(slugError("Spring")).toMatch("英小文字");
    expect(slugError("春")).toMatch("英小文字");
    expect(slugError("a--b")).toMatch("英小文字");
    expect(slugError("-a")).toMatch("英小文字");
    expect(slugError("a/b")).toMatch("英小文字");
    expect(slugError("a".repeat(41))).toMatch("40 文字");
  });
  it("仕組みで使う名前は使えない", () => {
    expect(slugError("site")).toMatch("使えません");
    expect(slugError("book")).toMatch("使えません");
    expect(slugError("booking")).toBeNull();
  });
});

describe("ボタンの行き先", () => {
  it("予約: Web 予約がオンなら予約ページ、オフなら電話", () => {
    const b = { label: "ご予約はこちら", kind: "booking" as const, url: "" };
    expect(resolveButton(b, DATA)).toEqual({ href: "https://app.example.com/book", label: "ご予約はこちら", external: false });
    expect(resolveButton(b, { ...DATA, booking: { ...DATA.booking, enabled: false } })).toEqual({ href: "tel:0312345678", label: "ご予約はこちら", external: false });
  });
  it("出せないときはボタンを出さない(電話番号が未設定・URL が不正・文字が空)", () => {
    const noPhone = { ...DATA, shop: { ...DATA.shop, phone: "" } };
    expect(resolveButton({ label: "電話する", kind: "tel", url: "" }, noPhone)).toBeNull();
    expect(resolveButton({ label: "予約", kind: "booking", url: "" }, { ...noPhone, booking: { ...DATA.booking, enabled: false } })).toBeNull();
    expect(resolveButton({ label: "見る", kind: "url", url: "javascript:alert(1)" }, DATA)).toBeNull();
    expect(resolveButton({ label: "  ", kind: "tel", url: "" }, DATA)).toBeNull();
  });
  it("表示されないボタンのあるセクションを見つける(非表示のセクションは数えない)", () => {
    const doc = starterDoc(ids());
    expect(sectionsWithHiddenButton(doc, DATA)).toEqual([]);
    const none = { shop: { ...DATA.shop, phone: "" }, booking: { ...DATA.booking, enabled: false } };
    expect(sectionsWithHiddenButton(doc, none).map((s) => s.type)).toEqual(["hero", "cta"]);
    const hidden = { ...doc, sections: doc.sections.map((s) => (s.type === "cta" ? { ...s, hidden: true } : s)) };
    expect(sectionsWithHiddenButton(hidden, none).map((s) => s.type)).toEqual(["hero"]);
  });
  it("Instagram・Google の行き先: 接続・設定があれば別タブで開き、無ければ出さない", () => {
    const social = {
      ...DATA,
      instagram: { username: "rota.hair", profileUrl: "https://www.instagram.com/rota.hair/", connected: false, posts: [] },
      map: { embedUrl: null, directionsUrl: "https://www.google.com/maps/dir/?api=1&destination=x", live: true },
    };
    expect(resolveButton({ label: "フォロー", kind: "instagram", url: "" }, social)).toEqual({ href: "https://www.instagram.com/rota.hair/", label: "フォロー", external: true });
    expect(resolveButton({ label: "経路", kind: "map", url: "" }, social)?.href).toContain("/maps/dir/");
    expect(resolveButton({ label: "フォロー", kind: "instagram", url: "" }, DATA)).toBeNull();
    expect(resolveButton({ label: "経路", kind: "map", url: "" }, { ...social, map: undefined })).toBeNull();
    const doc = starterDoc(ids());
    const igHero = { ...doc, sections: doc.sections.map((s) => (s.type === "hero" ? { ...s, props: { ...s.props, button: { label: "見る", kind: "instagram" as const, url: "" } } } : s)) };
    expect(sectionsWithHiddenButton(igHero, DATA).map((s) => s.type)).toEqual(["hero"]);
    expect(sectionsWithHiddenButton(igHero, social)).toEqual([]);
    // 保存値の正規化: Instagram・地図の行き先は受け付け、知らない行き先は既定に戻す。
    // 以前の「口コミを書くページ」(review)は、文字ごと既定のボタンに戻す(「口コミを書く」の文字で予約に飛ばないように)
    const n = normalizeLpDoc({
      sections: [
        { id: "h", type: "hero", props: { button: { label: "x", kind: "map" } } },
        { id: "c", type: "cta", props: { button: { label: "y", kind: "evil" } } },
        { id: "d", type: "cta", props: { button: { label: "Google で口コミを書く", kind: "review" } } },
      ],
    });
    expect((n.sections[0].props as { button: { kind: string } }).button.kind).toBe("map");
    expect((n.sections[1].props as { button: { kind: string; label: string } }).button).toMatchObject({ kind: "booking", label: "y" });
    expect((n.sections[2].props as { button: { kind: string; label: string } }).button).toEqual({ kind: "booking", label: "ご予約はこちら", url: "" });
  });
  it("URL: 外のサイトは別タブで開く", () => {
    expect(resolveButton({ label: "Instagram", kind: "url", url: "https://instagram.com/x" }, DATA)).toEqual({ href: "https://instagram.com/x", label: "Instagram", external: true });
    expect(resolveButton({ label: "メニューへ", kind: "url", url: "#menu" }, DATA)).toEqual({ href: "#menu", label: "メニューへ", external: false });
  });
});

describe("LP 機能のオン・オフと転送先", () => {
  it("既定はオフで、転送もしない(404)", () => {
    expect(normalizeLpSettings(undefined)).toEqual(DEFAULT_LP_SETTINGS);
    expect(offRedirectTarget(DEFAULT_LP_SETTINGS)).toBeNull();
  });
  it("オフ + 転送が有効 + URL があるときだけ転送する", () => {
    const s = normalizeLpSettings({ enabled: false, offRedirect: true, offRedirectUrl: "https://example.com/closed", adminOrigin: "https://app.example.com/settings" });
    expect(s).toEqual({ enabled: false, offRedirect: true, offRedirectUrl: "https://example.com/closed", adminOrigin: "https://app.example.com", businessKind: "", bookingUrl: null, contacts: [], gbpCheck: null, sns: DEFAULT_LP_SNS, ...DEFAULT_SEO_SETTINGS });
    expect(offRedirectTarget(s)).toBe("https://example.com/closed");
    expect(offRedirectTarget({ ...s, enabled: true })).toBeNull(); // オンの間は転送しない
    expect(offRedirectTarget({ ...s, offRedirect: false })).toBeNull();
    expect(offRedirectTarget({ ...s, offRedirectUrl: null })).toBeNull();
  });
  it("不正な URL は保存値から落とす", () => {
    expect(normalizeLpSettings({ offRedirect: true, offRedirectUrl: "javascript:alert(1)" }).offRedirectUrl).toBeNull();
    expect(normalizeLpSettings({ enabled: "true" }).enabled).toBe(false);
  });
  it("業種と予約ボタンの行き先: 以前の保存値(項目なし)は空。業種は前後の空白を除き 20 文字まで、URL は http(s) だけ", () => {
    expect(normalizeLpSettings({ enabled: true })).toMatchObject({ businessKind: "", bookingUrl: null });
    expect(normalizeLpSettings({ businessKind: "  カフェ  ", bookingUrl: "https://reserve.example.com/shop/1" })).toMatchObject({ businessKind: "カフェ", bookingUrl: "https://reserve.example.com/shop/1" });
    expect(normalizeLpSettings({ businessKind: "あ".repeat(30) }).businessKind).toHaveLength(LP_BUSINESS_KIND_MAX);
    expect(normalizeLpSettings({ businessKind: 5, bookingUrl: "javascript:alert(1)" })).toMatchObject({ businessKind: "", bookingUrl: null });
  });
  it("予約ボタンの行き先の入力: 空は OK(使わない)。http(s) 以外はエラー", () => {
    expect(bookingUrlError("")).toBeNull();
    expect(bookingUrlError("https://example.com/r")).toBeNull();
    expect(bookingUrlError("example.com")).toMatch("http");
    expect(bookingUrlError("tel:0312345678")).toMatch("http");
  });
  it("AI への前提: 業種が空ならアプリの既定", () => {
    expect(lpPersona("", "美容室")).toBe("日本の美容室");
    expect(lpPersona(" カフェ ", "お店")).toBe("日本のカフェ");
    expect(lpPersona("", "お店")).toBe("日本のお店");
  });
  it("転送先は http(s) の URL。LP のドメイン自身には転送できない", () => {
    expect(offRedirectUrlError("https://example.com/", ["lp.example.jp"])).toBeNull();
    expect(offRedirectUrlError("", [])).toMatch("http");
    expect(offRedirectUrlError("example.com", [])).toMatch("http");
    expect(offRedirectUrlError("ftp://example.com", [])).toMatch("http");
    expect(offRedirectUrlError("https://LP.example.jp/x", ["lp.example.jp"])).toMatch("自身");
  });
});

describe("Instagram・Google 連携のセクション", () => {
  it("Google の口コミ: 新しい 20 件の中から評価の高い順(同じ星なら新しい順)。新しい順も選べる", () => {
    const r = (id: string, stars: number, date: string) => ({ id, stars, text: id, name: null, date });
    const items = [r("a", 3, "2026-11-10"), r("b", 5, "2026-10-01"), r("c", 5, "2026-11-01"), r("d", 4, "2026-11-15"), r("e", 1, "2026-11-16")];
    expect(pickReviews(items, "rating", 3).map((x) => x.id)).toEqual(["c", "b", "d"]);
    expect(pickReviews(items, "recent", 3).map((x) => x.id)).toEqual(["e", "d", "a"]);
    // 古い口コミ(新しい 20 件より前)は、星が多くても選ばない
    const many = [...Array.from({ length: 20 }, (_, i) => r(`n${i}`, 4, `2026-11-${String(i + 1).padStart(2, "0")}`)), r("old", 5, "2020-01-01")];
    expect(pickReviews(many, "rating", 3).map((x) => x.id)).not.toContain("old");
  });
  it("Google の口コミ: 既定値と正規化", () => {
    const d = normalizeLpDoc({ sections: [{ id: "r", type: "reviews", variant: "scroll", props: { count: 9, sort: "evil", showNames: false } }, { id: "s", type: "reviews" }] });
    expect(d.sections[0]).toMatchObject({ type: "reviews", variant: "scroll", props: { count: 3, sort: "rating", showNames: false, showSummary: true } });
    expect(d.sections[1]).toMatchObject({ variant: "cards", props: { heading: "Google の口コミ", count: 3, sort: "rating" } });
  });
  it("Instagram: 新しく足すと、新しい投稿 3 件を並べる", () => {
    expect(newSection("instagram", "i").props).toMatchObject({ count: 3 });
  });
  it("Google マップ: 既定値と正規化", () => {
    // 以前の「口コミを書く」ボタンの設定(showReview・reviewLabel)は捨てる
    const d = normalizeLpDoc({ sections: [{ id: "m", type: "map", variant: "split", props: { heading: "地図", showReview: true, reviewLabel: "口コミを書く" } }, { id: "n", type: "map", variant: "nope" }] });
    expect(d.sections[0]).toEqual({ id: "m", type: "map", variant: "split", hidden: false, props: { eyebrow: "", heading: "地図", note: "", showAddress: true, directionsLabel: "Google マップで経路を見る" } });
    expect(d.sections[1].variant).toBe("wide");
  });

  it("Instagram: 並べる数は決まった数だけ。アクセスの地図は既定で出す(古い保存値にも)", () => {
    const d = normalizeLpDoc({
      sections: [
        { id: "a", type: "instagram", variant: "scroll", props: { heading: "IG", count: 7, showButton: "yes", buttonLabel: "x".repeat(60) } },
        { id: "b", type: "access", variant: "map", props: { heading: "アクセス" } },
        { id: "c", type: "instagram", variant: "nope", props: { count: 12 } },
      ],
    });
    // 並べる数が決まった数でなければ、既定の 3 件(新しい投稿 3 つ)
    expect(d.sections[0]).toMatchObject({ type: "instagram", variant: "scroll", props: { heading: "IG", count: 3, showButton: true } });
    expect((d.sections[0].props as { buttonLabel: string }).buttonLabel).toHaveLength(40);
    expect(d.sections[1]).toMatchObject({ variant: "map", props: { showMap: true, showHours: true } });
    expect(d.sections[2]).toMatchObject({ variant: "grid", props: { count: 12 } });
  });
});

describe("予約ボタンの行き先(外部の予約サイト・Web 予約なし)", () => {
  const shop = { name: "店", phone: "", address: "", openMin: 600, closeMin: 1140, closedWeekdays: [] };
  const button = { label: "予約する", kind: "booking" as const, url: "" };
  it("外部の予約サイトの URL があれば、そこを新しいタブではなくそのまま開く", () => {
    expect(resolveButton(button, { shop, booking: { enabled: true, url: "https://reserve.example.com/1" } })).toEqual({ href: "https://reserve.example.com/1", label: "予約する", external: false });
  });
  it("予約のページが無く、電話があれば電話。どちらも無ければボタンを出さない", () => {
    expect(resolveButton(button, { shop: { ...shop, phone: "03-1234-5678" }, booking: { enabled: false, url: "" } })).toEqual({ href: "tel:0312345678", label: "予約する", external: false });
    expect(resolveButton(button, { shop, booking: { enabled: false, url: "" } })).toBeNull();
  });
});
