// 余白・帯の判定(core/rhythm.ts の sectionMetrics)と、公開ページの実際の表示が、同じ入力で同じになること。
// 判定が数える「項目」と「出る・出ない」が、表示と食い違うと、帯の割り当て(普通のセクションが 4 つ以上)と余白の区分が実際の見た目とずれる。
// 全種類 × 全デザイン案について、境界の入力(片方だけ入っている・全部空・空と中身の混ざり)で、表示(実際に描いた HTML)と判定を同じ入力で比べる。
// 項目には「Z<番号>_」の目印を入れ、HTML に出た目印の数 = 表示された項目の数として、判定の items と比べる
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { isChapter, showsEyebrow } from "@/lp/core/chapters";
import { cardCols, flowCols, galleryCols, peopleCols, pricePhotoCols, statsCols } from "@/lp/core/columns";
import { LP_SECTIONS, type LpData, type LpSection, newSection } from "@/lp/core/doc";
import { planRhythm, sectionMetrics } from "@/lp/core/rhythm";
import { ALL_CASES, EMPTY_DATA, FULL_DATA, INDUSTRY_TYPES, richSection } from "@/lp/core/__tests__/fixtures";
import { minToHm } from "@/lp/host/format";
import { plainText } from "@/lp/ui/section-kit";
import { LpSectionView } from "@/lp/sections/views";

const render = (s: LpSection, data: LpData, styled = false) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data, text: plainText, editing: false, styled }));
const sec = (type: LpSection["type"], variant: string, props: Record<string, unknown>, id = "t1"): LpSection => {
  const s = newSection(type, id);
  return { ...s, variant, props: { ...s.props, ...props } } as LpSection;
};
const variantsOf = (type: LpSection["type"]) => LP_SECTIONS[type].variants.map((v) => v.id);
/** HTML に出た「Z<番号>_」の目印の、種類の数(= 表示された項目の数) */
const shownTokens = (html: string) => new Set([...html.matchAll(/Z(\d+)_/g)].map((m) => m[1])).size;
/** 欄の集まりの、すべての組み合わせ(空の組み合わせも含む) */
const subsets = <T>(xs: readonly T[]): T[][] => xs.reduce<T[][]>((acc, x) => [...acc, ...acc.map((s) => [...s, x])], [[]]);
const label = (fields: string[]) => (fields.length ? fields.join("+") : "全部空");

/** 比べる 1 回分: 判定と表示が同じ(出る・出ない / 項目の数)。shown = 表示される項目の数の期待(表示側の考え方) */
function expectSame(s: LpSection, data: LpData, shown: number, why: string) {
  for (const styled of [false, true]) {
    const html = render(s, data, styled);
    const m = sectionMetrics(s, data);
    expect(m.rendered, `${why}: 出る・出ない(判定 ${m.rendered} / 表示 ${html !== ""})`).toBe(html !== "");
    expect(m.items, `${why}: 項目の数(判定 ${m.items} / 表示 ${shownTokens(html)})`).toBe(shownTokens(html));
    expect(shownTokens(html), `${why}: 表示の期待`).toBe(shown);
  }
}

// ---- 項目を持つ種類(欄の組み合わせごとに、1 つだけ入れる / 全部を混ぜて入れる) ----
type ListSpec = {
  type: LpSection["type"];
  /** 項目の欄(これらのうち、入っている欄だけ目印を入れる) */
  fields: string[];
  /** 目印つきの項目を、種類の props にする */
  props: (items: Record<string, string>[]) => Record<string, unknown>;
  /** 表示側の考え方(表示される条件)。判定とは別に書き、実際に描いた結果と比べる */
  shownWhen: (present: string[]) => boolean;
  display: string;
};

