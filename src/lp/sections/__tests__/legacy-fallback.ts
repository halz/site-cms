// 保存済みのページの正規化で、値が欠けていた(壊れた値・足りない値)ときに出る文章は、これまでの既定のまま(P6b)。
// 新しく足すセクションの既定の文章(defaults)は、お店の人への指示文をやめて、サンプルの文章に直した。そのため、正規化の「欠けたとき」は、defaults ではなく、
// main(5a4d8bb)の既定の値そのもの(ここに書き写したもの)になる。保存済みのページの表示が変わらないことを固定する
import type { LpSectionType } from "@/lp/core/doc";

const row = (name: string, extra: Record<string, unknown>) => ({ name, price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "", tag: "", photo: null, photoAlt: "", ...extra });

export const LEGACY_FALLBACK: Partial<Record<LpSectionType, Record<string, unknown>>> = {
  price: {
    categories: [
      {
        name: "基本メニュー",
        note: "",
        rows: [
          row("メニュー名 A", { duration: "約◯分", desc: "含まれる内容や条件を 1 行で書きます。" }),
          row("メニュー名 B", { from: true, duration: "約◯分", desc: "「〜」を付けると「◯円から」の表示になります。" }),
          row("メニュー名 C", { desc: "数字と条件を入れると、選びやすくなります。" }),
        ],
      },
    ],
    footnote: "キャンセル料・追加料金などの条件があれば、ここに書きます。",
  },
  info: {
    rows: [
      { label: "お支払い", value: "現金・クレジットカードなど（使える方法を書きます）", kind: "text" },
      { label: "駐車場", value: "◯台あり（無ければ「なし」と書きます）", kind: "text" },
      { label: "ご予約", value: "◯日前までにご連絡ください", kind: "text" },
    ],
  },
  news: {
    items: [
      { date: "", title: "お知らせのタイトル（例: 年末年始の営業について）", body: "お知らせの内容を、短く書きます。", tag: "営業", url: "", image: null, imageAlt: "" },
      { date: "", title: "お知らせのタイトル（例: 新メニューのご案内）", body: "", tag: "新着", url: "", image: null, imageAlt: "" },
    ],
  },
};
/** 欠けたとき(正規化の結果)の期待: 新しい既定の内容のうち、これまでの文章に固定したものを入れ替える */
export const withLegacyFallback = <T extends object>(type: LpSectionType, def: T): T => ({ ...def, ...LEGACY_FALLBACK[type] });
