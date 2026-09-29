import type { ReservationChannel, ReservationStatus } from "@/db/schema";

export const STATUS_LABELS: Record<ReservationStatus, string> = {
  booked: "予約",
  in_service: "施術中",
  done: "会計済",
  cancelled: "キャンセル",
  no_show: "無断キャンセル",
};

/** globals.css の --st-* 変数 */
export const STATUS_VARS: Record<ReservationStatus, string> = {
  booked: "booked",
  in_service: "in-service",
  done: "done",
  cancelled: "cancelled",
  no_show: "no-show",
};

export function statusStyle(status: ReservationStatus): React.CSSProperties {
  const v = STATUS_VARS[status];
  return { color: `var(--st-${v})`, background: `var(--st-${v}-bg)`, borderColor: `var(--st-${v})` };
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
