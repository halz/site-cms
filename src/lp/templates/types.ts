// 見本(テンプレート)の型。純粋なデータだけ(画面・DB・サーバーを読まない)。
// 見本は「セクションの並び + 各セクションのデザイン案 + サンプルの文章 + 配色など」。写真は持たない(写真なしで成り立つデザイン案を選ぶ)

import type { LpHeader, LpSectionProps, LpSectionType } from "@/lp/core/doc";
import type { LpColor, LpDensity, LpStyleId } from "@/lp/core/style";

export type LpTemplateIndustry = "salon" | "sign" | "restaurant";

/** 見本の 1 セクション。props は一部だけ書く(書かなかった欄は、その種類の既定の内容) */
export type LpTemplateSection = { type: LpSectionType; variant: string; props: Record<string, unknown> };

/** 型の合う props を書くための入口(欄の名前・型を間違えると型のエラーになる) */
export const templateSection = <T extends LpSectionType>(type: T, variant: string, props: Partial<LpSectionProps[T]>): LpTemplateSection => ({ type, variant, props });

/**
 * 見本の見た目(設計 9 章の表 A)。新方式のページ(style あり・書体はスタイルの書体)として作る。
 * fixedCta: bottom / side = 画面に固定するボタン(下の帯・横)/ auto = 下の帯 + ヘッダーのボタン / header = 固定せず、ヘッダーのボタンだけ
 */
export type LpTemplateDesign = {
  style: LpStyleId;
  color: LpColor;
  density: LpDensity;
  fixedCta: "bottom" | "side" | "auto" | "header";
};

export type LpTemplate = {
  /** 見本の ID(固定。作ったページの doc.sample.template に残る) */
  id: string;
  industry: LpTemplateIndustry;
  /** カードの名前(12 字まで) */
  label: string;
  /** カードの 1 行の説明(30 字まで) */
  summary: string;
  /** カードのタグ(3 つまで・8 字まで) */
  tags: string[];
  /** スタイル・色・余白・固定ボタン(表 A) */
  design: LpTemplateDesign;
  /** ヘッダーの出し方の違い(ほかは既定) */
  header: Partial<Pick<LpHeader, "show" | "style" | "tone" | "phone" | "hours">>;
  /** ヘッダーのページ内のリンクにする種類(ページの上から見て最初の 1 つずつ。写真が無いと出ないギャラリーは選ばない) */
  headerLinks: LpSectionType[];
  sections: LpTemplateSection[];
  /** 縮小表示・「大きく見る」に出す「例」の店の情報(お店の情報がまだ空のときだけ使う) */
  sampleShop: { name: string; address: string; phone: string; openMin: number; closeMin: number; closedWeekdays: number[] };
};

/** 業種(見本の絞り込み)。businessKind はサイトの設定の「業種」に入れる文字 */
export const LP_TEMPLATE_INDUSTRIES: { id: LpTemplateIndustry; label: string; businessKind: string }[] = [
  { id: "salon", label: "サロン", businessKind: "美容室・サロン" },
  { id: "sign", label: "看板屋", businessKind: "看板・サイン製作" },
  { id: "restaurant", label: "飲食", businessKind: "飲食店" },
];

/** 人・スタッフの SNS のリンク(見本では空。人の欄は、リンクが 2 つ並ぶ形で保存される) */
export const NO_LINKS = [
  { kind: "instagram", url: "" },
  { kind: "x", url: "" },
] as const satisfies readonly { kind: string; url: string }[];
