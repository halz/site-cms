import { bool, list, LP_LIST_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** 値の種類。tel = 電話(押すと発信) / mail = メール / url = ほかのページへのリンク / text = ただの文章 */
export const INFO_KINDS = ["text", "tel", "mail", "url"] as const;
export type InfoKind = (typeof INFO_KINDS)[number];

/** 入力の上限(デザイン仕様 2.2) */
export const INFO_LIMITS = { eyebrow: 24, heading: 24, lead: 60, label: 8, value: 120, note: 80 } as const;

export type InfoRow = { label: string; value: string; kind: InfoKind };
/** shopRows = 「設定 → 店舗情報」の住所・電話・営業時間・定休日を、表の先頭に自動で入れる(空の項目は出ない) */
export type InfoProps = { eyebrow: string; heading: string; lead: string; rows: InfoRow[]; shopRows: boolean; note: string };

export const newInfoRow = (): InfoRow => ({ label: "", value: "", kind: "text" });

/** 基本情報の表: 「項目名: 内容」の行を自由に並べる(店舗情報の自動表示つき) */
export const info = defineSection<"info", InfoProps, "map">({
  type: "info",
  label: "基本情報の表",
  description: "住所・営業時間のほか、駐車場・お支払いなどを表にまとめる",
  variants: [
    { id: "table", label: "表" },
    { id: "columns", label: "2 カラム" },
    { id: "panel", label: "表 + 地図の面" },
  ],
  // 例の数字・条件は「◯」で伏せてある(そのまま公開されても、本当の情報と誤解されないように)
  // お店の人への指示文ではなく、書いたあとの文章の見本にする(◯ が残っていれば「サンプルのまま」と数える)
  defaults: () => ({
    eyebrow: "INFO",
    heading: "基本情報",
    lead: "住所・営業時間のほか、ご利用の前に知っておきたいことをまとめました。",
    rows: [
      { label: "お支払い", value: "現金・クレジットカード・◯◯Pay", kind: "text" },
      { label: "駐車場", value: "◯台あり", kind: "text" },
      { label: "ご予約", value: "◯日前までにご連絡ください", kind: "text" },
    ],
    shopRows: true,
    note: "",
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, INFO_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, INFO_LIMITS.heading, d.heading),
    lead: str(o.lead, INFO_LIMITS.lead, d.lead),
    rows: Array.isArray(o.rows)
      ? list(o.rows, LP_LIST_MAX.infoRows, (x) => ({
          label: str(x.label, INFO_LIMITS.label),
          value: str(x.value, INFO_LIMITS.value),
          kind: (INFO_KINDS as readonly unknown[]).includes(x.kind) ? (x.kind as InfoKind) : "text",
        }))
      : [
          { label: "お支払い", value: "現金・クレジットカードなど（使える方法を書きます）", kind: "text" as const },
          { label: "駐車場", value: "◯台あり（無ければ「なし」と書きます）", kind: "text" as const },
          { label: "ご予約", value: "◯日前までにご連絡ください", kind: "text" as const },
        ], // 保存済みのページで rows が欠けていたときは、これまでの既定のまま(新しい既定の文章を直しても、保存済みの表示は変えない)
    shopRows: bool(o.shopRows, d.shopRows),
    note: str(o.note, INFO_LIMITS.note, d.note),
  }),
  needs: ["map"],
  lists: [
    { path: "rows", label: "項目", max: LP_LIST_MAX.infoRows, create: newInfoRow },
  ],
  rich: ["lead", "note"],
  factPaths: ["rows.*.value"],
  headerLinkLabel: "基本情報",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
      { path: "note", label: "補足" },
    ],
    // 電話・メール・URL の行の「内容」は事実(押すと発信・送信・移動する)なので、AI には見せず、書き直させない。
    // 文章(text)の行の内容と、すべての行の項目名だけを対象にする
    parts: (p) =>
      p.rows.flatMap((r, i) => [
        { path: `rows.${i}.label`, label: `項目 ${i + 1} の項目名` },
        ...(r.kind === "text" ? [{ path: `rows.${i}.value`, label: `項目 ${i + 1} の内容` }] : []),
      ]),
    current: (p) => ({
      heading: p.heading,
      lead: p.lead,
      note: p.note,
      rows: p.rows.map((r) => (r.kind === "text" ? { label: r.label, value: r.value } : { label: r.label })),
    }),
    note: "電話・メール・URL の行の内容は、AI は変えません。",
  },
});
