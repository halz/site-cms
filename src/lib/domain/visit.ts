/** 予約のメニュー名をつなげた表示 */
export function menuLabel(menus: { name: string }[]): string {
  return menus.map((m) => m.name).join("・") || "メニュー未設定";
}

/**
 * 来店の内容。会計があれば会計の明細(施術・物販。割引は除く)を、なければ予約のメニューを出す。
 * 会計で施術を差し替えた(例: カット → コーンロウ)とき、履歴に実際の内容が出るように
 */
export function visitLabel(r: { menus: { name: string }[]; sale?: { items?: { kind: string; name: string }[] } | null }): string {
  const names = (r.sale?.items ?? []).filter((i) => i.kind !== "discount").map((i) => i.name);
  return names.length ? [...new Set(names)].join("・") : menuLabel(r.menus);
}
