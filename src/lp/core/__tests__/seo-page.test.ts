import { describe, expect, it } from "vitest";
import { normalizeLpDoc } from "../doc";
import { imageSize } from "../image-size";
import { buildHeadMeta, OG_IMAGE_SIZE, shortHash } from "../seo-head";
import { ogCovered, ogText } from "../seo-og";
import { buildPageSeo, ogCatchphrase, type PageSeoInput } from "../seo-page";
import { DEFAULT_SEO_SETTINGS } from "../seo-settings";

const doc = normalizeLpDoc({ sections: [{ id: "h", type: "hero", props: { title: "髪も心も、ほどける場所。", lead: "駅前の小さな美容室です。" } }] });
const shop = { name: "ロタ美容室", phone: "03-1234-5678", address: "東京都渋谷区神南 1-2-3", openMin: 600, closeMin: 1140, closedWeekdays: [] as number[] };
const input = (o: Partial<PageSeoInput> = {}): PageSeoInput => ({
  seo: DEFAULT_SEO_SETTINGS,
  businessKind: "美容室",
  doc,
  pageTitle: "ホーム",
  data: { shop, booking: { enabled: false, url: "" }, instagram: null, contacts: [] },
  page: { slug: "top", isHome: true },
  publishedCount: 1,
  homePublished: true,
  homeLabel: "ホーム",
  opts: { lpHosts: [], origin: "https://app.vercel.app" },
  forceNoindex: false,
  logoPath: null,
  menuPage: null,
  ...o,
});

describe("<head> の内容", () => {
  it("正規の URL・OGP・Twitter カード・ja_JP。画像が無いときは、店名とキャッチコピーから自動(1200×630)", () => {
    const { head } = buildPageSeo(input());
    expect(head.canonical).toBe("https://app.vercel.app/");
    expect(head.robots).toEqual({ index: true, follow: true });
    expect(head.og).toMatchObject({ type: "website", url: "https://app.vercel.app/", siteName: "ロタ美容室", locale: "ja_JP", title: head.title });
    expect(head.og.image).toMatchObject({ width: OG_IMAGE_SIZE.width, height: OG_IMAGE_SIZE.height, alt: "ロタ美容室" });
    expect(head.og.image?.url).toMatch(/^https:\/\/app\.vercel\.app\/site-assets\/og\/top\?v=[a-z0-9]+$/);
    expect(head.twitterCard).toBe("summary_large_image");
  });
  it("サイトの設定の画像があれば、それを絶対 URL で(大きさつき)", () => {
    const { head } = buildPageSeo(input({ seo: { ...DEFAULT_SEO_SETTINGS, shareImage: "/site-assets/share/abcd1234", shareImageWidth: 1200, shareImageHeight: 630, siteName: "別名" } }));
    expect(head.og.image).toEqual({ url: "https://app.vercel.app/site-assets/share/abcd1234", width: 1200, height: 630, alt: "別名" });
    expect(head.og.siteName).toBe("別名");
  });
  it("店名もサイト名も空なら、自動の画像は作らない(カードは summary)", () => {
    const { head } = buildPageSeo(input({ data: { shop: { ...shop, name: "" }, booking: { enabled: false, url: "" }, instagram: null, contacts: [] } }));
    expect(head.og.image).toBeNull();
    expect(head.twitterCard).toBe("summary");
  });
  it("独自ドメインがあれば、正規の URL はそちら", () => {
    const { head } = buildPageSeo(input({ opts: { lpHosts: ["rota-hair.jp"], origin: "https://app.vercel.app" }, page: { slug: "menu", isHome: false } }));
    expect(head.canonical).toBe("https://rota-hair.jp/menu");
    expect(head.og.url).toBe("https://rota-hair.jp/menu");
    expect(head.og.image?.url.startsWith("https://rota-hair.jp/")).toBe(true);
    expect(head.robots.index).toBe(true);
  });
  it("検索に載せない設定・独自ドメインがあるのに管理画面のドメインから開いたとき: noindex", () => {
    expect(buildPageSeo(input({ seo: { ...DEFAULT_SEO_SETTINGS, indexable: false } })).head.robots).toEqual({ index: false, follow: false });
    expect(buildPageSeo(input({ forceNoindex: true })).head.robots).toEqual({ index: false, follow: false });
  });
  it("説明: ページの説明 → サイトの説明。所有確認コードはそのまま渡す", () => {
    const seo = { ...DEFAULT_SEO_SETTINGS, siteDescription: "サイトの説明", googleVerification: "abcdefghij12", bingVerification: "0123456789AB" };
    const bare = normalizeLpDoc({ sections: [{ id: "x", type: "text", props: {} }] });
    const a = buildPageSeo(input({ seo, doc: bare }));
    expect(a.head.description).toBe("サイトの説明");
    expect(a.head.googleVerification).toBe("abcdefghij12");
    expect(a.head.bingVerification).toBe("0123456789AB");
    expect(buildPageSeo(input({ seo })).head.description).toBe("駅前の小さな美容室です。");
  });
  it("キャッチコピーは、最初の表示中のメインビジュアルの見出し(無ければサイトの説明)", () => {
    expect(ogCatchphrase(doc, "説明")).toBe("髪も心も、ほどける場所。");
    expect(ogCatchphrase(normalizeLpDoc({ sections: [] }), " 説明 ")).toBe("説明");
  });
  it("画像の URL の版は、文字が変わると変わる", () => {
    expect(shortHash("a")).not.toBe(shortHash("b"));
    expect(shortHash("a")).toBe(shortHash("a"));
    expect(buildHeadMeta).toBeTypeOf("function");
  });
});

