export type TemplateVars = Record<string, string | number | undefined | null>;

/** "{name}様" のような差し込み。未定義の変数は空文字にする */
export function renderTemplate(template: string, vars: TemplateVars): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = vars[key];
    return v === undefined || v === null ? "" : String(v);
  });
}

export const TEMPLATE_VARIABLES: Record<string, string> = {
  name: "お客様のお名前",
  shop: "店舗名",
  shopPhone: "店舗電話番号",
  date: "予約日 (例: 10/3(土))",
  time: "予約時刻 (例: 14:00)",
  menu: "メニュー名",
  lastMenu: "前回メニュー",
  days: "前回来店からの日数",
  reason: "お断りの理由・提案のひとこと（Web 予約）",
  origDate: "提案前のご希望日（Web 予約の日時提案）",
  origTime: "提案前のご希望時刻（Web 予約の日時提案）",
  url: "お客様のマイページ URL（Web 予約の日時提案）",
  reviewUrl: "Google の口コミを書くページの URL（設定 → Instagram・Google。LP 作成がオンのとき）",
};