const priceRow = (x: Record<string, string>) => ({ name: x.name, price: x.price, from: false, unit: x.unit, duration: "", desc: x.desc, tag: "", photo: null });
const LISTS: ListSpec[] = [
  { type: "reasons", fields: ["title", "body"], props: (xs) => ({ items: xs.map((x) => ({ title: x.title, body: x.body })) }), shownWhen: (p) => p.includes("title") || p.includes("body"), display: "見出しか本文のどちらか" },
  { type: "voices", fields: ["text", "name", "attribute"], props: (xs) => ({ items: xs.map((x) => ({ text: x.text, name: x.name, attribute: x.attribute })) }), shownWhen: (p) => p.includes("text"), display: "声の本文" },
  { type: "faq", fields: ["q", "a"], props: (xs) => ({ items: xs.map((x) => ({ q: x.q, a: x.a })) }), shownWhen: (p) => p.includes("q"), display: "質問" },
  { type: "stats", fields: ["value", "unit", "label", "caption"], props: (xs) => ({ items: xs.map((x) => ({ value: x.value, unit: x.unit, label: x.label, caption: x.caption })) }), shownWhen: (p) => p.includes("value"), display: "数字" },
  { type: "flow", fields: ["title", "body", "duration"], props: (xs) => ({ steps: xs.map((x) => ({ title: x.title, body: x.body, duration: x.duration, image: null })) }), shownWhen: (p) => p.includes("title") || p.includes("body"), display: "見出しか説明のどちらか" },
  {
    type: "people",
    fields: ["name", "role", "bio", "fact"],
    props: (xs) => ({ items: xs.map((x) => ({ name: x.name, role: x.role, bio: x.bio, facts: [x.fact, ""], photo: null, links: [] })) }),
    shownWhen: (p) => p.includes("name"),
    display: "名前",
  },
  { type: "info", fields: ["label", "value"], props: (xs) => ({ shopRows: false, rows: xs.map((x) => ({ label: x.label, value: x.value, kind: "text" })) }), shownWhen: (p) => p.includes("value"), display: "値(項目名だけの行は出ない)" },
  { type: "news", fields: ["title", "body", "tag"], props: (xs) => ({ limit: 5, staleDays: 0, items: xs.map((x) => ({ date: "", title: x.title, body: x.body, tag: x.tag, url: "", image: null })) }), shownWhen: (p) => p.includes("title"), display: "見出し" },
  {
    type: "price",
    fields: ["name", "price", "desc", "unit"],
    // 2 つのカテゴリに交互に入れる(行の無いカテゴリが出ないことも確かめる)
    props: (xs) => ({ categories: [{ name: "カテゴリ A", note: "", rows: xs.filter((_, i) => i % 2 === 0).map(priceRow) }, { name: "カテゴリ B", note: "", rows: xs.filter((_, i) => i % 2 === 1).map(priceRow) }] }),
    shownWhen: (p) => p.includes("name"),
    display: "品名(価格が空でも出る。価格だけの行は出ない)",
  },
];

describe("項目を持つ種類: 表示と判定が、境界の入力で同じ", () => {
  for (const spec of LISTS) {
    describe(`${spec.type}(表示される条件: ${spec.display})`, () => {
      for (const variant of variantsOf(spec.type)) {
        it(`${variant}: 欄の組み合わせごとに 1 項目(片方だけ・全部空)`, () => {
          for (const present of subsets(spec.fields)) {
            const item = Object.fromEntries(spec.fields.map((f) => [f, present.includes(f) ? `Z0_${f}Z` : ""]));
            const s = sec(spec.type, variant, spec.props([item]));
            expectSame(s, EMPTY_DATA, spec.shownWhen(present) ? 1 : 0, `${spec.type}/${variant} ${label(present)}`);
          }
        });
        it(`${variant}: 全部の組み合わせを混ぜて入れる(空と中身の混ざり)`, () => {
          const sets = subsets(spec.fields);
          const items = sets.map((present, i) => Object.fromEntries(spec.fields.map((f) => [f, present.includes(f) ? `Z${i}_${f}Z` : ""])));
          const s = sec(spec.type, variant, spec.props(items));
          const want = sets.filter((p) => spec.shownWhen(p)).length;
          // お知らせは出す件数に上限がある(判定も同じ上限を使う)ので、上限までの数になる
          const cap = spec.type === "news" ? (variant === "cards" ? 4 : 5) : Infinity;
          expectSame(s, EMPTY_DATA, Math.min(want, cap), `${spec.type}/${variant} 混ざり`);
        });
      }
    });
  }

  // 保存・読み込みの正規化(gallery/def.ts)が、写真の無い項目を落とす。正規化を通らない入力でも、表示は 1 項目ごとに 1 つの枠(<li>)を出し、判定も項目の数(images.length)を数える
  describe("gallery: 1 項目 = 1 つの枠(写真が空の項目は、グレーの枠で出る。判定も数える)", () => {
    for (const variant of variantsOf("gallery")) {
      it(`${variant}`, () => {
        const IMG = (n: number) => `/site-assets/${String(n).padStart(32, "0")}`;
        const cases: [string, { src: string; caption: string }[]][] = [
          ["写真だけ", [{ src: IMG(1), caption: "" }]],
          ["写真とキャプション", [{ src: IMG(1), caption: "Z0_cZ" }]],
          ["キャプションだけ(写真が空)", [{ src: "", caption: "Z0_cZ" }]],
          ["全部空", [{ src: "", caption: "" }]],
          ["混ざり", [{ src: IMG(1), caption: "Z0_cZ" }, { src: "", caption: "Z1_cZ" }, { src: IMG(2), caption: "" }, { src: "", caption: "" }]],
        ];
        for (const [why, images] of cases) {
          const s = sec("gallery", variant, { images });
          const html = render(s, EMPTY_DATA);
          const m = sectionMetrics(s, EMPTY_DATA);
          const imgs = html.match(/<li[ >]/g)?.length ?? 0;
          expect(m.rendered, `${variant} ${why}: 出る・出ない`).toBe(html !== "");
          expect(m.items, `${variant} ${why}: 枠の数(判定 ${m.items} / 表示 ${imgs})`).toBe(imgs);
        }
      });
    }
  });
});