describe("JSON-LD(ページごと)", () => {
  it("お店の種類は設定 → 業種。sameAs は Instagram のプロフィールだけ(LINE は入れない)", () => {
    const { jsonLd } = buildPageSeo(
      input({
        data: {
          shop,
          booking: { enabled: false, url: "" },
          instagram: { username: "rota", profileUrl: "https://www.instagram.com/rota/", connected: false, posts: [] },
          contacts: [{ id: "l", kind: "line", label: "", value: "https://lin.ee/abc" }],
        },
      }),
    );
    const shopLd = jsonLd[0] as Record<string, unknown>;
    expect(shopLd["@type"]).toBe("BeautySalon");
    expect(shopLd.sameAs).toEqual(["https://www.instagram.com/rota/"]);
  });
  it("複数ページのホーム以外のページにはパンくず。ホーム名は設定の名前", () => {
    const { jsonLd } = buildPageSeo(input({ page: { slug: "menu", isHome: false }, pageTitle: "メニュー", publishedCount: 3, homeLabel: "トップ" }));
    expect(jsonLd.map((x) => (x as Record<string, unknown>)["@type"])).toEqual(["BeautySalon", "BreadcrumbList"]);
    expect(JSON.stringify(jsonLd[1])).toContain('"name":"トップ"');
  });
  it("logo は、渡されたとき(112×112 以上と確かめたもの)だけ。メニューは飲食店だけ", () => {
    const withLogo = buildPageSeo(input({ logoPath: "/site-assets/" + "a".repeat(32) })).jsonLd[0] as Record<string, unknown>;
    expect(withLogo.logo).toBe(`https://app.vercel.app/site-assets/${"a".repeat(32)}`);
    const r = buildPageSeo(input({ seo: { ...DEFAULT_SEO_SETTINGS, schemaType: "Restaurant" }, menuPage: { slug: "menu", isHome: false } })).jsonLd[0] as Record<string, unknown>;
    expect(r.menu).toBe("https://app.vercel.app/menu");
  });
});

