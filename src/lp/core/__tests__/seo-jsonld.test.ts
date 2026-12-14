import { describe, expect, it } from "vitest";
import { buildBreadcrumbJsonLd, buildShopJsonLd, openingHoursSpec, pageJsonLd, serializeJsonLd, type ShopLdInput } from "../seo-jsonld";
import { SCHEMA_TYPES } from "../seo-settings";

const base: ShopLdInput = {
  type: "HairSalon",
  name: "ロタ美容室",
  address: "東京都渋谷区神南 1-2-3",
  phone: "03-1234-5678",
  url: "https://example.com/",
  shop: { openMin: 9 * 60 + 30, closeMin: 18 * 60, closedWeekdays: [2] },
  sameAs: [],
  logo: null,
  menuUrl: null,
};
type Obj = Record<string, unknown>;

describe("店舗情報(JSON-LD)", () => {
  it("お店の種類 6 つが、そのまま @type になる", () => {
    for (const t of SCHEMA_TYPES) expect((buildShopJsonLd({ ...base, type: t }) as Obj)["@type"]).toBe(t);
  });

  it("名前・住所(1 本の streetAddress・JP)・電話・URL・営業時間", () => {
    const j = buildShopJsonLd(base) as Obj;
    expect(j["@context"]).toBe("https://schema.org");
    expect(j.name).toBe("ロタ美容室");
    expect(j.address).toEqual({ "@type": "PostalAddress", streetAddress: "東京都渋谷区神南 1-2-3", addressCountry: "JP" });
    expect(j.telephone).toBe("03-1234-5678");
    expect(j.url).toBe("https://example.com/");
    expect(j.openingHoursSpecification).toEqual({ "@type": "OpeningHoursSpecification", dayOfWeek: ["Sunday", "Monday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "09:30", closes: "18:00" });
  });

  it("店名か住所が空なら出さない", () => {
    expect(buildShopJsonLd({ ...base, name: "  " })).toBeNull();
    expect(buildShopJsonLd({ ...base, address: "" })).toBeNull();
    expect(pageJsonLd({ shop: { ...base, name: "" }, isHome: true, multiPage: false, homeName: "ホーム", homeUrl: "https://example.com/", pageName: "ホーム", pageUrl: "https://example.com/" })).toEqual([]);
  });

  it("持っていない事実は書かない(座標・価格帯・料理の種類・評価・FAQ など)", () => {
    const j = buildShopJsonLd({ ...base, type: "Restaurant", menuUrl: "https://example.com/menu" }) as Obj;
    for (const k of ["geo", "priceRange", "servesCuisine", "aggregateRating", "review", "founder", "employee", "makesOffer", "hasOfferCatalog", "mainEntity"]) expect(j).not.toHaveProperty(k);
  });

  it("電話・営業時間が無ければ、そのキーを出さない。アプリの初期値の営業時間(10:00〜19:00・定休日なし)は事実ではないので出さない", () => {
    const j = buildShopJsonLd({ ...base, phone: "", shop: { openMin: 600, closeMin: 1140, closedWeekdays: [] } }) as Obj;
    expect(j).not.toHaveProperty("telephone");
    expect(j).not.toHaveProperty("openingHoursSpecification");
    expect(openingHoursSpec({ openMin: 600, closeMin: 1140, closedWeekdays: [0] })).not.toBeNull();
    expect(openingHoursSpec({ openMin: 700, closeMin: 600, closedWeekdays: [] })).toBeNull();
    expect(openingHoursSpec({ openMin: 540, closeMin: 1080, closedWeekdays: [0, 1, 2, 3, 4, 5, 6] })).toBeNull();
  });

  it("sameAs は http(s) の URL だけ・重複なし。logo は渡されたときだけ", () => {
    const j = buildShopJsonLd({ ...base, sameAs: ["https://www.instagram.com/rota/", "https://www.instagram.com/rota/", "javascript:alert(1)", "not a url"], logo: "https://example.com/site-assets/abc" }) as Obj;
    expect(j.sameAs).toEqual(["https://www.instagram.com/rota/"]);
    expect(j.logo).toBe("https://example.com/site-assets/abc");
    expect(buildShopJsonLd(base)).not.toHaveProperty("sameAs");
    expect(buildShopJsonLd(base)).not.toHaveProperty("logo");
  });

  it("menu は、飲食店・カフェで、メニューのページが分かるときだけ", () => {
    expect((buildShopJsonLd({ ...base, type: "Restaurant", menuUrl: "https://example.com/menu" }) as Obj).menu).toBe("https://example.com/menu");
    expect((buildShopJsonLd({ ...base, type: "CafeOrCoffeeShop", menuUrl: "https://example.com/menu" }) as Obj).menu).toBe("https://example.com/menu");
    expect(buildShopJsonLd({ ...base, type: "Restaurant", menuUrl: null })).not.toHaveProperty("menu");
    expect(buildShopJsonLd({ ...base, type: "HairSalon", menuUrl: "https://example.com/menu" })).not.toHaveProperty("menu");
  });
});

describe("パンくず", () => {
  it("2 つ以上の要素があるときだけ", () => {
    expect(buildBreadcrumbJsonLd([{ name: "ホーム", url: "https://e.com/" }])).toBeNull();
    expect(buildBreadcrumbJsonLd([{ name: "ホーム", url: "https://e.com/" }, { name: " ", url: "https://e.com/a" }])).toBeNull();
    expect(buildBreadcrumbJsonLd([{ name: "ホーム", url: "https://e.com/" }, { name: "メニュー", url: "https://e.com/menu" }])).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "ホーム", item: "https://e.com/" },
        { "@type": "ListItem", position: 2, name: "メニュー", item: "https://e.com/menu" },
      ],
    });
  });

  it("複数ページのサイトの、ホーム以外のページだけに付く", () => {
    const i = { shop: base, homeName: "ホーム", homeUrl: "https://example.com/", pageName: "メニュー", pageUrl: "https://example.com/menu" };
    const types = (x: unknown[]) => x.map((v) => (v as Obj)["@type"]);
    expect(types(pageJsonLd({ ...i, isHome: false, multiPage: true }))).toEqual(["HairSalon", "BreadcrumbList"]);
    expect(types(pageJsonLd({ ...i, isHome: true, multiPage: true }))).toEqual(["HairSalon"]);
    expect(types(pageJsonLd({ ...i, isHome: false, multiPage: false }))).toEqual(["HairSalon"]);
  });
});