// ---- 連絡手段(登録のある手段だけ出る) ----
describe("contact: 登録のある連絡手段だけ出る(登録のない参照は出ない)", () => {
  const data = (n: number): LpData => ({ ...EMPTY_DATA, contacts: Array.from({ length: n }, (_, i) => ({ id: `c${i}`, kind: "line", label: `Z${i}_cZ`, value: "https://lin.ee/x" })) });
  for (const variant of variantsOf("contact")) {
    it(`${variant}: 登録あり・登録なし・名前なしの混ざり`, () => {
      const method = (ref: string, label = "") => ({ ref, label, note: "", primary: false });
      const cases: [string, ReturnType<typeof method>[], number][] = [
        ["登録のある手段(名前なし)", [method("c0")], 1],
        ["登録のない手段", [method("missing")], 0],
        ["登録のない手段に名前だけ付いている", [method("missing", "Z9_xZ")], 0],
        ["混ざり", [method("c0"), method("missing"), method("c1", "Z1_cZ"), method("missing", "Z8_yZ")], 2],
        ["手段が無い", [], 0],
      ];
      for (const [why, methods, shown] of cases) expectSame(sec("contact", variant, { methods }), data(2), shown, `contact/${variant} ${why}`);
    });
  }
});

// ---- お店のデータで決まる種類 ----
const withShop = (shop: Partial<LpData["shop"]>, extra: Partial<LpData> = {}): LpData => ({ ...EMPTY_DATA, ...extra, shop: { ...EMPTY_DATA.shop, ...shop } });

