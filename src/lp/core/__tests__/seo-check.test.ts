import { describe, expect, it } from "vitest";
import { type LpDoc, normalizeLpDoc } from "../doc";
import { gbpKey } from "../seo-gbp";
import { seoCheck, type SeoCheckId, type SeoCheckInput, seoOpenItems, seoSummary } from "../seo-check";
import { DEFAULT_SEO_SETTINGS } from "../seo-settings";
import { DEFAULT_LP_SNS } from "../sns";

const shop = { name: "ロタ美容室", phone: "03-1234-5678", address: "東京都渋谷区神南 1-2-3", openMin: 600, closeMin: 1140, closedWeekdays: [] as number[] };
const sec = (id: string, type: string, props: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({ id, type, props, ...extra });
const mkDoc = (sections: ReturnType<typeof sec>[], meta: { title?: string; description?: string } = {}): LpDoc => normalizeLpDoc({ meta: { title: meta.title ?? "", description: meta.description ?? "" }, sections });
const heroOk = sec("h1", "hero", { title: "髪も心も、ほどける場所。", lead: "" });
const input = (o: Partial<SeoCheckInput> = {}): SeoCheckInput => ({
  doc: mkDoc([heroOk]),
  pageTitle: "ホーム",
  data: { shop, booking: { enabled: false, url: "" }, instagram: null, contacts: [], sns: DEFAULT_LP_SNS, map: { embedUrl: null, directionsUrl: null, live: true }, today: "2026-03-10" },
  seo: DEFAULT_SEO_SETTINGS,
  gbpCheck: null,
  otherTitles: [],
  otherPagesHavePlace: false,
  includeProvider: false,
  lpHostSet: false,
  ...o,
});
const get = (id: SeoCheckId, o: Partial<SeoCheckInput> = {}) => seoCheck(input(o)).find((x) => x.id === id)!;
const text = (n: number) => "あ".repeat(n);

describe("seoCheck: 全体", () => {
  it("14 項目(提供側の項目は、フラグがあるときだけ)。出力は { id, group, priority, ok, reason, fix }", () => {
    const a = seoCheck(input());
    expect(a.map((x) => x.id)).toEqual(["title", "description", "headline", "alt", "button", "faq", "nap", "gbp", "map", "sns", "index", "share", "register"]);
    const b = seoCheck(input({ includeProvider: true }));
    expect(b).toHaveLength(14);
    expect(b[13]).toMatchObject({ id: "domain", group: "site", priority: "recommend", ok: false });
    for (const x of b) expect(Object.keys(x).sort()).toEqual(["fix", "group", "id", "label", "ok", "priority", "reason"]);
  });
  it("同じ入力なら同じ結果(純関数)", () => {
    expect(seoCheck(input())).toEqual(seoCheck(input()));
  });
  it("良い項目は fix が null / 要改善は fix がある", () => {
    for (const x of seoCheck(input({ includeProvider: true }))) expect(x.ok ? x.fix : x.fix).toEqual(x.ok ? null : expect.any(Object));
  });
  it("まとめ: 優先 → おすすめの順。数は要改善の件数", () => {
    const items = seoCheck(input());
    const s = seoSummary(items);
    expect(s.open).toBe(items.filter((x) => !x.ok).length);
    expect(s.open).toBe(s.high + s.recommend);
    expect(s.good + s.open).toBe(items.length);
    const open = seoOpenItems(items);
    const firstRecommend = open.findIndex((x) => x.priority === "recommend");
    if (firstRecommend >= 0) expect(open.slice(firstRecommend).every((x) => x.priority === "recommend")).toBe(true);
  });
});

describe("title", () => {
  const withTitle = (t: string) => ({ doc: mkDoc([heroOk], { title: t }) });
  it("10〜40 文字・店名を含む・重複なし = 良い", () => expect(get("title", withTitle("ロタ美容室 | 渋谷の美容室")).ok).toBe(true));
  it("① 店名なし(店名が未設定なら免除)", () => {
    expect(get("title", withTitle("渋谷の小さな美容室のご案内ページ")).reason).toContain("お店の名前が入っていません");
    const noShop = { shop: { ...shop, name: "" }, booking: { enabled: false, url: "" }, instagram: null, contacts: [], sns: DEFAULT_LP_SNS, map: null as never, today: "2026-03-10" };
    expect(get("title", { ...withTitle("渋谷の小さな美容室のご案内ページ"), data: noShop }).ok).toBe(true);
  });
  it("② 41 文字以上は長い(文字数つき)", () => {
    const r = get("title", withTitle(`ロタ美容室${text(36)}`));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("長いと、検索結果で途中が省略されます(いま 41 文字・目安は 40 文字まで)。");
  });
  it("③ 10 文字未満は短い", () => expect(get("title", withTitle("ロタ美容室")).reason).toBe("短すぎます(いま 5 文字)。何のお店のページか分かる言葉を足します。"));
  it("④ ほかの公開ページと同じ", () => {
    const r = get("title", { ...withTitle("ロタ美容室 | 渋谷の美容室"), otherTitles: ["ロタ美容室 | 渋谷の美容室"] });
    expect(r.reason).toBe("ほかのページと同じタイトルです。ページごとに変えます。");
  });
  it("空のタイトルは「ページ名 | 店名」で数える(自動のタイトル)", () => {
    expect(get("title").reason).toBe("11 文字で、お店の名前も入っています。");
    expect(get("title", { pageTitle: "" }).reason).toContain("短すぎます(いま 5 文字)");
  });
  it("文字数はコードポイント(𠮷 は 1 文字)", () => expect(get("title", withTitle(`ロタ美容室${"𠮷".repeat(4)}`)).reason).toContain("いま 9 文字"));
  it("fix = その場の入力", () => expect(get("title", withTitle("あ")).fix).toEqual({ kind: "input", field: "title" }));
});

describe("description", () => {
  const withDesc = (d: string, sections = [heroOk]) => ({ doc: mkDoc(sections, { description: d }) });
  it("自分で書いた 50〜140 文字 = 良い", () => expect(get("description", withDesc(text(50))).ok).toBe(true));
  it("140 文字も良い・141 文字は要改善(おすすめ)", () => {
    expect(get("description", withDesc(text(140))).ok).toBe(true);
    const r = get("description", withDesc(text(141)));
    expect(r.ok).toBe(false);
    expect(r.priority).toBe("recommend");
    expect(r.reason).toBe("141 文字です。50〜140 文字がちょうどよい長さです(長いと途中で省略されます)。");
  });
  it("49 文字は短い", () => expect(get("description", withDesc(text(49))).reason).toContain("49 文字です"));
  it("① 何もない = 優先", () => {
    const r = get("description", withDesc("", [sec("h1", "hero", { title: "見出し", lead: "" })]));
    expect(r).toMatchObject({ ok: false, priority: "high", reason: "説明がありません。検索結果に出る 1〜2 文の説明を書きます。" });
  });
  it("② メインビジュアルの文を使っている = おすすめ", () => {
    const r = get("description", withDesc("", [sec("h1", "hero", { title: "見出し", lead: "駅前の小さな美容室です。" })]));
    expect(r).toMatchObject({ ok: false, priority: "recommend" });
    expect(r.reason).toContain("ページの先頭の文章をそのまま説明に使っています");
  });
  it("サイトの説明を使っているときも、おすすめ", () => {
    const r = get("description", { ...withDesc("", [sec("h1", "hero", { title: "見出し", lead: "" })]), seo: { ...DEFAULT_SEO_SETTINGS, siteDescription: "サイトの説明" } });
    expect(r).toMatchObject({ ok: false, priority: "recommend" });
  });
});

describe("headline", () => {
  it("表示中のメインビジュアルが 1 つで、キャッチコピーがある = 良い", () => expect(get("headline").ok).toBe(true));
  it("0 個 = 追加パネル", () => {
    const r = get("headline", { doc: mkDoc([sec("c1", "concept")]) });
    expect(r.fix).toEqual({ kind: "add", type: "hero" });
    expect(r.reason).toBe("ページの先頭の大きな見出し(メインビジュアル)がありません。何のお店かが一言で分かる見出しを置きます。");
  });
  it("隠したメインビジュアルは数えない", () => expect(get("headline", { doc: mkDoc([sec("h1", "hero", { title: "あ" }, { hidden: true })]) }).fix).toEqual({ kind: "add", type: "hero" }));
  it("キャッチコピーが空 = そのセクションの title 欄", () => {
    const r = get("headline", { doc: mkDoc([sec("h1", "hero", { title: "  " })]) });
    expect(r.fix).toEqual({ kind: "section", sectionId: "h1", path: "title" });
    expect(r.reason).toContain("キャッチコピー");
  });
  it("2 つ以上 = 2 つ目を選ぶ", () => {
    const r = get("headline", { doc: mkDoc([heroOk, sec("h2", "hero", { title: "別" })]) });
    expect(r.reason).toBe("メインビジュアルが 2 つあります。大きな見出しは 1 ページに 1 つにします。");
    expect(r.fix).toEqual({ kind: "section", sectionId: "h2", path: null });
  });
});

describe("alt", () => {
  const gal = (images: { src: string; caption?: string; alt?: string }[], extra: Record<string, unknown> = {}) => sec("g1", "gallery", { heading: "ギャラリー", images }, extra);
  const src = (n: number) => `/site-assets/${String(n).padStart(32, "0")}`;
  it("写真がなければ良い", () => expect(get("alt").ok).toBe(true));
  it("説明のない写真を数える(キャプションがあれば説明あり)", () => {
    const r = get("alt", { doc: mkDoc([heroOk, gal([{ src: src(1) }, { src: src(2), caption: "窓際の席" }, { src: src(3), alt: "入口" }, { src: src(4) }])]) });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain("2 枚の写真に説明がありません");
    expect(r.fix).toEqual({ kind: "section", sectionId: "g1", path: "images.0.alt" });
  });
  it("写真が 1 枚だけなら見出しを使うので、説明あり", () => expect(get("alt", { doc: mkDoc([heroOk, gal([{ src: src(1) }])]) }).ok).toBe(true));
  it("隠したセクションの写真は数えない", () => expect(get("alt", { doc: mkDoc([heroOk, gal([{ src: src(1) }, { src: src(2) }], { hidden: true })]) }).ok).toBe(true));
  it("メインビジュアルの背景・飾りは数えない", () => expect(get("alt", { doc: mkDoc([sec("h1", "hero", { title: "あ", image: src(9) })]) }).ok).toBe(true));
});

describe("button", () => {
  const booking = { label: "予約する", kind: "booking", url: "" };
  it("ボタンが表示される = 良い", () => expect(get("button", { doc: mkDoc([sec("h1", "hero", { title: "あ", button: booking })]) }).ok).toBe(true));
  it("予約の行き先も電話もない = 要改善(電話番号の欄へ)", () => {
    const r = get("button", { doc: mkDoc([sec("h1", "hero", { title: "あ", button: booking })]), data: { ...input().data, shop: { ...shop, phone: "" } } });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("メインビジュアルのボタンが表示されません。予約ボタンの行き先も、お店の電話番号も未設定のためです。");
    expect(r.fix).toEqual({ kind: "settings", to: "shop", anchor: "shopPhone" });
  });
  it("行き先が Instagram でアカウントが未設定 = Instagram のアカウントの欄へ(K4)", () => {
    const r = get("button", { doc: mkDoc([sec("h1", "hero", { title: "あ", button: { label: "フォロー", kind: "instagram", url: "" } })]) });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain("Instagram のアカウントが未設定");
    expect(r.fix).toEqual({ kind: "settings", to: "instagram", anchor: "instagram" });
  });
});

describe("faq", () => {
  const faq = (n: number, extra: Record<string, unknown> = {}) => sec("f1", "faq", { items: Array.from({ length: n }, (_, i) => ({ q: `質問${i}`, a: `答え${i}` })) }, extra);
  it("3 件以上 = 良い", () => expect(get("faq", { doc: mkDoc([heroOk, faq(3)]) }).ok).toBe(true));
  it("セクションなし = 追加パネル", () => expect(get("faq").fix).toEqual({ kind: "add", type: "faq" }));
  it("2 件 = 「2 件だけです」", () => expect(get("faq", { doc: mkDoc([heroOk, faq(2)]) }).reason).toBe("2 件だけです。3 件以上あると安心です。"));
  it("隠したセクション・空の項目は数えない", () => {
    expect(get("faq", { doc: mkDoc([heroOk, faq(5, { hidden: true })]) }).ok).toBe(false);
    expect(get("faq", { doc: mkDoc([heroOk, sec("f1", "faq", { items: [{ q: "a", a: "" }, { q: "b", a: "x" }, { q: "", a: "y" }] })]) }).reason).toContain("1 件だけ");
  });
});

describe("nap", () => {
  it("3 つとも入っている = 良い", () => expect(get("nap").ok).toBe(true));
  it("足りないものを列挙し、最初の欄へ", () => {
    const r = get("nap", { data: { ...input().data, shop: { ...shop, address: "", phone: " " } } });
    expect(r.reason).toBe("住所・電話番号が入っていません。入っていないと、ページの下の連絡先も出ません。");
    expect(r.fix).toEqual({ kind: "settings", to: "shop", anchor: "shopAddress" });
  });
});

describe("gbp", () => {
  it("未確認", () => expect(get("gbp").reason).toContain("まだ確かめていません"));
  it("確認したあとに店舗情報が変わると、要改善に戻る", () => {
    const check = { at: "2026-03-10T00:00:00.000Z", key: gbpKey(shop), none: false };
    expect(get("gbp", { gbpCheck: check }).ok).toBe(true);
    const r = get("gbp", { gbpCheck: check, data: { ...input().data, shop: { ...shop, phone: "03-0000-0000" } } });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain("店舗情報が変わりました");
    expect(r.fix).toEqual({ kind: "gbp" });
  });
  it("「使っていません」は、店舗情報が変わっても良いまま", () => {
    const check = { at: "2026-03-10T00:00:00.000Z", key: "", none: true };
    expect(get("gbp", { gbpCheck: check, data: { ...input().data, shop: { ...shop, name: "別の店" } } }).ok).toBe(true);
  });
  it("空白や全角半角の違いでは変わらない", () => expect(gbpKey({ ...shop, phone: "03 1234 5678" })).toBe(gbpKey(shop)));
});

describe("map / sns", () => {
  it("map: この下書きにも、ほかの公開ページにもない = 追加パネル(アクセス)", () => expect(get("map").fix).toEqual({ kind: "add", type: "access" }));
  it("map: この下書きにある・ほかのページにある = 良い", () => {
    expect(get("map", { doc: mkDoc([heroOk, sec("a1", "access")]) }).ok).toBe(true);
    expect(get("map", { doc: mkDoc([heroOk, sec("a1", "map")]) }).ok).toBe(true);
    expect(get("map", { doc: mkDoc([heroOk, sec("a1", "area")]) }).ok).toBe(true);
    expect(get("map", { otherPagesHavePlace: true }).ok).toBe(true);
    expect(get("map", { doc: mkDoc([heroOk, sec("a1", "access", {}, { hidden: true })]) }).ok).toBe(false);
  });
  it("sns: SNS のアカウント(Instagram・X・YouTube など)が 1 つでもあれば良い(LINE だけでは良くならない)", () => {
    expect(get("sns").ok).toBe(false);
    expect(get("sns").fix).toEqual({ kind: "settings", to: "sns", anchor: "sns" });
    expect(get("sns").reason).toBe("SNS のアカウントが登録されていません。登録すると、ページの下や、検索への情報にも使われます。");
    expect(get("sns", { data: { ...input().data, sns: { ...DEFAULT_LP_SNS, lineId: "@shop" } } }).ok).toBe(false);
    expect(get("sns", { data: { ...input().data, sns: { ...DEFAULT_LP_SNS, x: "https://x.com/rota" } } }).ok).toBe(true);
    expect(get("sns", { data: { ...input().data, instagram: { username: "rota", profileUrl: "https://www.instagram.com/rota/", connected: false, posts: [] } } }).ok).toBe(true);
    expect(get("sns", { data: { ...input().data, instagram: { username: "rota", profileUrl: "https://www.instagram.com/rota/", connected: false, posts: [] } } }).reason).toBe("SNS のアカウントが登録されています。");
  });
});

describe("index / share / register / domain", () => {
  it("index", () => {
    expect(get("index").ok).toBe(true);
    expect(get("index", { seo: { ...DEFAULT_SEO_SETTINGS, indexable: false } })).toMatchObject({ ok: false, fix: { kind: "settings", to: "search" } });
  });
  it("share: 画像なし(自動)= 良い / 小さい画像 = 要改善 / 600×315 = 良い", () => {
    expect(get("share").ok).toBe(true);
    const img = (w: number, h: number) => ({ seo: { ...DEFAULT_SEO_SETTINGS, shareImage: "/site-assets/share/abcd1234", shareImageWidth: w, shareImageHeight: h } });
    expect(get("share", img(500, 300)).reason).toBe("設定した画像が小さい(500×300)ため、シェアしたとき小さく表示されます。1200×630 の横長がおすすめです。");
    expect(get("share", img(600, 315)).ok).toBe(true);
    expect(get("share", img(600, 314)).ok).toBe(false);
  });
  it("share: 画像なしで、店名に描けない文字がある = おすすめの要改善", () => {
    const r = get("share", { data: { ...input().data, shop: { ...shop, name: "\u{1D7D8}\u{E000}店" } } });
    expect(r.ok).toBe(false);
    expect(r.priority).toBe("recommend");
    expect(r.reason).toBe("お店の名前に使われている文字の関係で、シェアしたときの画像を自動で作れません。画像を選んでください。");
    // 画像を設定すれば良い
    expect(get("share", { data: { ...input().data, shop: { ...shop, name: "\u{1D7D8}\u{E000}店" } }, seo: { ...DEFAULT_SEO_SETTINGS, shareImage: "/site-assets/share/abcd1234", shareImageWidth: 1200, shareImageHeight: 630 } }).ok).toBe(true);
  });
  it("register: どちらかのコードがあれば良い", () => {
    expect(get("register").ok).toBe(false);
    expect(get("register", { seo: { ...DEFAULT_SEO_SETTINGS, bingVerification: "abcdefghij1234" } }).ok).toBe(true);
  });
  it("domain: LP_HOST の有無", () => {
    expect(get("domain" as SeoCheckId, { includeProvider: true, lpHostSet: true }).ok).toBe(true);
    expect(get("domain" as SeoCheckId, { includeProvider: true }).fix).toEqual({ kind: "info" });
  });
});

describe("文言のルール", () => {
  it("画面に出す言葉に「SEO」「OGP」「alt」「クローラー」を使わない", () => {
    const docs = [input(), input({ doc: mkDoc([]), includeProvider: true, data: { ...input().data, shop: { ...shop, name: "", phone: "", address: "" } } })];
    for (const d of docs) for (const x of seoCheck(d)) expect(`${x.label}${x.reason}`).not.toMatch(/SEO|OGP|alt|クローラー|順位/);
  });
});
