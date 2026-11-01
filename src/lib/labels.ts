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

export const MENU_CATEGORIES = ["cut", "color", "perm", "treatment", "other"] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

/** 設定で選べるカテゴリ色(タイムラインの予約ブロックの色) */
export const CATEGORY_TONE_OPTIONS: { tone: TagTone; label: string }[] = [
  { tone: "blue", label: "青" },
  { tone: "purple", label: "紫" },
  { tone: "teal", label: "青緑" },
  { tone: "green", label: "緑" },
  { tone: "yellow", label: "黄" },
  { tone: "orange", label: "オレンジ" },
  { tone: "red", label: "赤" },
  { tone: "neutral", label: "グレー" },
];
export const TAG_TONES = CATEGORY_TONE_OPTIONS.map((o) => o.tone);
export const isTagTone = (v: unknown): v is TagTone => typeof v === "string" && (TAG_TONES as string[]).includes(v);

export type CategoryColors = Record<MenuCategory, TagTone>;
export const DEFAULT_CATEGORY_COLORS: CategoryColors = {
  cut: "blue",
  color: "purple",
  perm: "teal",
  treatment: "green",
  other: "neutral",
};
export function normalizeCategoryColors(v: unknown): CategoryColors {
  const src = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_CATEGORY_COLORS };
  for (const c of MENU_CATEGORIES) if (isTagTone(src[c])) out[c] = src[c];
  return out;
}
/** 予約ブロックの色: 先頭メニューのカテゴリの色(カテゴリ不明はその他の色) */
export function categoryTone(category: string | null | undefined, colors: CategoryColors): TagTone {
  return (MENU_CATEGORIES as readonly string[]).includes(category ?? "") ? colors[category as MenuCategory] : colors.other;
}

export const KIND_TONES: Record<ItemKind, TagTone> = { material: "purple", retail: "blue", supply: "neutral" };