describe("お店の情報の行(アクセス・基本情報の店舗情報): 住所・電話・営業時間・定休日", () => {
  const SHOPS: [string, Partial<LpData["shop"]>][] = [
    ["何も無い", {}],
    ["住所だけ", { address: "Z0_addrZ" }],
    ["空白だけの住所", { address: "   " }],
    ["電話だけ", { phone: "03-1234-5678" }],
    ["数字の無い電話", { phone: "---" }],
    ["定休日だけ", { closedWeekdays: [0] }],
    ["全部", { address: "Z0_addrZ", phone: "03-1234-5678", closedWeekdays: [2, 0] }],
  ];
  // 営業時間の行は、営業時間の文字(例 09:01〜18:02)で見分ける。定休日は「曜日」の文字
  const rowsShown = (html: string, shop: LpData["shop"], hours: boolean) =>
    (html.includes("Z0_addrZ") ? 1 : 0) + (shop.phone && html.includes(shop.phone) ? 1 : 0) + (hours && html.includes(`${minToHm(shop.openMin)}〜${minToHm(shop.closeMin)}`) ? 1 : 0) + (hours && html.includes("曜日") ? 1 : 0);
  const timed = { openMin: 541, closeMin: 1082 };

  for (const variant of variantsOf("access")) {
    it(`access/${variant}: 営業時間の表示あり・なし`, () => {
      for (const [why, shop] of SHOPS) {
        for (const showHours of [true, false]) {
          const data = withShop({ ...timed, ...shop });
          const s = sec("access", variant, { showHours, showMap: false });
          for (const styled of [false, true]) {
            const html = render(s, data, styled);
            const m = sectionMetrics(s, data);
            expect(m.rendered, `access/${variant} ${why}`).toBe(html !== "");
            expect(m.items, `access/${variant} ${why} 営業時間${showHours ? "あり" : "なし"}: 行の数`).toBe(rowsShown(html, data.shop, showHours));
          }
        }
      }
    });
  }
  for (const variant of variantsOf("info")) {
    it(`info/${variant}: 店舗情報の行(営業時間はいつも出る。住所・電話・定休日は設定があるとき)`, () => {
      for (const [why, shop] of SHOPS) {
        const data = withShop({ ...timed, ...shop });
        const s = sec("info", variant, { shopRows: true, rows: [] });
        for (const styled of [false, true]) {
          const html = render(s, data, styled);
          const m = sectionMetrics(s, data);
          expect(m.rendered, `info/${variant} ${why}`).toBe(html !== "");
          expect(m.items, `info/${variant} ${why}: 行の数`).toBe(rowsShown(html, data.shop, true));
        }
      }
    });
  }
});

