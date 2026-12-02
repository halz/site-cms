// LP(ランディングページ)の内容と設定。DB には触らない純関数。
// LP = セクションを縦に並べたもの。セクションは「種類・デザイン案(variant)・内容(props)」を持つ。
// デザイン案を差し替えても内容はそのまま残る(同じ種類のデザイン案は同じ props を使う)。

// ---- 配色・書体 ----

export type LpPalette = {
  label: string;
  bg: string; // ページの地の色
  surface: string; // カード・帯の色
  fg: string; // 本文
  muted: string; // 補足の文字
  line: string; // 区切り線
  accent: string; // ボタン・強調
  accentFg: string; // ボタンの文字
};

export const LP_PALETTES = {
  linen: { label: "リネン（生成り × こげ茶）", bg: "#faf7f2", surface: "#f1ebe1", fg: "#2b2622", muted: "#756b61", line: "#e2d9cc", accent: "#6b4f3a", accentFg: "#ffffff" },
  mono: { label: "モノトーン（白 × 黒）", bg: "#ffffff", surface: "#f4f4f3", fg: "#161616", muted: "#6b6b6b", line: "#e4e4e2", accent: "#161616", accentFg: "#ffffff" },
  sage: { label: "セージ（淡い緑）", bg: "#f6f8f4", surface: "#e8eee4", fg: "#232a24", muted: "#627064", line: "#d6dfd2", accent: "#4d6b53", accentFg: "#ffffff" },
  rose: { label: "ローズ（ピンクベージュ）", bg: "#fbf6f4", surface: "#f4e8e4", fg: "#2e2424", muted: "#7c6765", line: "#ead8d3", accent: "#a8625f", accentFg: "#ffffff" },
  navy: { label: "ネイビー（白 × 紺）", bg: "#fbfcfd", surface: "#eef1f5", fg: "#162033", muted: "#5d6880", line: "#dbe1ea", accent: "#1f3a68", accentFg: "#ffffff" },
} as const satisfies Record<string, LpPalette>;

export type LpPaletteId = keyof typeof LP_PALETTES;
export const LP_PALETTE_IDS = Object.keys(LP_PALETTES) as LpPaletteId[];