describe("<script> の中に書く文字列", () => {
  it("</script> や <!-- で閉じたり、タグを始めたりできない", () => {
    const evil = '</script><script>alert(1)</script><!-- & \u2028 \u2029';
    const s = serializeJsonLd({ name: evil });
    expect(s).not.toMatch(/[<>&\u2028\u2029]/);
    expect(s).not.toContain("</script");
    expect(JSON.parse(s).name).toBe(evil);
  });
  it("店名に </script> を入れても、出力にそのまま入らない", () => {
    const j = buildShopJsonLd({ ...base, name: "店</script><img src=x onerror=alert(1)>" });
    expect(serializeJsonLd(j)).not.toContain("<");
  });
});

// 構造化データの telephone(見た目ではない分 その 3 の A / N3): 番号が読めるときは、番号の部分だけを半角で入れる。読めないときは入力のまま。カードの表 1〜6 の「構造化データの telephone」の列
describe("店舗情報(JSON-LD): telephone は番号の部分だけ・半角(カードの表 1〜6)", () => {
  const tel = (phone: string) => (buildShopJsonLd({ ...base, phone }) as Obj).telephone;
  const CHANGED: [string, string][] = [
    ["03—1234—5678", "03-1234-5678"],
    ["03―1234―5678", "03-1234-5678"],
    ["03ｰ1234ｰ5678", "03-1234-5678"],
    ["03‒1234‒5678", "03-1234-5678"],
    ["031234—5678", "031234-5678"],
    ["0120—123—456", "0120-123-456"],
    ["090—1234—5678", "090-1234-5678"],
    ["03—1234—5678(受付 10 時〜)", "03-1234-5678"],
    ["03—1234—5678 10時〜", "03-1234-5678"],
    ["03—1234—5678 090—1234—5678", "03-1234-5678"],
    ["03—1234—5678 10", "03-1234-5678"],
    ["TEL 03—1234—5678", "03-1234-5678"],
    ["０３—１２３４—５６７８", "03-1234-5678"],
    ["０３−１２３４−５６７８", "03-1234-5678"],
    ["０３ー１２３４ー５６７８", "03-1234-5678"],
    ["０３（１２３４）５６７８", "03(1234)5678"],
    ["（０３）１２３４−５６７８", "(03)1234-5678"],
    ["０３１２３４５６７８", "0312345678"],
    ["０３−１２３４−５６７８（受付 １０ 時〜）", "03-1234-5678"],
    ["０３−１２３４−５６７８ (受付 10 時〜)", "03-1234-5678"],
    ["ＴＥＬ ０３−１２３４−５６７８", "03-1234-5678"],
    ["＋８１ ３−１２３４−５６７８", "+81 3-1234-5678"],
    ["０９０−１２３４−５６７８", "090-1234-5678"],
    ["０１２０−１２３−４５６", "0120-123-456"],
    ["１１０", "110"],
    ["１１０（緊急）", "110"],
    ["０３-1234-5678", "03-1234-5678"],
    ["03-１２３４-5678", "03-1234-5678"],
    ["０３−１２３４−５６７８　１０時〜", "03-1234-5678"],
    ["０３−１２３４−５６７８ 受付", "03-1234-5678"],
    ["ＴＥＬ ０３−１２３４−５６７８(受付 １０ 時〜)", "03-1234-5678"],
    ["受付 １０ 時〜", "受付 １０ 時〜"],
    ["ＴＥＬ １１０", "ＴＥＬ １１０"],
    ["受付 10 時〜19 時", "受付 10 時〜19 時"],
    ["お問い合わせください", "お問い合わせください"],
    ["TEL 03-1234-5678", "03-1234-5678"],
    ["電話:03-1234-5678", "03-1234-5678"],
    ["Tel. 03-1234-5678", "03-1234-5678"],
    ["03-1234-5678-", "03-1234-5678"],
    ["03ー1234ー5678", "03-1234-5678"],
    ["03−1234−5678", "03-1234-5678"],
  ];
  it.each(CHANGED)("「%s」→「%s」", (phone, want) => {
    expect(tel(phone)).toBe(want);
  });

  const SAME: [string, string][] = [
    ["0312345678—", "0312345678"],
    ["03-1234-5678—10時〜19時", "03-1234-5678"],
    ["03-1234-5678 — 10時〜19時", "03-1234-5678"],
    ["03-1234-5678―平日のみ", "03-1234-5678"],
    ["03-1234-5678—090-1234-5678", "03-1234-5678"],
    ["03—03-1234-5678", "03-1234-5678"],
    ["10—19時 03-1234-5678", "03-1234-5678"],
    ["03—1234—567", "03"],
    ["03—1234—56789", "03"],
    ["+81—3—1234—5678", "+81"],
    ["03-1234-5678", "03-1234-5678"],
    ["03-1234-5678 10", "03-1234-5678"],
    ["03 1234 5678", "03 1234 5678"],
    ["0312345678", "0312345678"],
    ["(03)1234-5678", "(03)1234-5678"],
    ["03 (1234) 5678", "03 (1234) 5678"],
    ["+81 3-1234-5678", "+81 3-1234-5678"],
    ["+81 (0)3-1234-5678", "+81 (0)3-1234-5678"],
    ["03-1234-5678(受付 10 時〜19 時)", "03-1234-5678"],
    ["03-1234-5678 10時〜19時", "03-1234-5678"],
    ["TEL 03-1234-5678(受付 10 時〜)", "03-1234-5678"],
    ["電話 03-1234-5678 / FAX 03-1234-5679", "03-1234-5678"],
    ["10時〜19時 03-1234-5678", "03-1234-5678"],
    ["03-1234-5678 090-1234-5678", "03-1234-5678"],
    ["110(緊急)", "110"],
    ["03-1234-56789", "03-1234-56789"],
    ["03-1234-567", "03-1234-567"],
  ];
  it.each(SAME)("変わらない・番号が読めない入力「%s」→「%s」", (phone, want) => {
    expect(tel(phone)).toBe(want);
  });

  it("電話が空・空白だけなら、telephone を出さない(今までどおり)", () => {
    expect(buildShopJsonLd({ ...base, phone: "   " })).not.toHaveProperty("telephone");
  });
});
