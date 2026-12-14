import type { ItemKind, ReservationChannel, ReservationStatus } from "@/db/schema";

export const STATUS_LABELS: Record<ReservationStatus, string> = {
  requested: "承認待ち",
  proposed: "日時提案中",
  booked: "予約",
  checked_in: "来店済",
  in_service: "施術中",
  done: "会計済",
  cancelled: "キャンセル",
  no_show: "無断キャンセル",
  declined: "お断り",
};

export type TagTone = "blue" | "purple" | "green" | "red" | "orange" | "amber" | "teal" | "yellow" | "neutral";

/** タグ色(globals.css の --tag-{tone}-*)。暗い/淡い背景 + 枠 + 文字色の組 */
export function tagStyle(tone: TagTone): React.CSSProperties {
  return {
    color: `var(--tag-${tone}-text)`,
    background: `var(--tag-${tone}-bg)`,
    borderColor: `var(--tag-${tone}-border)`,
  };
}

export const STATUS_TONES: Record<ReservationStatus, TagTone> = {
  requested: "orange",
  proposed: "purple",
  booked: "blue",
  checked_in: "teal",
  in_service: "amber",
  done: "green",
  cancelled: "neutral",
  no_show: "red",
  declined: "neutral",
};

/** 枠を使っていない(キャンセル・無断・お断り) */
export const INACTIVE_STATUSES = ["cancelled", "no_show", "declined"] as const satisfies readonly ReservationStatus[];
export const isInactiveStatus = (s: ReservationStatus) => (INACTIVE_STATUSES as readonly ReservationStatus[]).includes(s);

export function statusStyle(status: ReservationStatus): React.CSSProperties {
  return tagStyle(STATUS_TONES[status]);
}

export const CHANNEL_LABELS: Record<ReservationChannel, string> = {
  phone: "電話",
  walk_in: "店頭",
  line: "LINE",
  web: "Web",
};

export const MENU_CATEGORY_LABELS: Record<string, string> = {
  cut: "カット",
  color: "カラー",
  perm: "パーマ",
  treatment: "トリートメント・スパ",
  other: "その他",
};

/** カテゴリ名の表示。辞書そのものが持つ項目だけを使い、知らない名前(MyCRM から来た `__proto__` `constructor` など)は、その文字のまま返す */
export function menuCategoryLabel(category: string): string {
  return Object.hasOwn(MENU_CATEGORY_LABELS, category) ? MENU_CATEGORY_LABELS[category] : category;
}

export const MENU_CATEGORIES = ["cut", "color", "perm", "treatment", "other"] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

/** 以前のプリセット名(青・紫…)を色コードに読み替える(古い設定値・予約の色) */
const LEGACY_TONE_HEX: Record<string, string> = {
  blue: "#3b6fe0",
  purple: "#7c5cd6",
  teal: "#1f9e8c",
  green: "#2f9e5b",
  yellow: "#d4b106",
  orange: "#e8832a",
  red: "#d9484f",
  amber: "#d89b22",
  neutral: "#8a8f98",
};

/** 色コード(#rrggbb)に正規化する。プリセット名も受け付ける。それ以外は null */
export function normalizeColor(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return LEGACY_TONE_HEX[s] ?? null;
}

export type CategoryColors = Record<MenuCategory, string>;
export const DEFAULT_CATEGORY_COLORS: CategoryColors = {
  cut: LEGACY_TONE_HEX.blue,
  color: LEGACY_TONE_HEX.purple,
  perm: LEGACY_TONE_HEX.teal,
  treatment: LEGACY_TONE_HEX.green,
  other: LEGACY_TONE_HEX.neutral,
};
export function normalizeCategoryColors(v: unknown): CategoryColors {
  const src = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_CATEGORY_COLORS };
  for (const c of MENU_CATEGORIES) {
    const hex = normalizeColor(src[c]);
    if (hex) out[c] = hex;
  }
  return out;
}
/** 予約ブロックの色: 先頭メニューのカテゴリの色(カテゴリ不明はその他の色) */
export function categoryColor(category: string | null | undefined, colors: CategoryColors): string {
  return (MENU_CATEGORIES as readonly string[]).includes(category ?? "") ? colors[category as MenuCategory] : colors.other;
}

export const KIND_TONES: Record<ItemKind, TagTone> = { material: "purple", retail: "blue", supply: "neutral" };