export const LP_FONTS = {
  sans: { label: "ゴシック体", stack: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic UI", Meiryo, system-ui, sans-serif' },
  serif: { label: "明朝体", stack: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "MS PMincho", serif' },
} as const;
export type LpFontId = keyof typeof LP_FONTS;

/**
 * 公開ページの動き(.claude/skills/motion-design の「動きの性格」から、美容室に合う 2 つ)。
 * subtle = 上品(Premium: ゆっくり・はずまない)/ lively = 軽やか(Playful: 少しはずむ)。編集画面では動かさない
 */
export const LP_MOTIONS = {
  none: { label: "なし", hint: "動きを付けません" },
  subtle: { label: "上品", hint: "ゆっくり、ふわっと現れます（おすすめ）" },
  lively: { label: "軽やか", hint: "少しはずむように現れます" },
} as const;
export type LpMotionId = keyof typeof LP_MOTIONS;
export const LP_MOTION_IDS = Object.keys(LP_MOTIONS) as LpMotionId[];

/**
 * ページの組み方。parallax = 最初のセクション(メインビジュアル)の写真をページの背景として固定し、
 * ほかのセクションをカードにして重ねる(lp-parallax.css)。写真が無いときは配色の色を背景にする
 */
export const LP_LAYOUTS = {
  standard: { label: "標準", hint: "セクションを上から順に並べます" },
  parallax: {
    label: "パララックス",
    hint: "メインビジュアルの写真をページの背景に固定し、ほかのセクションをカードにして重ねます。スクロールすると、背景は奥でゆっくり動き、カードは起き上がるように手前を流れます（動きが「なし」のときは背景を固定するだけ）",
  },
} as const;
export type LpLayoutId = keyof typeof LP_LAYOUTS;
export const LP_LAYOUT_IDS = Object.keys(LP_LAYOUTS) as LpLayoutId[];

/**
 * パララックスの調整(lp-parallax.css)。
 * 背景の写真は画面の形(PC は横長・スマホは縦長)に合わせて切り取るので、切り取る枠を 1 つに決めるのではなく、
 * 「必ず見せる点」(focus)と「大きさ」(zoom)で決める。どの画面でも focus の点が見える範囲に入る
 */
export type LpParallax = {
  /** 必ず見せる点(写真の左上 0・右下 100 の %) */
  focusX: number;
  focusY: number;
  /** 写真の大きさ(%)。100 = 画面いっぱい(はみ出す分を切り取る)。上げると、focus のまわりを拡大して切り取る */
  zoom: number;
  /** カードの透過度(%)。0 = 透けない */
  cardClear: number;
  /** 透けた背景をぼかす(すりガラス)。文字が読みやすくなる */
  cardBlur: boolean;
};
export const LP_PARALLAX_ZOOM = { min: 100, max: 250 } as const;
/** 透過度の上限(これより透けると、写真によっては文字が読めなくなる) */
export const LP_PARALLAX_CLEAR_MAX = 60;
export const DEFAULT_LP_PARALLAX: LpParallax = { focusX: 50, focusY: 50, zoom: 100, cardClear: 0, cardBlur: true };

export type LpTheme = { palette: LpPaletteId; font: LpFontId; motion: LpMotionId; layout: LpLayoutId; parallax: LpParallax };
export const DEFAULT_LP_THEME: LpTheme = { palette: "linen", font: "sans", motion: "subtle", layout: "standard", parallax: DEFAULT_LP_PARALLAX };

// ---- ボタンのリンク先 ----

/** booking = Web 予約ページ / tel = 店の電話 / url = 任意の URL */
/**
 * ボタンの行き先。booking = Web 予約 / tel = 電話 / url = 入力した URL /
 * instagram = お店の Instagram / map = Google マップの経路(Instagram・Google 連携)
 */
export type LpButton = { label: string; kind: LpButtonKind; url: string };
export const LP_BUTTON_KINDS = ["booking", "tel", "url", "instagram", "map"] as const;
export type LpButtonKind = (typeof LP_BUTTON_KINDS)[number];

// ---- セクション ----

export type HeroProps = { eyebrow: string; title: string; lead: string; button: LpButton; image: string | null };
export type ConceptProps = { heading: string; body: string; image: string | null };
export type MenuProps = { heading: string; lead: string; hiddenMenuIds: number[]; showDuration: boolean; note: string };
/** showMap = Google マップの地図と「経路を見る」を出す(Instagram・Google 連携。住所が設定されているとき) */
export type AccessProps = { heading: string; note: string; showHours: boolean; showMap: boolean };
export type CtaProps = { heading: string; body: string; button: LpButton };
export type ReasonItem = { title: string; body: string };
export type ReasonsProps = { heading: string; lead: string; items: ReasonItem[] };
/** スタッフの名前・役職は「設定 → スタッフ」から。LP では写真・紹介文・表示するかだけを持つ */
export type StaffMember = { staffId: number; hidden: boolean; photo: string | null; bio: string };
export type StaffProps = { heading: string; lead: string; members: StaffMember[] };
export type GalleryImage = { src: string; caption: string };
export type GalleryProps = { heading: string; lead: string; images: GalleryImage[] };
export type VoiceItem = { text: string; name: string; attribute: string };
export type VoicesProps = { heading: string; note: string; items: VoiceItem[] };
/** キャンペーン: 自由に書く告知と、「プロモーション」から自動で出すセット価格の一覧 */
export type CampaignProps = {
  eyebrow: string;
  title: string;
  body: string;
  period: string;
  button: LpButton;
  image: string | null;
  showPromotions: boolean;
  hiddenPromotionIds: number[];
};
export type FaqItem = { q: string; a: string };
export type FaqProps = { heading: string; items: FaqItem[] };
/** Google マップの地図と、経路・口コミのボタン(Instagram・Google 連携) */
export type MapProps = { heading: string; note: string; showAddress: boolean; directionsLabel: string };
/**
 * Google の口コミをカードで並べる(Google ビジネスプロフィールから取り込んだ口コミ)。
 * sort = rating: 新しい口コミ(REVIEW_POOL 件)の中から評価の高い順 / recent: 新しい順。count = 並べる数
 */
export type ReviewsProps = { heading: string; lead: string; count: number; sort: "rating" | "recent"; showSummary: boolean; showNames: boolean; linkLabel: string };
export const REVIEW_COUNTS = [3, 6] as const;
/** 「評価の高い順」で選ぶ元にする、新しい口コミの数(古い口コミばかりにならないように) */
export const REVIEW_POOL = 20;
/** 接続した Instagram の新しい投稿を並べる(Instagram・Google 連携)。count = 並べる数 */
export type InstagramProps = { heading: string; lead: string; count: number; showButton: boolean; buttonLabel: string };
export const INSTAGRAM_COUNTS = [3, 6, 9, 12] as const;

export type LpSectionProps = {
  hero: HeroProps;
  concept: ConceptProps;
  reasons: ReasonsProps;
  menu: MenuProps;
  campaign: CampaignProps;
  staff: StaffProps;
  gallery: GalleryProps;
  instagram: InstagramProps;
  reviews: ReviewsProps;
  map: MapProps;
  voices: VoicesProps;
  faq: FaqProps;
  access: AccessProps;
  cta: CtaProps;
};
export type LpSectionType = keyof LpSectionProps;

export type LpSectionOf<T extends LpSectionType> = { id: string; type: T; variant: string; hidden: boolean; props: LpSectionProps[T] };
export type LpSection = { [T in LpSectionType]: LpSectionOf<T> }[LpSectionType];

export type LpVariant = { id: string; label: string };

/** セクションの種類ごとの名前とデザイン案。先頭のデザイン案が既定 */
export const LP_SECTIONS: { [T in LpSectionType]: { label: string; description: string; variants: LpVariant[] } } = {
  hero: {
    label: "メインビジュアル",
    description: "ページの最初に出す、キャッチコピーと予約ボタン",
    variants: [
      { id: "center", label: "中央寄せ" },
      { id: "split", label: "左右分割" },
      { id: "photo", label: "写真を大きく" },
    ],
  },
  concept: {
    label: "コンセプト",
    description: "お店の考え方やこだわりを伝える文章",
    variants: [
      { id: "center", label: "中央寄せ" },
      { id: "side", label: "見出しを左に" },
      { id: "photo", label: "写真付き" },
    ],
  },
  reasons: {
    label: "選ばれる理由",
    description: "お店の強みを 3〜6 つ並べる",
    variants: [
      { id: "cards", label: "カード" },
      { id: "numbered", label: "番号付き" },
      { id: "split", label: "見出しを左に" },
    ],
  },
  menu: {
    label: "メニュー・料金",
    description: "「設定 → メニュー・料金」の内容を自動で表示",
    variants: [
      { id: "list", label: "一覧表" },
      { id: "columns", label: "2 列の一覧" },
      { id: "cards", label: "カード" },
    ],
  },
  campaign: {
    label: "キャンペーン",
    description: "期間限定の告知と、「プロモーション」のセット価格を自動で表示",
    variants: [
      { id: "banner", label: "色の帯" },
      { id: "card", label: "カード" },
      { id: "image", label: "写真と並べる" },
    ],
  },
  staff: {
    label: "スタッフ紹介",
    description: "「設定 → スタッフ」の名前・役職に、写真と紹介文を添えて表示",
    variants: [
      { id: "circle", label: "丸い写真" },
      { id: "cards", label: "大きなカード" },
    ],
  },
  gallery: {
    label: "ギャラリー",
    description: "スタイルや店内の写真を並べる",
    variants: [
      { id: "grid", label: "グリッド" },
      { id: "scroll", label: "横に流す" },
    ],
  },
  instagram: {
    label: "Instagram",
    description: "接続した Instagram の新しい投稿を自動で並べる",
    variants: [
      { id: "grid", label: "グリッド" },
      { id: "scroll", label: "横に流す" },
    ],
  },
  reviews: {
    label: "Google の口コミ",
    description: "Google の口コミを、評価の高い順(または新しい順)にカードで並べる",
    variants: [
      { id: "cards", label: "カード" },
      { id: "scroll", label: "横に流す" },
    ],
  },
  map: {
    label: "Google マップ",
    description: "お店の地図と、経路のボタン",
    variants: [
      { id: "wide", label: "地図を大きく" },
      { id: "split", label: "地図と住所を並べる" },
      { id: "card", label: "カード" },
    ],
  },
  voices: {
    label: "お客様の声",
    description: "いただいたご感想を、ご本人の了承を得て載せる",
    variants: [
      { id: "cards", label: "カード" },
      { id: "bubbles", label: "吹き出し" },
    ],
  },
  faq: {
    label: "よくある質問",
    description: "質問と答えを並べる",
    variants: [
      { id: "accordion", label: "開いて読む" },
      { id: "list", label: "すべて表示" },
    ],
  },
  access: {
    label: "アクセス・営業時間",
    description: "「設定 → 店舗・営業時間」の住所・電話・営業時間を自動で表示",
    variants: [
      { id: "simple", label: "シンプル" },
      { id: "card", label: "カード" },
      { id: "map", label: "地図を大きく" },
    ],
  },
  cta: {
    label: "予約ボタン",
    description: "予約や問い合わせへ進んでもらう帯",
    variants: [
      { id: "band", label: "色の帯" },
      { id: "card", label: "カード" },
      { id: "split", label: "左右に並べる" },
    ],
  },
};

export const LP_SECTION_TYPES = Object.keys(LP_SECTIONS) as LpSectionType[];

/** 写真を使うデザイン案(写真が未設定なら、編集画面で写真を選ぶよう案内する) */
export function variantUsesImage(type: LpSectionType, variant: string): boolean {
  if (type === "hero") return true; // 中央寄せは背景に、左右分割は右側に、写真を大きくは全面に敷く
  if (type === "concept") return variant === "photo";
  if (type === "campaign") return variant === "image";
  return false;
}

/** 一覧のあるセクションの、項目の数の上限 */
export const LP_LIST_MAX = { reasons: 6, gallery: 24, voices: 12, faq: 20, members: 100 } as const;

const isSectionType = (v: unknown): v is LpSectionType => typeof v === "string" && (LP_SECTION_TYPES as string[]).includes(v);

// ---- LP 全体 ----

/** meta = 検索結果や SNS に出るタイトルと説明(空なら LP の名前と店名から作る) */
export type LpDoc = { v: 1; meta: { title: string; description: string }; theme: LpTheme; header: LpHeader; sections: LpSection[] };

/** 「設定」から自動で反映する内容(公開ページを出すときに読む) */
export type LpData = {
  shop: { name: string; phone: string; address: string; openMin: number; closeMin: number; closedWeekdays: number[] };
  menus: { id: number; name: string; category: string; price: number; durationMin: number; description: string | null }[];
  staff: { id: number; name: string; role: string | null; instagram: string | null }[];
  booking: { enabled: boolean; url: string };
  // Google マップ(地図の埋め込み URL・経路のリンク)。live = false は編集画面(地図の代わりに目印を出す)
  map: { embedUrl: string | null; directionsUrl: string | null; live: boolean };
  // お店の Instagram。connected = 接続して投稿を取り込んでいる / false = アカウント名だけ(リンク・ボタンだけに使う)。どちらも無ければ null
  instagram: { username: string; profileUrl: string; connected: boolean; posts: { id: string; src: string; permalink: string; alt: string }[] } | null;
  // Google の口コミ(ビジネスプロフィールを接続して取り込んだもの。新しい順に REVIEW_POOL 件まで、本文のあるものだけ)。未接続なら null
  googleReviews: { average: number | null; total: number | null; url: string | null; items: LpReview[] } | null;
  // いま使える「プロモーション」(期間内・有効)。regularPrice = 通常価格の合計(対象メニューの最大)
  promotions: { id: number; name: string; setPrice: number; regularPrice: number; menuText: string; startDate: string | null; endDate: string | null }[];
};

export type LpReview = { id: string; stars: number; text: string; name: string | null; date: string };

/** 口コミセクションに出す口コミ(評価の高い順 = 星の多い順、同じなら新しい順) */
export function pickReviews(items: LpReview[], sort: ReviewsProps["sort"], count: number): LpReview[] {
  const pool = [...items].sort((a, b) => b.date.localeCompare(a.date)).slice(0, REVIEW_POOL);
  if (sort === "rating") pool.sort((a, b) => b.stars - a.stars || b.date.localeCompare(a.date));
  return pool.slice(0, count);
}

// ---- 既定値 ----

const BOOKING_BUTTON: LpButton = { label: "ご予約はこちら", kind: "booking", url: "" };

export function defaultProps<T extends LpSectionType>(type: T): LpSectionProps[T] {
  const all: LpSectionProps = {
    hero: {
      eyebrow: "HAIR SALON",
      title: "髪から、毎日を整える。",
      lead: "ひとりひとりの髪質と暮らしに合わせて、扱いやすく長持ちするスタイルをご提案します。",
      button: { ...BOOKING_BUTTON },
      image: null,
    },
    concept: {
      heading: "コンセプト",
      body: "丁寧なカウンセリングで、なりたいイメージと普段のお手入れをうかがいます。\nご自宅でも再現しやすいスタイルを大切にしています。",
      image: null,
    },
    reasons: {
      heading: "選ばれる理由",
      lead: "",
      items: [
        { title: "丁寧なカウンセリング", body: "なりたいイメージと普段のお手入れをうかがってから施術します。" },
        { title: "髪と頭皮へのやさしさ", body: "髪や頭皮の状態に合わせて、薬剤や施術の方法を選びます。" },
        { title: "おうちで再現しやすく", body: "ご自宅でのスタイリングやお手入れのしかたもお伝えします。" },
      ],
    },
    menu: { heading: "メニュー・料金", lead: "", hiddenMenuIds: [], showDuration: false, note: "表示は税込価格です。髪の長さや状態によって変わる場合があります。" },
    campaign: { eyebrow: "CAMPAIGN", title: "期間限定キャンペーン", body: "", period: "", button: { ...BOOKING_BUTTON }, image: null, showPromotions: true, hiddenPromotionIds: [] },
    staff: { heading: "スタッフ紹介", lead: "", members: [] },
    gallery: { heading: "スタイルギャラリー", lead: "", images: [] },
    // Instagram は新しい投稿 3 件を並べるのが基本(並べる数はあとから変えられる)
    instagram: { heading: "Instagram", lead: "", count: 3, showButton: true, buttonLabel: "Instagram をフォロー" },
    reviews: { heading: "Google の口コミ", lead: "", count: 3, sort: "rating", showSummary: true, showNames: true, linkLabel: "Google ですべての口コミを見る" },
    map: { heading: "地図", note: "", showAddress: true, directionsLabel: "Google マップで経路を見る" },
    // お客様の声は、実際のご感想だけを載せる(見本の声は入れない)
    voices: { heading: "お客様の声", note: "※ いただいたご感想を、ご本人の了承を得て掲載しています。", items: [] },
    faq: {
      heading: "よくある質問",
      items: [
        { q: "初めてでも大丈夫ですか？", a: "はい。ご希望やお悩みをうかがってから施術しますので、安心してお越しください。" },
        { q: "予約の変更やキャンセルはできますか？", a: "お電話、または Web 予約のマイページから承ります。" },
      ],
    },
    access: { heading: "アクセス・営業時間", note: "", showHours: true, showMap: true },
    cta: { heading: "ご予約をお待ちしております", body: "Web から 24 時間いつでもご予約いただけます。", button: { ...BOOKING_BUTTON } },
  };
  return all[type];
}

export function newSection<T extends LpSectionType>(type: T, id: string): LpSectionOf<T> {
  return { id, type, variant: LP_SECTIONS[type].variants[0].id, hidden: false, props: defaultProps(type) };
}

// ---- ヘッダー(スクロールすると上に出る帯。中身・出し方・見た目を選べる。lp-header.tsx / lp-header.css) ----

/** いつ出すか */
export const LP_HEADER_SHOWS = {
  hero: { label: "最初の画面を過ぎたら", hint: "最初のセクション（メインビジュアル）を読み終えて、下へ進んだところで出ます（おすすめ）" },
  up: { label: "上へ戻るときだけ", hint: "下へ読み進めている間は隠れ、少し上へ戻ると出ます。読むのを邪魔しません" },
  always: { label: "いつも", hint: "ページを開いたときから、いつも上に出しておきます" },
} as const;
export type LpHeaderShow = keyof typeof LP_HEADER_SHOWS;
export const LP_HEADER_SHOW_IDS = Object.keys(LP_HEADER_SHOWS) as LpHeaderShow[];

/** 形 */
export const LP_HEADER_STYLES = {
  bar: { label: "帯", hint: "画面の幅いっぱいの帯" },
  float: { label: "浮かぶカプセル", hint: "角の丸い帯が、上から少し離れて浮かびます" },
} as const;
export type LpHeaderStyle = keyof typeof LP_HEADER_STYLES;
export const LP_HEADER_STYLE_IDS = Object.keys(LP_HEADER_STYLES) as LpHeaderStyle[];

/** 色(配色に合わせる) */
export const LP_HEADER_TONES = {
  glass: { label: "すりガラス", hint: "後ろが少し透けて見えます" },
  base: { label: "地の色", hint: "ページの地の色で、しっかり塗ります" },
  accent: { label: "強調の色", hint: "配色の強調の色で塗り、文字を白くします" },
} as const;
export type LpHeaderTone = keyof typeof LP_HEADER_TONES;
export const LP_HEADER_TONE_IDS = Object.keys(LP_HEADER_TONES) as LpHeaderTone[];

/** ページ内のリンクの数の上限(スマホではメニューにまとめる) */
export const LP_HEADER_LINK_MAX = 5;
/** ページ内のリンクの短い名前(既定。ヘッダーの中で書き換えられる) */
export const LP_HEADER_LINK_LABELS: Record<LpSectionType, string> = {
  hero: "トップ",
  concept: "コンセプト",
  reasons: "選ばれる理由",
  menu: "メニュー",
  campaign: "キャンペーン",
  staff: "スタッフ",
  gallery: "ギャラリー",
  instagram: "Instagram",
  reviews: "口コミ",
  map: "地図",
  voices: "お客様の声",
  faq: "よくある質問",
  access: "アクセス",
  cta: "ご予約",
};

export type LpHeaderLink = { sectionId: string; label: string };
export type LpHeader = {
  /** スクロールしたときに上にヘッダーを出す */
  enabled: boolean;
  show: LpHeaderShow;
  style: LpHeaderStyle;
  tone: LpHeaderTone;
  /** 左に出すもの: 店名の文字 / ロゴの画像(画像が無ければ店名) */
  brand: "name" | "logo";
  logo: string | null;
  /** ページ内のリンク(並びはページの順) */
  links: LpHeaderLink[];
  /** 予約などのボタン(showButton = false なら出さない) */
  showButton: boolean;
  button: LpButton;
  /** 電話をかけるボタン / Instagram のボタン / 営業時間 / 読み進みのバー */
  phone: boolean;
  instagram: boolean;
  hours: boolean;
  progress: boolean;
};
export const DEFAULT_LP_HEADER: LpHeader = {
  enabled: true,
  show: "hero",
  style: "bar",
  tone: "glass",
  brand: "name",
  logo: null,
  links: [],
  showButton: true,
  button: { label: "予約する", kind: "booking", url: "" },
  phone: false,
  instagram: false,
  hours: false,
  progress: false,
};

/** 既定のページ内のリンク(メニュー・スタッフ・アクセスなど、よく見られるものを 3 つまで) */
export function defaultHeaderLinks(sections: LpSection[]): LpHeaderLink[] {
  const want: LpSectionType[] = ["menu", "staff", "gallery", "access", "map"];
  return sections
    .filter((s) => !s.hidden && want.includes(s.type))
    .slice(0, 3)
    .map((s) => ({ sectionId: s.id, label: "" }));
}

/** ヘッダーに出すページ内のリンク(ページの順。消した・非表示のセクションへのリンクは出さない。名前が空なら既定の名前) */
export function headerLinks(doc: Pick<LpDoc, "header" | "sections">): { id: string; label: string }[] {
  const byId = new Map(doc.header.links.map((l) => [l.sectionId, l.label.trim()]));
  return doc.sections.filter((s) => !s.hidden && byId.has(s.id)).map((s) => ({ id: s.id, label: byId.get(s.id) || LP_HEADER_LINK_LABELS[s.type] }));
}

/**
 * ヘッダーに出す中身(サーバーで決めて、ヘッダーの部品にはこれだけを渡す)。
 * ヘッダーの部品はブラウザで動くので、LpData をそのまま渡すと、非表示のスタッフ・メニューなども HTML に載ってしまうため
 */
export type LpHeaderView = {
  name: string;
  logo: string | null;
  cta: LpResolvedLink | null;
  tel: { href: string; number: string } | null;
  instagram: string | null;
  hours: string | null;
};
export function headerView(h: LpHeader, data: LpData): LpHeaderView {
  const tel = data.shop.phone.replace(/[^\d+]/g, "");
  return {
    name: data.shop.name.trim(),
    logo: h.brand === "logo" ? h.logo : null,
    cta: h.showButton ? resolveButton(h.button, data) : null,
    tel: h.phone && tel ? { href: `tel:${tel}`, number: data.shop.phone } : null,
    instagram: h.instagram ? (data.instagram?.profileUrl ?? null) : null,
    hours: h.hours ? headerHoursText(data.shop) : null,
  };
}

/** ページ内のリンクの行き先(公開ページの目印・編集画面のセクションの枠の id) */
export const lpSectionAnchor = (id: string) => `lp-sec-${id}`;

/** ヘッダーに出す営業時間(例: 「10:00〜19:00・火曜定休」) */
export function headerHoursText(shop: LpData["shop"]): string {
  const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  const closed = [...shop.closedWeekdays].sort((a, b) => a - b).map((d) => days[d]).filter(Boolean);
  return `${hm(shop.openMin)}〜${hm(shop.closeMin)}${closed.length ? `・${closed.join("・")}曜定休` : ""}`;
}

/** セクションの ID(LP の中で重ならなければよい) */
export const newSectionId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);

/** 新しく作った LP の最初の内容 */
export function starterDoc(ids: () => string = newSectionId): LpDoc {
  const sections = (["hero", "concept", "menu", "access", "cta"] as const).map((t) => newSection(t, ids()) as LpSection);
  return {
    v: 1,
    meta: { title: "", description: "" },
    theme: { ...DEFAULT_LP_THEME },
    header: { ...DEFAULT_LP_HEADER, links: defaultHeaderLinks(sections) },
    sections,
  };
}

/**
 * パララックスの背景にする写真: 最初に表示するセクションがメインビジュアルで、写真があるときはその写真。
 * それ以外は null(配色の色を背景にし、最初のセクションもカードにする)
 */
export function parallaxBackdrop(sections: LpSection[]): string | null {
  const first = sections.find((s) => !s.hidden);
  return first?.type === "hero" && first.props.image ? first.props.image : null;
}

// ---- 保存値の正規化(壊れた値・古い値が入っていても画面が落ちないようにする) ----

const str = (v: unknown, max: number, fallback = ""): string => (typeof v === "string" ? v.slice(0, max) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** ボタンや画像に使ってよい URL(http / https、またはサイト内の / と # 始まり)。それ以外は空にする */
export function safeUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim().slice(0, 500) : "";
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  if (/^[/#][^\s]*$/.test(s) && !s.startsWith("//")) return s;
  return "";
}

function normalizeButton(v: unknown, d: LpButton): LpButton {
  const o = obj(v);
  // 以前の「Google の口コミを書くページ」(review)のボタンは、文字ごと既定のボタンに戻す(「口コミを書く」の文字のまま予約に飛ばないように)
  if (o.kind === "review") return { ...d };
  const kind = (LP_BUTTON_KINDS as readonly unknown[]).includes(o.kind) ? (o.kind as LpButtonKind) : d.kind;
  return { label: str(o.label, 40, d.label), kind, url: safeUrl(o.url) };
}

const image = (v: unknown): string | null => safeUrl(v) || null;
const ids = (v: unknown, max = 500): number[] => (Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isInteger(n) && (n as number) > 0))].slice(0, max) : []);
/** 一覧の項目を正規化する(配列でなければ空。上限を超えた分は捨てる) */
const list = <T,>(v: unknown, max: number, fn: (o: Record<string, unknown>) => T | null): T[] =>
  (Array.isArray(v) ? v : [])
    .slice(0, max)
    .map((x) => fn(obj(x)))
    .filter((x): x is T => x !== null);

function normalizeProps<T extends LpSectionType>(type: T, v: unknown): LpSectionProps[T] {
  const o = obj(v);
  const d = defaultProps(type) as LpSectionProps[LpSectionType];
  const build: { [K in LpSectionType]: (d: LpSectionProps[K]) => LpSectionProps[K] } = {
    hero: (d) => ({ eyebrow: str(o.eyebrow, 60, d.eyebrow), title: str(o.title, 120, d.title), lead: str(o.lead, 400, d.lead), button: normalizeButton(o.button, d.button), image: image(o.image) }),
    concept: (d) => ({ heading: str(o.heading, 80, d.heading), body: str(o.body, 2000, d.body), image: image(o.image) }),
    menu: (d) => ({
      heading: str(o.heading, 80, d.heading),
      lead: str(o.lead, 400, d.lead),
      hiddenMenuIds: ids(o.hiddenMenuIds),
      showDuration: bool(o.showDuration, d.showDuration),
      note: str(o.note, 400, d.note),
    }),
    access: (d) => ({ heading: str(o.heading, 80, d.heading), note: str(o.note, 400, d.note), showHours: bool(o.showHours, d.showHours), showMap: bool(o.showMap, d.showMap) }),
    map: (d) => ({
      heading: str(o.heading, 80, d.heading),
      note: str(o.note, 400, d.note),
      showAddress: bool(o.showAddress, d.showAddress),
      directionsLabel: str(o.directionsLabel, 40, d.directionsLabel),
    }),
    reviews: (d) => ({
      heading: str(o.heading, 80, d.heading),
      lead: str(o.lead, 400, d.lead),
      count: (REVIEW_COUNTS as readonly number[]).includes(o.count as number) ? (o.count as number) : d.count,
      sort: o.sort === "recent" || o.sort === "rating" ? o.sort : d.sort,
      showSummary: bool(o.showSummary, d.showSummary),
      showNames: bool(o.showNames, d.showNames),
      linkLabel: str(o.linkLabel, 40, d.linkLabel),
    }),
    instagram: (d) => ({
      heading: str(o.heading, 80, d.heading),
      lead: str(o.lead, 400, d.lead),
      count: (INSTAGRAM_COUNTS as readonly number[]).includes(o.count as number) ? (o.count as number) : d.count,
      showButton: bool(o.showButton, d.showButton),
      buttonLabel: str(o.buttonLabel, 40, d.buttonLabel),
    }),
    cta: (d) => ({ heading: str(o.heading, 120, d.heading), body: str(o.body, 400, d.body), button: normalizeButton(o.button, d.button) }),
    reasons: (d) => ({
      heading: str(o.heading, 80, d.heading),
      lead: str(o.lead, 400, d.lead),
      items: Array.isArray(o.items) ? list(o.items, LP_LIST_MAX.reasons, (x) => ({ title: str(x.title, 60), body: str(x.body, 400) })) : d.items,
    }),
    staff: (d) => {
      const seen = new Set<number>();
      return {
        heading: str(o.heading, 80, d.heading),
        lead: str(o.lead, 400, d.lead),
        members: list(o.members, LP_LIST_MAX.members, (x) => {
          const id = Number.isInteger(x.staffId) && (x.staffId as number) > 0 ? (x.staffId as number) : null;
          if (id === null || seen.has(id)) return null;
          seen.add(id);
          return { staffId: id, hidden: bool(x.hidden, false), photo: image(x.photo), bio: str(x.bio, 400) };
        }),
      };
    },
    gallery: (d) => ({
      heading: str(o.heading, 80, d.heading),
      lead: str(o.lead, 400, d.lead),
      images: list(o.images, LP_LIST_MAX.gallery, (x) => {
        const src = image(x.src);
        return src ? { src, caption: str(x.caption, 80) } : null;
      }),
    }),
    voices: (d) => ({
      heading: str(o.heading, 80, d.heading),
      note: str(o.note, 200, d.note),
      items: list(o.items, LP_LIST_MAX.voices, (x) => ({ text: str(x.text, 600), name: str(x.name, 40), attribute: str(x.attribute, 40) })),
    }),
    campaign: (d) => ({
      eyebrow: str(o.eyebrow, 60, d.eyebrow),
      title: str(o.title, 120, d.title),
      body: str(o.body, 600, d.body),
      period: str(o.period, 80, d.period),
      button: normalizeButton(o.button, d.button),
      image: image(o.image),
      showPromotions: bool(o.showPromotions, d.showPromotions),
      hiddenPromotionIds: ids(o.hiddenPromotionIds),
    }),
    faq: (d) => ({
      heading: str(o.heading, 80, d.heading),
      items: Array.isArray(o.items) ? list(o.items, LP_LIST_MAX.faq, (x) => ({ q: str(x.q, 200), a: str(x.a, 1000) })) : d.items,
    }),
  };
  return (build[type] as (d: LpSectionProps[LpSectionType]) => LpSectionProps[T])(d);
}

export const LP_MAX_SECTIONS = 40;

function normalizeSection(v: unknown, used: Set<string>): LpSection | null {
  const o = obj(v);
  if (!isSectionType(o.type)) return null; // 知らない種類(将来の版で足したものなど)は捨てる
  const type = o.type;
  const variants = LP_SECTIONS[type].variants;
  let id = str(o.id, 40).replace(/[^A-Za-z0-9_-]/g, "");
  if (!id || used.has(id)) id = newSectionId();
  used.add(id);
  return {
    id,
    type,
    variant: variants.some((x) => x.id === o.variant) ? (o.variant as string) : variants[0].id,
    hidden: bool(o.hidden, false),
    props: normalizeProps(type, o.props),
  } as LpSection;
}

/** 範囲の外・数でない値は、範囲の端か既定の値にする(整数に丸める) */
const clampInt = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

function normalizeParallax(v: unknown): LpParallax {
  const o = obj(v);
  const d = DEFAULT_LP_PARALLAX;
  return {
    focusX: clampInt(o.focusX, 0, 100, d.focusX),
    focusY: clampInt(o.focusY, 0, 100, d.focusY),
    zoom: clampInt(o.zoom, LP_PARALLAX_ZOOM.min, LP_PARALLAX_ZOOM.max, d.zoom),
    cardClear: clampInt(o.cardClear, 0, LP_PARALLAX_CLEAR_MAX, d.cardClear),
    cardBlur: bool(o.cardBlur, d.cardBlur),
  };
}

function normalizeHeader(v: unknown, sections: LpSection[]): LpHeader {
  // ヘッダーの設定が無い(この設定ができる前に作った)ページは、既定のヘッダー(よく見られるセクションへのリンクつき)
  if (v === undefined) return { ...DEFAULT_LP_HEADER, links: defaultHeaderLinks(sections) };
  const o = obj(v);
  const d = DEFAULT_LP_HEADER;
  const pick = <T extends string>(x: unknown, ids: readonly T[], fallback: T): T => ((ids as readonly string[]).includes(x as string) ? (x as T) : fallback);
  const ids = new Set(sections.map((s) => s.id));
  const seen = new Set<string>();
  const links = (Array.isArray(o.links) ? o.links : [])
    .map((l) => obj(l))
    .map((l) => ({ sectionId: str(l.sectionId, 40), label: str(l.label, 16) }))
    // 無くなったセクション・重なりは捨てる
    .filter((l) => ids.has(l.sectionId) && !seen.has(l.sectionId) && seen.add(l.sectionId))
    .slice(0, LP_HEADER_LINK_MAX);
  return {
    enabled: bool(o.enabled, d.enabled),
    show: pick(o.show, LP_HEADER_SHOW_IDS, d.show),
    style: pick(o.style, LP_HEADER_STYLE_IDS, d.style),
    tone: pick(o.tone, LP_HEADER_TONE_IDS, d.tone),
    brand: o.brand === "logo" ? "logo" : "name",
    logo: image(o.logo),
    links,
    showButton: bool(o.showButton, d.showButton),
    button: normalizeButton(o.button, d.button),
    phone: bool(o.phone, d.phone),
    instagram: bool(o.instagram, d.instagram),
    hours: bool(o.hours, d.hours),
    progress: bool(o.progress, d.progress),
  };
}

export function normalizeLpDoc(v: unknown): LpDoc {
  const o = obj(v);
  const theme = obj(o.theme);
  const meta = obj(o.meta);
  const used = new Set<string>();
  const sections = (Array.isArray(o.sections) ? o.sections : [])
    .slice(0, LP_MAX_SECTIONS)
    .map((s) => normalizeSection(s, used))
    .filter((s): s is LpSection => s !== null);
  return {
    v: 1,
    meta: { title: str(meta.title, 70), description: str(meta.description, 200) },
    theme: {
      palette: (LP_PALETTE_IDS as string[]).includes(theme.palette as string) ? (theme.palette as LpPaletteId) : DEFAULT_LP_THEME.palette,
      font: theme.font === "serif" ? "serif" : "sans",
      // 動きの設定が無い(この設定ができる前に作った)ページは「上品」
      motion: (LP_MOTION_IDS as string[]).includes(theme.motion as string) ? (theme.motion as LpMotionId) : DEFAULT_LP_THEME.motion,
      layout: theme.layout === "parallax" ? "parallax" : "standard",
      parallax: normalizeParallax(theme.parallax),
    },
    header: normalizeHeader(o.header, sections),
    sections,
  };
}

// ---- URL 名(スラッグ) ----

/** 今後の機能で使う予定の名前(画像の置き場所・予約ページなど) */
export const LP_RESERVED_SLUGS = ["site", "site-assets", "api", "book", "login", "lp", "lp-editor", "lp-preview", "admin"];

export const normalizeSlug = (v: string) => v.trim().toLowerCase();

/** URL 名の入力エラー。問題なければ null */
export function slugError(slug: string): string | null {
  if (!slug) return "URL 名を入力してください";
  if (slug.length > 40) return "URL 名は 40 文字以内にしてください";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return "URL 名は半角の英小文字・数字・ハイフンで入力してください（例: spring-campaign）";
  if (LP_RESERVED_SLUGS.includes(slug)) return `「${slug}」は URL 名に使えません`;
  return null;
}

// ---- 状態 ----

export type LpStatus = "draft" | "published" | "changed";
export const LP_STATUS_LABELS: Record<LpStatus, string> = { draft: "下書き", published: "公開中", changed: "公開中（未公開の変更あり）" };

/** draft = まだ公開していない / published = 公開中で下書きと同じ / changed = 公開中だが下書きに未公開の変更がある */
export function lpStatus(page: { draft: unknown; published: unknown | null }): LpStatus {
  if (page.published == null) return "draft";
  return JSON.stringify(page.draft) === JSON.stringify(page.published) ? "published" : "changed";
}

/** 検索結果などに出すタイトルと説明(未入力なら LP の名前と店名から作る) */
export function lpMeta(doc: LpDoc, pageTitle: string, shopName: string): { title: string; description: string } {
  const hero = doc.sections.find((s) => s.type === "hero" && !s.hidden) as LpSectionOf<"hero"> | undefined;
  return {
    title: doc.meta.title.trim() || [pageTitle.trim(), shopName.trim()].filter(Boolean).join(" | "),
    description: doc.meta.description.trim() || (hero?.props.lead ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
  };
}

// ---- ボタンのリンク先を決める ----

export type LpResolvedLink = { href: string; label: string; external: boolean };

/** ボタンの行き先を決めるのに使う内容(Instagram・地図は無くてもよい = そのボタンは出さない) */
export type LpLinkData = Pick<LpData, "shop" | "booking"> & Partial<Pick<LpData, "map" | "instagram">>;

/**
 * ボタンの行き先。出せないとき(電話番号が未設定・Instagram が未接続など)は null = ボタンを出さない。
 * Web 予約がオフのときの「予約」ボタンは、電話があれば電話にする。
 */
export function resolveButton(b: LpButton, data: LpLinkData): LpResolvedLink | null {
  const label = b.label.trim();
  if (!label) return null;
  const tel = data.shop.phone.replace(/[^\d+]/g, "");
  if (b.kind === "url") {
    const href = safeUrl(b.url);
    return href ? { href, label, external: /^https?:/i.test(href) } : null;
  }
  // Instagram・Google の行き先(連携の設定から自動で入る。外のサイトなので別のタブで開く)
  if (b.kind === "instagram" || b.kind === "map") {
    const social = b.kind === "instagram" ? data.instagram?.profileUrl : data.map?.directionsUrl;
    return social ? { href: social, label, external: true } : null;
  }
  if (b.kind === "booking" && data.booking.enabled) return { href: data.booking.url, label, external: false };
  return tel ? { href: `tel:${tel}`, label, external: false } : null;
}

/** 表示されないボタンのあるセクション(電話番号が未設定で Web 予約もオフ、など)。管理画面で知らせるために使う */
export function sectionsWithHiddenButton(doc: LpDoc, data: LpLinkData): LpSection[] {
  return doc.sections.filter(
    (s) => !s.hidden && (s.type === "hero" || s.type === "cta" || s.type === "campaign") && s.props.button.label.trim() !== "" && resolveButton(s.props.button, data) === null,
  );
}

/** スタッフ紹介に出すスタッフ(「設定 → スタッフ」の並び順。LP で非表示にした人は除く)と、LP で足した写真・紹介文 */
export function staffForLp(props: StaffProps, staff: LpData["staff"]): { id: number; name: string; role: string | null; instagram: string | null; photo: string | null; bio: string }[] {
  return staff
    .map((st) => {
      const m = props.members.find((x) => x.staffId === st.id);
      return m?.hidden ? null : { ...st, photo: m?.photo ?? null, bio: m?.bio ?? "" };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

/** スタッフ 1 人分の LP の設定を変える(まだ無ければ作る) */
export function upsertMember(props: StaffProps, staffId: number, patch: Partial<Omit<StaffMember, "staffId">>): StaffMember[] {
  const cur = props.members.find((m) => m.staffId === staffId) ?? { staffId, hidden: false, photo: null, bio: "" };
  const next = { ...cur, ...patch };
  return props.members.some((m) => m.staffId === staffId) ? props.members.map((m) => (m.staffId === staffId ? next : m)) : [...props.members, next];
}

// ---- 機能のオン・オフ(Godmode)と、オフの間の転送先 ----

export type LpSettings = {
  enabled: boolean; // LP 機能そのもののオン・オフ(Godmode だけが切り替える)
  offRedirect: boolean; // オフの間、公開ページへのアクセスを別の URL に転送する(オフなら 404)
  offRedirectUrl: string | null;
  adminOrigin: string | null; // 管理画面の URL(独自ドメインの LP から Web 予約へ移るときに使う)。公開の操作のたびに記録する
};

export const DEFAULT_LP_SETTINGS: LpSettings = { enabled: false, offRedirect: false, offRedirectUrl: null, adminOrigin: null };

const httpUrl = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > 500) return null;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};

export function normalizeLpSettings(v: unknown): LpSettings {
  const o = obj(v);
  const origin = httpUrl(o.adminOrigin);
  return { enabled: o.enabled === true, offRedirect: o.offRedirect === true, offRedirectUrl: httpUrl(o.offRedirectUrl), adminOrigin: origin ? new URL(origin).origin : null };
}

/** 転送先 URL の入力エラー。LP のドメイン自身へは転送できない(転送が終わらなくなる)。問題なければ null */
export function offRedirectUrlError(url: string, lpHosts: string[]): string | null {
  const u = httpUrl(url);
  if (!u) return "転送先は http:// か https:// で始まる URL を入力してください";
  if (lpHosts.includes(new URL(u).hostname.toLowerCase())) return "LP のドメイン自身には転送できません。別のサイトの URL を入力してください";
  return null;
}

/** LP 機能がオフのとき、公開ページへのアクセスをどうするか。URL = そこへ転送 / null = 404 */
export function offRedirectTarget(s: LpSettings): string | null {
  return !s.enabled && s.offRedirect ? s.offRedirectUrl : null;
}

// ---- 写真 ----

/** 保存できる写真の大きさの上限(ブラウザで長辺 1920px に縮小してから送るので、ふつうは 0.3〜0.8MB) */
export const LP_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** 1 つの LP に保存できる写真の数 */
export const LP_IMAGE_MAX_PER_PAGE = 100;

export type LpImageType = "image/jpeg" | "image/png" | "image/webp";

/**
 * 写真の形式をファイルの先頭のバイト列で判定する(送られてきた Content-Type は信用しない)。
 * JPEG・PNG・WebP 以外(SVG・HTML など)は null = 受け付けない
 */
export function sniffImageType(b: Uint8Array): LpImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/** 写真を保存できない理由。問題なければ null */
export function lpImageProblem(bytes: Uint8Array, countOnPage: number): string | null {
  if (bytes.length === 0) return "写真を選んでください";
  if (bytes.length > LP_IMAGE_MAX_BYTES) return "写真が大きすぎます（2MB まで）";
  if (!sniffImageType(bytes)) return "JPEG・PNG・WebP の写真を選んでください";
  if (countOnPage >= LP_IMAGE_MAX_PER_PAGE) return `1 つの LP に保存できる写真は ${LP_IMAGE_MAX_PER_PAGE} 枚までです`;
  return null;
}

/** 写真の ID(推測できない 32 桁の英数字)と、その URL */
export const LP_ASSET_ID_RE = /^[a-f0-9]{32}$/;
export const lpAssetUrl = (id: string) => `/site-assets/${id}`;
