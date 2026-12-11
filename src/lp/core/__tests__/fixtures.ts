// LP のテストで共通に使う見本(お店のデータと、内容を入れたセクション)。
// 「いまの動きを固定する」テスト(lp-golden・lp-render)が使う。値を変えるとスナップショットも変わる
import { DEFAULT_LP_SNS } from "../sns";
import { LP_SECTION_TYPES, LP_SECTIONS, type LpData, type LpDoc, type LpSection, type LpSectionProps, type LpSectionType, DEFAULT_LP_HEADER, DEFAULT_LP_THEME, newSection } from "../doc";

/** 連携も含めて、ひととおり入っているお店 */
export const FULL_DATA: LpData = {
  shop: { name: "Rota Hair", phone: "03-1234-5678", address: "東京都渋谷区神南 1-2-3\nロタビル 2F", openMin: 600, closeMin: 1170, closedWeekdays: [2, 0] },
  menus: [
    { id: 1, name: "カット", category: "cut", price: 5500, durationMin: 60, description: "シャンプー・ブロー込み" },
    { id: 2, name: "カラー", category: "color", price: 7700, durationMin: 90, description: null },
    { id: 3, name: "パーマ", category: "perm", price: 8800, durationMin: 120, description: null },
    { id: 4, name: "トリートメント", category: "treatment", price: 3300, durationMin: 30, description: "髪質に合わせて選びます" },
  ],
  staff: [
    { id: 1, name: "山田 花子", role: "オーナースタイリスト", instagram: "hanako_hair" },
    { id: 2, name: "佐藤 太郎", role: null, instagram: null },
    { id: 3, name: "鈴木 一郎", role: "アシスタント", instagram: null },
  ],
  booking: { enabled: true, url: "https://admin.example.com/book?from=lp" },
  map: { embedUrl: "https://www.google.com/maps/embed/v1/place?key=k&q=place_id:abc", directionsUrl: "https://www.google.com/maps/dir/?api=1&destination=x", live: true },
  instagram: {
    username: "rota_hair",
    profileUrl: "https://www.instagram.com/rota_hair/",
    connected: true,
    posts: Array.from({ length: 12 }, (_, i) => ({ id: `p${i + 1}`, src: `/site-assets/ig/p${i + 1}`, permalink: `https://www.instagram.com/p/p${i + 1}/`, alt: `投稿 ${i + 1}` })),
  },
  googleReviews: {
    average: 4.6,
    total: 128,
    url: "https://www.google.com/maps/place/?q=place_id:abc",
    items: [
      { id: "r1", stars: 5, text: "丁寧にカウンセリングしてもらえました。", name: "A さん", date: "2026-10-01T03:00:00Z" },
      { id: "r2", stars: 4, text: "仕上がりに満足です。\nまた伺います。", name: null, date: "2026-10-20T03:00:00Z" },
      { id: "r3", stars: 5, text: "雰囲気がよく、落ち着けます。", name: "C さん", date: "2026-09-12T03:00:00Z" },
      { id: "r4", stars: 3, text: "少し待ちました。", name: "D さん", date: "2026-11-02T03:00:00Z" },
    ],
  },
  promotions: [
    { id: 1, name: "カット + カラー", setPrice: 11000, regularPrice: 13200, menuText: "カット ＋ カラー", startDate: "2026-11-01", endDate: "2026-12-31" },
    { id: 2, name: "平日トリートメント", setPrice: 2800, regularPrice: 3300, menuText: "トリートメント", startDate: null, endDate: null },
  ],
  // サイトの設定の連絡手段と、今日の日付(お知らせの「古くなったら隠す」の判定。固定して、スナップショットが日付で変わらないようにする)
  contacts: [
    { id: "line1", kind: "line", label: "LINE で相談", value: "https://lin.ee/sample" },
    { id: "mail1", kind: "mail", label: "", value: "info@example.com" },
  ],
  sns: DEFAULT_LP_SNS,
  today: "2026-03-10",
};

