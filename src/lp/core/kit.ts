// セクションの定義(src/lp/sections/**/def.ts)が共通で使う小道具。DB には触らない純関数。
// ボタン・デザイン案の型と、保存値の正規化(壊れた値・古い値が入っていても画面が落ちないようにする)の部品

// ---- ボタンのリンク先 ----

/**
 * ボタンの行き先。booking = 予約・問い合わせ先(サイトの設定の予約ボタンの行き先。無ければ電話) / tel = 電話 / url = 入力した URL /
 * instagram = お店の Instagram / map = Google マップの経路(Instagram・Google 連携)
 */
export type LpButton = { label: string; kind: LpButtonKind; url: string };
export const LP_BUTTON_KINDS = ["booking", "tel", "url", "instagram", "map"] as const;
export type LpButtonKind = (typeof LP_BUTTON_KINDS)[number];

/** 新しく置いたセクションのボタン(予約・問い合わせ先へ) */
export const BOOKING_BUTTON: LpButton = { label: "ご予約はこちら", kind: "booking", url: "" };

/** aiHidden = AI のデザイン案の候補に出さない(ページの種類から作ったページの先頭にだけ置く形など) */
export type LpVariant = { id: string; label: string; aiHidden?: true };

/** 一覧のあるセクションの、項目の数の上限 */
export const LP_LIST_MAX = {
  reasons: 6,
  gallery: 24,
  voices: 12,
  faq: 20,
  members: 100,
  // 料金・メニュー表: カテゴリ 8 つ × 各 12 行 / 基本情報の表: 16 行 / 数字で見る: 8 個 / 流れ: 8 ステップ
  priceCategories: 8,
  priceRows: 12,
  infoRows: 16,
  stats: 8,
  flowSteps: 8,
  // 人・スタッフ: 12 人 / お知らせ: 20 件 / 予約・問い合わせ(セクションに並べる手段): 6 つ / サイトの設定に登録できる連絡手段: 8 つ
  people: 12,
  news: 20,
  contactMethods: 6,
  contactSettings: 8,
  // 業種向け(P7a): サービス 12 件(札は 1 件に 4 つ)/ 注意事項 8 件 / 対応エリア 4 グループ(地名は 1 グループに 40 か所)/ 取引先 24 件
  service: 12,
  serviceTags: 4,
  notes: 8,
  areaGroups: 4,
  areaPlaces: 40,
  clients: 24,
  // 業種向け(P7b): 施工事例 24 件 / 年表 16 件
  works: 24,
  timeline: 16,
  // SNS・動画(P10): 6 件
  sns: 6,
} as const;

/** 英字の小見出し(eyebrow)の文字数の上限。新しい種類(料金・基本情報など)と、従来の種類のどちらも同じ。空 = 種類から自動で補う(core/chapters.ts) */
export const EYEBROW_MAX = 24;

// ---- 保存値の正規化の部品 ----

export const str = (v: unknown, max: number, fallback = ""): string => (typeof v === "string" ? v.slice(0, max) : fallback);
/** 文字数は「文字単位」(Unicode のコードポイント)で数えて切る。「𠮷」や絵文字を 2 と数えず、文字の途中で切らない */
export const clipChars = (s: string, max: number): string => {
  const chars = Array.from(s);
  return chars.length > max ? chars.slice(0, max).join("") : s;
};
/** str の文字単位版。検索まわりの欄(タイトル・説明・写真の説明)だけが使う。ほかの欄は str のまま(公開の出力を変えない) */
export const strc = (v: unknown, max: number, fallback = ""): string => (typeof v === "string" ? clipChars(v, max) : fallback);
export const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** ボタンや画像に使ってよい URL(http / https、またはサイト内の / と # 始まり)。それ以外は空にする */
export function safeUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim().slice(0, 500) : "";
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  if (/^[/#][^\s]*$/.test(s) && !s.startsWith("//")) return s;
  return "";
}

export function normalizeButton(v: unknown, d: LpButton): LpButton {
  const o = obj(v);
  // 以前の「Google の口コミを書くページ」(review)のボタンは、文字ごと既定のボタンに戻す(「口コミを書く」の文字のまま予約に飛ばないように)
  if (o.kind === "review") return { ...d };
  const kind = (LP_BUTTON_KINDS as readonly unknown[]).includes(o.kind) ? (o.kind as LpButtonKind) : d.kind;
  return { label: str(o.label, 40, d.label), kind, url: safeUrl(o.url) };
}

export const image = (v: unknown): string | null => safeUrl(v) || null;
export const ids = (v: unknown, max = 500): number[] => (Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isInteger(n) && (n as number) > 0))].slice(0, max) : []);
/** 一覧の項目を正規化する(配列でなければ空。上限を超えた分は捨てる) */
export const list = <T,>(v: unknown, max: number, fn: (o: Record<string, unknown>) => T | null): T[] =>
  (Array.isArray(v) ? v : [])
    .slice(0, max)
    .map((x) => fn(obj(x)))
    .filter((x): x is T => x !== null);

/** 一覧の項目から、決めた項目だけを取り出す(AI に見せる「今の内容」に使う) */
export const pickItems = <T extends object>(items: T[], keys: (keyof T)[]) => items.map((x) => Object.fromEntries(keys.map((k) => [k, x[k]])));