describe("お店のデータで決まる種類(メニュー・キャンペーン・スタッフ・Instagram・口コミ・地図・お知らせの Instagram): 出る・出ない / 数", () => {
  const menus = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Z${i}_mZ`, category: "cut", price: 1000, durationMin: 30, description: null }));
  for (const variant of variantsOf("menu")) {
    it(`menu/${variant}: 0・3 件・一部を隠す`, () => {
      expectSame(sec("menu", variant, {}), withShop({}, { menus: menus(0) }), 0, `menu/${variant} 0 件`);
      expectSame(sec("menu", variant, {}), withShop({}, { menus: menus(3) }), 3, `menu/${variant} 3 件`);
      expectSame(sec("menu", variant, { hiddenMenuIds: [2] }), withShop({}, { menus: menus(3) }), 2, `menu/${variant} 1 件隠す`);
      expectSame(sec("menu", variant, { hiddenMenuIds: [1, 2, 3] }), withShop({}, { menus: menus(3) }), 0, `menu/${variant} 全部隠す`);
    });
  }

  it("campaign: プロモーションの数(表示する・しない / 隠す)", () => {
    const promos = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Z${i}_pZ`, setPrice: 1000, regularPrice: 1200, menuText: "", startDate: null, endDate: null }));
    for (const variant of variantsOf("campaign")) {
      for (const [why, props, n, shown] of [
        ["2 件", { showPromotions: true }, 2, 2],
        ["表示しない", { showPromotions: false }, 2, 0],
        ["1 件隠す", { showPromotions: true, hiddenPromotionIds: [1] }, 2, 1],
        ["0 件", { showPromotions: true }, 0, 0],
      ] as const) {
        const s = sec("campaign", variant, { body: "", ...props });
        const data = withShop({}, { promotions: promos(n) });
        for (const styled of [false, true]) {
          const html = render(s, data, styled);
          const m = sectionMetrics(s, data);
          expect(m.rendered, `campaign/${variant} ${why}`).toBe(html !== "");
          expect(m.items, `campaign/${variant} ${why}`).toBe(shown);
          expect(shownTokens(html), `campaign/${variant} ${why}`).toBe(shown);
        }
      }
    }
  });

  it("staff: スタッフの数(0・3 人)", () => {
    const staff = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Z${i}_sZ`, role: null, instagram: null }));
    for (const variant of variantsOf("staff")) {
      expectSame(sec("staff", variant, {}), withShop({}, { staff: staff(0) }), 0, `staff/${variant} 0 人`);
      expectSame(sec("staff", variant, {}), withShop({}, { staff: staff(3) }), 3, `staff/${variant} 3 人`);
    }
  });

  it("instagram: 投稿の数(連携なし・連携あり 0 件・投稿あり・件数の上限)", () => {
    const ig = (n: number): LpData["instagram"] => ({ username: "u", profileUrl: "https://www.instagram.com/u/", connected: true, posts: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, src: `/site-assets/ig/p${i}`, permalink: `https://www.instagram.com/p/p${i}/`, alt: `Z${i}_iZ` })) });
    for (const variant of variantsOf("instagram")) {
      for (const [why, data, props] of [
        ["連携なし", withShop({}), { count: 6 }],
        ["連携あり・投稿 0 件・ボタンあり", withShop({}, { instagram: ig(0) }), { count: 6, showButton: true, buttonLabel: "フォロー" }],
        ["連携あり・投稿 0 件・ボタンの名前が空", withShop({}, { instagram: ig(0) }), { count: 6, showButton: true, buttonLabel: "" }],
        ["連携あり・投稿 0 件・ボタンなし", withShop({}, { instagram: ig(0) }), { count: 6, showButton: false, buttonLabel: "フォロー" }],
        ["投稿 12 件・上限 6", withShop({}, { instagram: ig(12) }), { count: 6 }],
        ["投稿 2 件・上限 6", withShop({}, { instagram: ig(2) }), { count: 6 }],
      ] as const) {
        const s = sec("instagram", variant, props);
        for (const styled of [false, true]) {
          const html = render(s, data, styled);
          const m = sectionMetrics(s, data);
          expect(m.rendered, `instagram/${variant} ${why}`).toBe(html !== "");
          expect(m.items, `instagram/${variant} ${why}`).toBe(shownTokens(html));
        }
      }
    }
  });

  it("reviews: 口コミの数(連携なし・0 件・件数の上限)", () => {
    const g = (n: number): LpData["googleReviews"] => ({ average: 4.5, total: n, url: "https://www.google.com/maps/place/?q=x", items: Array.from({ length: n }, (_, i) => ({ id: `r${i}`, stars: 5, text: `Z${i}_rZ`, name: null, date: "2026-10-01T03:00:00Z" })) });
    for (const variant of variantsOf("reviews")) {
      for (const [why, data] of [["連携なし", withShop({})], ["0 件", withShop({}, { googleReviews: g(0) })], ["2 件", withShop({}, { googleReviews: g(2) })], ["10 件", withShop({}, { googleReviews: g(10) })]] as const) {
        const s = sec("reviews", variant, { count: 3, sort: "recent" });
        for (const styled of [false, true]) {
          const html = render(s, data, styled);
          const m = sectionMetrics(s, data);
          expect(m.rendered, `reviews/${variant} ${why}`).toBe(html !== "");
          expect(m.items, `reviews/${variant} ${why}`).toBe(shownTokens(html));
        }
      }
    }
  });

  it("map: 地図の埋め込み・経路だけ・どちらも無い", () => {
    for (const variant of variantsOf("map")) {
      for (const [why, map] of [
        ["どちらも無い", { embedUrl: null, directionsUrl: null }],
        ["埋め込みだけ", { embedUrl: FULL_DATA.map.embedUrl, directionsUrl: null }],
        ["経路だけ", { embedUrl: null, directionsUrl: FULL_DATA.map.directionsUrl }],
        ["両方", { embedUrl: FULL_DATA.map.embedUrl, directionsUrl: FULL_DATA.map.directionsUrl }],
      ] as const) {
        const data = withShop({}, { map: { ...EMPTY_DATA.map, ...map } });
        const s = sec("map", variant, {});
        for (const styled of [false, true]) {
          const html = render(s, data, styled);
          expect(sectionMetrics(s, data).rendered, `map/${variant} ${why}`).toBe(html !== "");
        }
      }
    }
  });

  it("news: お知らせが 0 件でも Instagram があれば、誘導の帯が出る(出る・出ないが同じ)", () => {
    const ig = { username: "u", profileUrl: "https://www.instagram.com/u/", connected: true, posts: [] };
    for (const variant of variantsOf("news")) {
      for (const [why, data] of [["Instagram なし", withShop({})], ["Instagram あり", withShop({}, { instagram: ig })]] as const) {
        const s = sec("news", variant, { items: [] });
        for (const styled of [false, true]) {
          const html = render(s, data, styled);
          expect(sectionMetrics(s, data).rendered, `news/${variant} ${why}`).toBe(html !== "");
        }
      }
    }
  });
});

