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

export const KIND_TONES: Record<ItemKind, TagTone> = { material: "purple", retail: "blue", supply: "neutral" };
