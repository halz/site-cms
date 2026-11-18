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

export type LpTheme = { palette: LpPaletteId; font: LpFontId };
export const DEFAULT_LP_THEME: LpTheme = { palette: "linen", font: "sans" };

// ---- ボタンのリンク先 ----

/** booking = Web 予約ページ / tel = 店の電話 / url = 任意の URL */
export type LpButton = { label: string; kind: "booking" | "tel" | "url"; url: string };

// ---- セクション ----

export type HeroProps = { eyebrow: string; title: string; lead: string; button: LpButton; image: string | null };
export type ConceptProps = { heading: string; body: string; image: string | null };
export type MenuProps = { heading: string; lead: string; hiddenMenuIds: number[]; showDuration: boolean; note: string };
export type AccessProps = { heading: string; note: string; showHours: boolean };
export type CtaProps = { heading: string; body: string; button: LpButton };

export type LpSectionProps = { hero: HeroProps; concept: ConceptProps; menu: MenuProps; access: AccessProps; cta: CtaProps };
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
  menu: {
    label: "メニュー・料金",
    description: "「設定 → メニュー・料金」の内容を自動で表示",
    variants: [
      { id: "list", label: "一覧表" },
      { id: "columns", label: "2 列の一覧" },
      { id: "cards", label: "カード" },
    ],
  },
  access: {
    label: "アクセス・営業時間",
    description: "「設定 → 店舗・営業時間」の住所・電話・営業時間を自動で表示",
    variants: [
      { id: "simple", label: "シンプル" },
      { id: "card", label: "カード" },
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
  return false;
}

const isSectionType = (v: unknown): v is LpSectionType => typeof v === "string" && (LP_SECTION_TYPES as string[]).includes(v);

// ---- LP 全体 ----

/** meta = 検索結果や SNS に出るタイトルと説明(空なら LP の名前と店名から作る) */
export type LpDoc = { v: 1; meta: { title: string; description: string }; theme: LpTheme; sections: LpSection[] };

/** 「設定」から自動で反映する内容(公開ページを出すときに読む) */
export type LpData = {
  shop: { name: string; phone: string; address: string; openMin: number; closeMin: number; closedWeekdays: number[] };
  menus: { id: number; name: string; category: string; price: number; durationMin: number; description: string | null }[];
  staff: { id: number; name: string; role: string | null }[];
  booking: { enabled: boolean; url: string };
};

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
    menu: { heading: "メニュー・料金", lead: "", hiddenMenuIds: [], showDuration: false, note: "表示は税込価格です。髪の長さや状態によって変わる場合があります。" },
    access: { heading: "アクセス・営業時間", note: "", showHours: true },
    cta: { heading: "ご予約をお待ちしております", body: "Web から 24 時間いつでもご予約いただけます。", button: { ...BOOKING_BUTTON } },
  };
  return all[type];
}

export function newSection<T extends LpSectionType>(type: T, id: string): LpSectionOf<T> {
  return { id, type, variant: LP_SECTIONS[type].variants[0].id, hidden: false, props: defaultProps(type) };
}

/** セクションの ID(LP の中で重ならなければよい) */
export const newSectionId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);

/** 新しく作った LP の最初の内容 */
export function starterDoc(ids: () => string = newSectionId): LpDoc {
  return {
    v: 1,
    meta: { title: "", description: "" },
    theme: { ...DEFAULT_LP_THEME },
    sections: (["hero", "concept", "menu", "access", "cta"] as const).map((t) => newSection(t, ids()) as LpSection),
  };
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
  const kind = o.kind === "tel" || o.kind === "url" || o.kind === "booking" ? o.kind : d.kind;
  return { label: str(o.label, 40, d.label), kind, url: safeUrl(o.url) };
}

const image = (v: unknown): string | null => safeUrl(v) || null;

function normalizeProps<T extends LpSectionType>(type: T, v: unknown): LpSectionProps[T] {
  const o = obj(v);
  const d = defaultProps(type) as LpSectionProps[LpSectionType];
  const build: { [K in LpSectionType]: (d: LpSectionProps[K]) => LpSectionProps[K] } = {
    hero: (d) => ({ eyebrow: str(o.eyebrow, 60, d.eyebrow), title: str(o.title, 120, d.title), lead: str(o.lead, 400, d.lead), button: normalizeButton(o.button, d.button), image: image(o.image) }),
    concept: (d) => ({ heading: str(o.heading, 80, d.heading), body: str(o.body, 2000, d.body), image: image(o.image) }),
    menu: (d) => ({
      heading: str(o.heading, 80, d.heading),
      lead: str(o.lead, 400, d.lead),
      hiddenMenuIds: Array.isArray(o.hiddenMenuIds) ? [...new Set(o.hiddenMenuIds.filter((n): n is number => Number.isInteger(n) && (n as number) > 0))].slice(0, 500) : [],
      showDuration: bool(o.showDuration, d.showDuration),
      note: str(o.note, 400, d.note),
    }),
    access: (d) => ({ heading: str(o.heading, 80, d.heading), note: str(o.note, 400, d.note), showHours: bool(o.showHours, d.showHours) }),
    cta: (d) => ({ heading: str(o.heading, 120, d.heading), body: str(o.body, 400, d.body), button: normalizeButton(o.button, d.button) }),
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

export function normalizeLpDoc(v: unknown): LpDoc {
  const o = obj(v);
  const theme = obj(o.theme);
  const meta = obj(o.meta);
  const used = new Set<string>();
  return {
    v: 1,
    meta: { title: str(meta.title, 70), description: str(meta.description, 200) },
    theme: {
      palette: (LP_PALETTE_IDS as string[]).includes(theme.palette as string) ? (theme.palette as LpPaletteId) : DEFAULT_LP_THEME.palette,
      font: theme.font === "serif" ? "serif" : "sans",
    },
    sections: (Array.isArray(o.sections) ? o.sections : [])
      .slice(0, LP_MAX_SECTIONS)
      .map((s) => normalizeSection(s, used))
      .filter((s): s is LpSection => s !== null),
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

/**
 * ボタンの行き先。出せないとき(電話番号が未設定など)は null = ボタンを出さない。
 * Web 予約がオフのときの「予約」ボタンは、電話があれば電話にする。
 */
export function resolveButton(b: LpButton, data: Pick<LpData, "shop" | "booking">): LpResolvedLink | null {
  const label = b.label.trim();
  if (!label) return null;
  const tel = data.shop.phone.replace(/[^\d+]/g, "");
  if (b.kind === "url") {
    const href = safeUrl(b.url);
    return href ? { href, label, external: /^https?:/i.test(href) } : null;
  }
  if (b.kind === "booking" && data.booking.enabled) return { href: data.booking.url, label, external: false };
  return tel ? { href: `tel:${tel}`, label, external: false } : null;
}

/** 表示されないボタンのあるセクション(電話番号が未設定で Web 予約もオフ、など)。管理画面で知らせるために使う */
export function sectionsWithHiddenButton(doc: LpDoc, data: Pick<LpData, "shop" | "booking">): LpSection[] {
  return doc.sections.filter((s) => !s.hidden && (s.type === "hero" || s.type === "cta") && s.props.button.label.trim() !== "" && resolveButton(s.props.button, data) === null);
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