describe("全種類 × 全デザイン案 × 既定の内容(新しく足した直後): 出る・出ないが判定と同じ", () => {
  it("お店のデータが空でも十分でも", () => {
    for (const data of [EMPTY_DATA, FULL_DATA]) {
      for (const type of Object.keys(LP_SECTIONS) as LpSection["type"][]) {
        for (const variant of variantsOf(type)) {
          const s = sec(type, variant, {});
          for (const styled of [false, true]) {
            const html = render(s, data, styled);
            expect(sectionMetrics(s, data).rendered, `${type}/${variant}(${data === EMPTY_DATA ? "お店のデータ無し" : "あり"})`).toBe(html !== "");
          }
        }
      }
    }
  });
});

describe("価格表: 帯の割り当て(普通のセクション 3 つ → 4 つ)が、表示される行で変わる", () => {
  const concept = (id: string) => sec("concept", "center", { body: "あ".repeat(200) }, id); // 本文 161 字以上 = 普通
  const price = (rows: { name: string; price: string }[]) => sec("price", "list", { categories: [{ name: "A", note: "", rows: rows.map((r) => ({ name: r.name, price: r.price, from: false, unit: "", duration: "", desc: "", tag: "", photo: null })) }] }, "p");
  const hero = sec("hero", "center", {}, "h");
  const bandsOf = (list: LpSection[]) => [...planRhythm(list, EMPTY_DATA).values()].slice(1).map((r) => r.band);

  it("品名あり・値段なしの行: 表示される = 4 つ目の普通のセクションになり、帯(a・b)が付く", () => {
    const s = price([{ name: "カット", price: "" }]);
    expect(render(s, EMPTY_DATA)).toContain("カット");
    expect(sectionMetrics(s, EMPTY_DATA).rendered).toBe(true);
    expect(bandsOf([hero, concept("a"), concept("b"), concept("c"), s])).toEqual(["a", "b", "a", "b"]);
  });

  it("値段あり・品名なしの行: 表示されない = 3 つのまま。価格表は判定に入らず、帯は付かない(全部 a)", () => {
    const s = price([{ name: "", price: "¥1,000" }]);
    expect(render(s, EMPTY_DATA)).toBe("");
    expect(sectionMetrics(s, EMPTY_DATA).rendered).toBe(false);
    const plan = planRhythm([hero, concept("a"), concept("b"), concept("c"), s], EMPTY_DATA);
    expect(plan.has("p")).toBe(false);
    expect([...plan.values()].slice(1).map((r) => r.band)).toEqual(["a", "a", "a"]);
  });

  it("境界: 普通のセクション 3 つ = 帯なし(全部 a)/ 4 つ = 帯あり。価格表が出るかどうかだけが違う", () => {
    const shown = price([{ name: "カット", price: "" }]);
    const hidden = price([{ name: "", price: "¥1" }]);
    expect(bandsOf([hero, concept("a"), concept("b"), shown])).toEqual(["a", "a", "a"]); // 3 つ
    expect(bandsOf([hero, concept("a"), concept("b"), concept("c"), shown])).toEqual(["a", "b", "a", "b"]); // 4 つ
    expect(bandsOf([hero, concept("a"), concept("b"), concept("c"), hidden])).toEqual(["a", "a", "a"]); // 価格表が出ないので 3 つ
  });

  it("数える行 = 表示される行(品名のある行。価格の有無は見ない)", () => {
    const s = price([{ name: "A", price: "1" }, { name: "B", price: "" }, { name: "", price: "3" }, { name: "  ", price: "" }]);
    const html = render(s, EMPTY_DATA);
    expect(sectionMetrics(s, EMPTY_DATA).items).toBe(2);
    expect(html).toContain("A");
    expect(html).toContain("B");
  });
});