describe("自動で作る画像の文字", () => {
  it("書体にある字(日本語・é・𠮷・髙・﨑・記号)は描ける。絵文字は除く", () => {
    for (const ch of "ロタ美容室髪も心、。「」〜ー!ABC abc123（）é𠮷髙﨑’“”–•™©®€♪★") expect(ogCovered(ch)).toBe(true);
    for (const ch of "😀🎉\u{1F468}กا") expect(ogCovered(ch)).toBe(false);
    expect(ogText("ロタ😀美容室🎉", "髪も心も😀")).toEqual({ name: "ロタ美容室", catchphrase: "髪も心も" });
    expect(ogText("髙橋﨑商店 ABC-123 café 🍰", "")).toEqual({ name: "髙橋﨑商店 ABC-123 café", catchphrase: "" });
  });
  it("店名が空(絵文字だけ)なら作らない。長いものは上限で切って「…」を付ける", () => {
    expect(ogText("", "x")).toBeNull();
    expect(ogText("😀", "x")).toBeNull();
    const long = ogText("あ".repeat(100), "い".repeat(200))!;
    expect(Array.from(long.name)).toHaveLength(60);
    expect(long.name.endsWith("…")).toBe(true);
    expect(Array.from(long.catchphrase)).toHaveLength(90);
    expect(long.catchphrase.endsWith("…")).toBe(true);
  });
  it("店名に描けない字(絵文字ではないもの)が 1 つでもあれば、画像を作らない。キャッチコピーなら、キャッチコピーだけ入れない", () => {
    expect(ogText("ロタ\u0e01美容室", "髪")).toBeNull(); // タイ文字(書体にない)
    expect(ogText("ロタ美容室", "髪\u0e01心")).toEqual({ name: "ロタ美容室", catchphrase: "" });
    expect(ogText("ロタ美容室", "髪🍰心")).toEqual({ name: "ロタ美容室", catchphrase: "髪心" });
  });
  it("<head>: 描けない字のある店名では og:image 系が無く twitter:card は summary", () => {
    const { head } = buildPageSeo(input({ data: { shop: { ...shop, name: "ロタ\u0e01美容室" }, booking: { enabled: false, url: "" }, instagram: null, contacts: [] } }));
    expect(head.og.image).toBeNull();
    expect(head.twitterCard).toBe("summary");
    const emoji = buildPageSeo(input({ data: { shop: { ...shop, name: "ロタ🍰美容室" }, booking: { enabled: false, url: "" }, instagram: null, contacts: [] } })).head;
    expect(emoji.og.image).not.toBeNull();
    expect(emoji.twitterCard).toBe("summary_large_image");
  });
  it("画像の URL の版は、見た目の版(OG_RENDER_VERSION)にも結びつく", () => {
    const a = buildPageSeo(input()).head.og.image?.url;
    expect(a).toMatch(/\?v=[a-z0-9]+$/);
  });
});

describe("JSON-LD: ホームのページが公開されていないサイト", () => {
  const no = input({ homePublished: false, publishedCount: 2, page: { slug: "menu", isHome: false }, pageTitle: "メニュー" });
  it("ホームが公開中: 店舗情報の url は「/」、パンくずはホーム → そのページ(今までと同じ)", () => {
    const { jsonLd } = buildPageSeo(input({ publishedCount: 2, page: { slug: "menu", isHome: false }, pageTitle: "メニュー" }));
    expect((jsonLd[0] as Record<string, unknown>).url).toBe("https://app.vercel.app/");
    expect(JSON.stringify(jsonLd[1])).toContain('"item":"https://app.vercel.app/"');
  });
  it("ホームが無い・未公開: 店舗情報の url はそのページ自身、パンくずは出さない", () => {
    const { jsonLd } = buildPageSeo(no);
    expect(jsonLd).toHaveLength(1);
    expect((jsonLd[0] as Record<string, unknown>).url).toBe("https://app.vercel.app/menu");
    expect(JSON.stringify(jsonLd)).not.toContain("BreadcrumbList");
  });
  it("独自ドメインでも、そのページ自身の正規 URL", () => {
    const { jsonLd } = buildPageSeo({ ...no, opts: { lpHosts: ["shop.example.test"], origin: "https://app.vercel.app" } });
    expect((jsonLd[0] as Record<string, unknown>).url).toBe("https://shop.example.test/menu");
  });
});

describe("画像の大きさ", () => {
  const png = (w: number, h: number) => {
    const b = new Uint8Array(33);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(b.buffer).setUint32(16, w);
    new DataView(b.buffer).setUint32(20, h);
    return b;
  };
  it("PNG・JPEG・WebP の幅と高さを読む。読めなければ null", () => {
    expect(imageSize(png(1200, 630))).toEqual({ width: 1200, height: 630 });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x02, 0x76, 0x04, 0xb0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
    expect(imageSize(jpeg)).toEqual({ width: 1200, height: 630 });
    const webp = new Uint8Array(30);
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
    webp.set([0xaf, 0x04, 0], 24);
    webp.set([0x75, 0x02, 0], 27);
    expect(imageSize(webp)).toEqual({ width: 1200, height: 630 });
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(imageSize(png(0, 5))).toBeNull();
  });
});
