// サロン時代から残している API のオン・オフ。既定はすべてオフで、オーナー(Godmode)が設定 → API で 1 つずつ切り替える。
// 純粋な関数だけ(ルート・設定画面・テストから使う)。
// ここに無い API(Instagram・Google の接続、cron、ファビコン、バージョン、監査ログの CSV)は、CMS の機能なのでいつも使える

export const API_SWITCH_KEYS = ["line", "book", "checkin", "export", "purchases", "sms"] as const;
export type ApiSwitchKey = (typeof API_SWITCH_KEYS)[number];
export type ApiSwitches = Record<ApiSwitchKey, boolean>;

export type ApiSwitchInfo = { key: ApiSwitchKey; label: string; description: string; paths: readonly string[] };

export const API_SWITCHES: readonly ApiSwitchInfo[] = [
  { key: "line", label: "LINE ログイン", description: "お客様の LINE ログイン(ログイン・コールバック・LIFF)", paths: ["/api/auth/line"] },
  { key: "book", label: "予約の写真", description: "予約に付いた写真の取り出し", paths: ["/api/book"] },
  { key: "checkin", label: "チェックイン", description: "来店チェックインの新着の取得", paths: ["/api/checkin"] },
  {
    key: "export",
    label: "CSV 出力",
    description: "顧客・会計・日報・在庫・現金の CSV(監査ログの CSV はいつも使えます)",
    paths: ["/api/export/cash", "/api/export/customers", "/api/export/daily", "/api/export/inventory", "/api/export/sales"],
  },
  { key: "purchases", label: "仕入伝票の写真", description: "仕入伝票の写真の取り出し", paths: ["/api/purchases"] },
  { key: "sms", label: "SMS の配信結果", description: "SMSLINK からの配信結果の受け取り(Webhook)", paths: ["/api/sms"] },
];

/** 既定はすべてオフ */
export const DEFAULT_API_SWITCHES: ApiSwitches = Object.fromEntries(API_SWITCH_KEYS.map((k) => [k, false])) as ApiSwitches;

/** 保存した値を読む。知らないキー・true 以外の値はオフ */
export function normalizeApiSwitches(value: unknown): ApiSwitches {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(API_SWITCH_KEYS.map((k) => [k, v[k] === true])) as ApiSwitches;
}

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** その URL を切り替える API(切り替えの対象でなければ null) */
export function apiSwitchFor(pathname: string): ApiSwitchKey | null {
  return API_SWITCHES.find((s) => s.paths.some((p) => under(pathname, p)))?.key ?? null;
}