// ---- 章の番号・英字ラベル(P6b。core/chapters.ts) ----
// 判定(showsEyebrow・isChapter)と、実際に描いた HTML が、同じ入力で同じになる: 英字ラベル(lp-eyebrow)が出るか / 章の番号(data-lp-ch)が付くか。
// 英字ラベル・見出し・要約を、空 / ありの組み合わせで入れる(全種類 × 全デザイン案)
describe("章の番号・英字ラベル: 表示と判定が、同じ入力で同じ", () => {
  const renderPlanned = (s: LpSection, data: LpData) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data, text: plainText, editing: false, styled: true, rhythm: planRhythm([s], data).get(s.id) }));
  const KEYS = (s: LpSection): string[] => ["eyebrow", s.type === "campaign" ? "title" : "heading", "lead"].filter((k) => k in (s.props as Record<string, unknown>));
  for (const data of [FULL_DATA, EMPTY_DATA]) {
    it(`全種類 × 全デザイン案 × 欄の組み合わせ(お店のデータ ${data === FULL_DATA ? "あり" : "無し"})`, () => {
      let checked = 0;
      for (const { type, variant } of ALL_CASES) {
        const base = richSection(type, variant, "x");
        for (const present of subsets(KEYS(base))) {
          const props = { ...(base.props as Record<string, unknown>) };
          for (const k of KEYS(base)) props[k] = present.includes(k) ? `Z0_${k}Z` : "";
          const s = { ...base, props } as LpSection;
          const html = renderPlanned(s, data);
          if (html === "") continue; // 公開ページに出ない(数えない)
          const why = `${type}/${variant} ${label(present)}`;
          if (type !== "hero") {
            expect(html.includes("lp-eyebrow"), `${why}: 英字ラベル(判定 ${showsEyebrow(s)})`).toBe(showsEyebrow(s));
          }
          expect(html.includes("data-lp-ch"), `${why}: 章の番号(判定 ${isChapter(s)})`).toBe(isChapter(s));
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(200);
    });
  }
});