/** 何も設定していないお店(電話なし・Web 予約オフ・連携なし) */
export const EMPTY_DATA: LpData = {
  shop: { name: "", phone: "", address: "", openMin: 540, closeMin: 1080, closedWeekdays: [] },
  menus: [],
  staff: [],
  booking: { enabled: false, url: "/book?from=lp" },
  map: { embedUrl: null, directionsUrl: null, live: true },
  instagram: null,
  googleReviews: null,
  promotions: [],
  contacts: [],
  sns: DEFAULT_LP_SNS,
  today: "2026-03-10",
};

const IMG = (n: number) => `/site-assets/${String(n).padStart(32, "0")}`;

/** 既定の内容に足す、見本の内容(写真・一覧の項目・非表示の選択など) */
const RICH: { [T in LpSectionType]: Partial<LpSectionProps[T]> } = {
  hero: { image: IMG(1), button: { label: "ご予約はこちら", kind: "booking", url: "" } },
  concept: { image: IMG(2) },
  sns: { items: [{ kind: "youtube", url: "https://www.youtube.com/watch?v=abcdefghijk", title: "店内のようす" }, { kind: "x", url: "https://x.com/sample_shop/status/1234567890", title: "" }] },
  reasons: { lead: "3 つのこだわり" },
  menu: { lead: "すべて税込です", hiddenMenuIds: [3], showDuration: true },
  campaign: { body: "この季節だけのセットです。", period: "12月31日まで", image: IMG(3), hiddenPromotionIds: [2], button: { label: "電話で予約", kind: "tel", url: "" } },
  staff: {
    lead: "スタッフをご紹介します",
    members: [
      { staffId: 1, hidden: false, photo: IMG(4), bio: "カットが得意です。" },
      { staffId: 3, hidden: true, photo: null, bio: "" },
    ],
  },
  gallery: { lead: "最近のスタイル", images: [{ src: IMG(5), caption: "ショートボブ", alt: "" }, { src: IMG(6), caption: "", alt: "" }, { src: IMG(7), caption: "ハイライト", alt: "" }] },
  instagram: { lead: "新しい投稿", count: 6 },
  reviews: { lead: "いただいた口コミ", count: 3 },
  map: { note: "渋谷駅から徒歩 5 分" },
  voices: {
    items: [
      { text: "初めてでも安心でした。", name: "K 様", attribute: "30代・カット" },
      { text: "毎朝のセットが楽になりました。\nありがとうございます。", name: "", attribute: "" },
    ],
  },
  faq: {},
  access: { note: "駐車場はありません" },
  cta: { button: { label: "サイトを見る", kind: "url", url: "https://example.com/" } },
  price: {
    taxLabel: "incl",
    categories: [
      {
        name: "カット",
        note: "シャンプー込み",
        rows: [
          { name: "カット", price: "¥5,500", from: false, unit: "", duration: "約 60 分", desc: "ご要望に合わせて仕上げます。", tag: "人気", photo: IMG(8), photoAlt: "" },
          { name: "前髪カット", price: "¥1,100", from: false, unit: "", duration: "約 15 分", desc: "", tag: "", photo: null, photoAlt: "" },
        ],
      },
      { name: "カラー", note: "", rows: [{ name: "リタッチ", price: "¥6,600", from: true, unit: "1 回", duration: "", desc: "根元のみ。", tag: "新", photo: null, photoAlt: "" }, { name: "", price: "¥9,900", from: false, unit: "", duration: "", desc: "品名が空の行は出ない", tag: "", photo: null, photoAlt: "" }] },
    ],
  },
  info: {
    rows: [
      { label: "電話", value: "03-9999-0000", kind: "tel" },
      { label: "メール", value: "info@example.com", kind: "mail" },
      { label: "公式サイト", value: "https://example.com/", kind: "url" },
      { label: "", value: "ラベルの無い行は値だけを出す", kind: "text" },
      { label: "備考", value: "", kind: "text" },
    ],
    note: "祝日は営業します。",
  },
  stats: { image: IMG(9) },
  people: {
    items: [
      { name: "山田 花子", role: "オーナー", bio: "カットが得意です。", facts: ["経験 14 年", "国家資格", ""], photo: IMG(11), photoAlt: "", links: [{ kind: "instagram", url: "https://www.instagram.com/hanako/" }, { kind: "x", url: "" }] },
      { name: "佐藤 太郎", role: "スタッフ", bio: "", facts: ["", "", ""], photo: null, photoAlt: "", links: [{ kind: "instagram", url: "" }, { kind: "x", url: "" }] },
      { name: "", role: "肩書だけの人は出さない", bio: "", facts: ["", "", ""], photo: null, photoAlt: "", links: [{ kind: "instagram", url: "" }, { kind: "x", url: "" }] },
    ],
  },
  news: {
    limit: 3,
    staleDays: 180,
    items: [
      { date: "2026-03-01", title: "3 月の営業について", body: "通常どおり営業します。", tag: "営業", url: "https://example.com/news/1", image: IMG(12), imageAlt: "" },
      { date: "2026-02-20", title: "新メニューのお知らせ", body: "", tag: "新着", url: "", image: null, imageAlt: "" },
      { date: "2025-01-01", title: "古いお知らせ(自動で隠れる)", body: "", tag: "", url: "", image: null, imageAlt: "" },
      { date: "", title: "日付のないお知らせ", body: "", tag: "", url: "", image: null, imageAlt: "" },
      { date: "2026-01-15", title: "", body: "見出しが空のお知らせは出ない", tag: "", url: "", image: null, imageAlt: "" },
    ],
  },
  contact: {
    methods: [
      { ref: "auto:booking", label: "", note: "", primary: true },
      { ref: "auto:tel", label: "", note: "受付 10:00〜19:00", primary: false },
      { ref: "line1", label: "", note: "", primary: false },
      { ref: "mail1", label: "", note: "返信は翌営業日", primary: false },
      { ref: "auto:instagram", label: "", note: "", primary: false },
      { ref: "missing", label: "登録のない手段は出ない", note: "", primary: false },
    ],
    image: IMG(13),
  },
  flow: { steps: [{ title: "お問い合わせ", body: "お電話から。", duration: "約 5 分", image: IMG(10), imageAlt: "" }, { title: "ご来店", body: "ご予約の時間にお越しください。", duration: "", image: null, imageAlt: "" }, { title: "", body: "", duration: "約 1 日", image: null, imageAlt: "" }] },
  service: {
    lead: "ご要望に合わせて選べます",
    footnote: "料金は税込です。",
    items: [
      { name: "出張カット", desc: "ご自宅までお伺いします。", tags: ["出張可", "要予約", "", ""], image: IMG(14), imageAlt: "" },
      { name: "カラー", desc: "", tags: ["", "", "", ""], image: null, imageAlt: "" },
      { name: "", desc: "", tags: ["名前も説明も空の項目は出ない", "", "", ""], image: null, imageAlt: "" },
    ],
  },
  notes: {
    lead: "ご予約の前にお読みください",
    items: [
      { title: "キャンセルについて", body: "前日までのご連絡をお願いします。", important: true },
      { title: "お支払い", body: "現金・カードが使えます。", important: false },
      { title: "", body: "", important: true },
    ],
  },
  area: {
    lead: "出張でうかがいます",
    footnote: "上記以外もご相談ください。",
    groups: [
      { label: "主な対応エリア", note: "出張費なし", places: "渋谷区、新宿区、世田谷区" },
      { label: "ご相談ください", note: "", places: "川崎市、横浜市" },
      { label: "地名が空のまとまりは出ない", note: "", places: "" },
    ],
  },
  clients: {
    lead: "お取引先の一部です",
    footnote: "掲載の許可をいただいています。",
    items: [
      { name: "株式会社サンプル", kind: "法人", logo: IMG(15) },
      { name: "サンプル市役所", kind: "自治体", logo: null },
      { name: "", kind: "", logo: null },
    ],
  },
  works: {
    lead: "最近のお仕事の一部です",
    axisLabels: ["業種", "種類"],
    specLabels: ["場所", "内容", "期間", "金額"],
    items: [
      { title: "店舗の改装", tagA: "飲食店", tagB: "内装", spec: ["渋谷区", "壁と床の張り替え", "5 日", ""], image: IMG(16), imageAlt: "", imageBefore: IMG(17), imageBeforeAlt: "", no: "" },
      { title: "外壁の塗り替え", tagA: "住宅", tagB: "外装", spec: ["世田谷区", "", "", ""], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
      { title: "", tagA: "", tagB: "", spec: ["タイトルも写真も空の項目は出ない", "", "", ""], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
    ],
  },
  timeline: {
    lead: "これまでの歩みです",
    order: "asc",
    items: [
      { year: "2008", title: "創業", body: "小さな工房から始めました。", image: IMG(18), imageAlt: "" },
      { year: "2015", title: "移転", body: "", image: null, imageAlt: "" },
      { year: "", title: "", body: "", image: null, imageAlt: "" },
    ],
  },
};

/** 内容を入れたセクション */
export function richSection<T extends LpSectionType>(type: T, variant: string, id: string): LpSection {
  const s = newSection(type, id);
  return { ...s, variant, props: { ...s.props, ...RICH[type] } } as LpSection;
}

/** 種類 × デザイン案の組み合わせ(すべて) */
export const ALL_CASES = LP_SECTION_TYPES.flatMap((type) => LP_SECTIONS[type].variants.map((v) => ({ type, variant: v.id })));

/** 最初の 14 種類(段階 1B の前に登録されていたもの)。保存済みページの表示が変わっていないことを固定するテストは、この 14 種類で組む */
export const LEGACY_TYPES: LpSectionType[] = ["hero", "concept", "reasons", "menu", "campaign", "staff", "gallery", "instagram", "reviews", "map", "voices", "faq", "access", "cta"];
/** 段階 1B(前半)で足した 4 種類 */
export const NEW_TYPES: LpSectionType[] = ["price", "info", "stats", "flow"];
/** 段階 1B(後半)で足した 3 種類 */
export const NEW_TYPES_B: LpSectionType[] = ["people", "news", "contact"];

/** 段階 2D(前半)で足した 4 種類 */
export const NEW_TYPES_C: LpSectionType[] = ["service", "notes", "area", "clients"];
/** 段階 2D(後半)で足した 2 種類 */
export const NEW_TYPES_D: LpSectionType[] = ["works", "timeline"];
/** 段階 2D の 6 種類すべて */
/** SNS・動画(P10。既存の種類の出力が変わらないことを確かめるため、スナップショットは別の要約で固定する) */
export const NEW_TYPES_E: LpSectionType[] = ["sns"];

export const INDUSTRY_TYPES: LpSectionType[] = [...NEW_TYPES_C, ...NEW_TYPES_D];

/** 14 種類を 1 つずつ(先頭のデザイン案で)並べたページ */
export function allTypesDoc(layout: LpDoc["theme"]["layout"] = "standard"): LpDoc {
  const sections = LEGACY_TYPES.map((type, i) => richSection(type, LP_SECTIONS[type].variants[0].id, `s${i + 1}`));
  return {
    v: 1,
    meta: { title: "", description: "" },
    theme: { ...DEFAULT_LP_THEME, layout },
    // 固定のボタンは、保存済みのページと同じ「出さない」
    fixedCta: { mode: "none", items: [] },
    header: { ...DEFAULT_LP_HEADER, links: [{ sectionId: "s4", label: "" }, { sectionId: "s6", label: "スタッフ紹介" }, { sectionId: "s13", label: "" }], phone: true, instagram: true, hours: true, progress: true },
    sections,
  };
}