// ---- 列数(P6b。core/columns.ts) ----
// 表示の列数(新方式の並べる箱に付く data-lp-cols)と、判定(planRhythm の counts を、core/columns.ts の関数に入れた値)が、同じ入力で同じになる。
// 項目は 0〜9 個(全部の欄に目印を入れる)に、空の項目を混ぜても、列数は変わらない(空の項目は公開ページに出ないため)
describe("列数: 表示と判定が、項目の数ごとに同じ", () => {
  const colsOf = (html: string): number[] => [...html.matchAll(/data-lp-cols="(\d+)"/g)].map((m) => Number(m[1]));
  const renderPlanned = (s: LpSection, counts?: ReadonlyMap<string, readonly number[]>) =>
    renderToStaticMarkup(createElement(LpSectionView, { section: s, data: EMPTY_DATA, text: plainText, editing: false, styled: true, rhythm: planRhythm([s], EMPTY_DATA, { counts }).get(s.id) }));
  const full = (spec: ListSpec, n: number, empties = 0) =>
    [...Array.from({ length: n }, (_, i) => Object.fromEntries(spec.fields.map((f) => [f, `Z${i}_${f}Z`]))), ...Array.from({ length: empties }, () => Object.fromEntries(spec.fields.map((f) => [f, ""])))];
  const spec = (type: LpSection["type"]) => LISTS.find((x) => x.type === type)!;

  type Case = { type: LpSection["type"]; variant: string; max: number; cols: (n: number) => number };
  const CASES: Case[] = [
    { type: "stats", variant: "row", max: 8, cols: statsCols },
    { type: "stats", variant: "band", max: 8, cols: statsCols },
    { type: "people", variant: "cards", max: 12, cols: peopleCols },
    { type: "reasons", variant: "cards", max: 6, cols: cardCols },
    { type: "voices", variant: "cards", max: 12, cols: cardCols },
    { type: "news", variant: "cards", max: 4, cols: cardCols },
    { type: "flow", variant: "horizontal", max: 8, cols: (n) => flowCols(n, false, true) },
    { type: "flow", variant: "photo", max: 8, cols: (n) => flowCols(n, true, true) },
  ];
  for (const c of CASES) {
    it(`${c.type}/${c.variant}: 0〜${c.max} 個(空の項目を混ぜても同じ)`, () => {
      const sp = spec(c.type);
      for (let n = 1; n <= c.max; n++) {
        for (const empties of [0, 2]) {
          const items = full(sp, n, empties);
          const s = sec(c.type, c.variant, c.type === "news" ? { ...sp.props(items), limit: 5, staleDays: 0 } : sp.props(items));
          const html = renderPlanned(s);
          const plan = planRhythm([s], EMPTY_DATA).get(s.id);
          expect(plan?.counts[0], `${c.type}/${c.variant} ${n} 個(空 ${empties}): 判定の個数`).toBe(n);
          expect(colsOf(html), `${c.type}/${c.variant} ${n} 個(空 ${empties}): 表示の列数(判定 ${c.cols(n)})`).toEqual([c.cols(n)]);
        }
      }
    });
  }

  it("料金表(写真つき): カテゴリごとに、行の数から決める(2 列まで。3 行でも 2 列)", () => {
    const sp = spec("price");
    for (let n = 1; n <= 8; n++) {
      const rows = Array.from({ length: n }, (_, i) => ({ name: `Z${i}_n`, price: "1", from: false, unit: "", duration: "", desc: "", tag: "", photo: null }));
      const s = sec("price", "photo", { categories: [{ name: "A", note: "", rows }] });
      const html = renderPlanned(s);
      expect(planRhythm([s], EMPTY_DATA).get(s.id)?.counts, `行 ${n}`).toEqual([n]);
      expect(colsOf(html), `行 ${n}`).toEqual([pricePhotoCols(n)]);
      expect(Math.max(...colsOf(html)), "2 列まで").toBeLessThanOrEqual(2);
    }
    expect(sp.type).toBe("price");
    // カテゴリが 2 つ: 行の数はカテゴリごと(出ないカテゴリは 0)
    const two = sec("price", "photo", { categories: [{ name: "A", note: "", rows: [{ name: "Z0_a", price: "", from: false, unit: "", duration: "", desc: "", tag: "", photo: null }] }, { name: "B", note: "", rows: [] }, { name: "C", note: "", rows: [0, 1, 2].map((i) => ({ name: `Z${i + 1}_c`, price: "", from: false, unit: "", duration: "", desc: "", tag: "", photo: null })) }] });
    expect(planRhythm([two], EMPTY_DATA).get(two.id)?.counts).toEqual([1, 0, 3]);
    expect(colsOf(renderPlanned(two))).toEqual([pricePhotoCols(1), pricePhotoCols(3)]);
  });

  it("ギャラリー(格子): 枚数ごと", () => {
    for (let n = 1; n <= 9; n++) {
      const images = Array.from({ length: n }, (_, i) => ({ src: `/site-assets/${String(i + 1).padStart(32, "0")}`, caption: "" }));
      const s = sec("gallery", "grid", { images });
      expect(colsOf(renderPlanned(s)), `${n} 枚`).toEqual([galleryCols(n)]);
      expect(planRhythm([s], EMPTY_DATA).get(s.id)?.counts).toEqual([n]);
    }
  });

  it("編集画面の固定: 打っている間は、固定した個数で列数を決める(公開される個数が変わっても、列数は動かない)", () => {
    const sp = spec("reasons");
    const s = sec("reasons", "cards", sp.props(full(sp, 1, 1)));
    const frozen = new Map([[s.id, [4]]]); // 打ち始めは 4 個だった
    expect(colsOf(renderPlanned(s, frozen))).toEqual([cardCols(4)]);
    expect(colsOf(renderPlanned(s))).toEqual([cardCols(1)]);
  });

  it("従来方式の表示には、列数の印も固定の個数も付かない(HTML が変わらない)", () => {
    // 業種向けの 6 種類(P7a・P7b)は新しい種類で、従来方式でも列数の印を付ける(CSS が列数を決めるため)。ほかの種類の HTML は変わらない
    for (const { type, variant } of ALL_CASES.filter((c) => !INDUSTRY_TYPES.includes(c.type))) {
      const s = richSection(type, variant, "x");
      expect(render(s, FULL_DATA, false), `${type}/${variant}`).not.toContain("data-lp-cols");
    }
  });
});
