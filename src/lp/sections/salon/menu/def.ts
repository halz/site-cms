import { bool, EYEBROW_MAX, ids, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

export type MenuProps = { eyebrow: string; heading: string; lead: string; hiddenMenuIds: number[]; showDuration: boolean; note: string };

/** メニュー・料金: MyCRM のメニューを自動で表示(載せないメニューだけを LP で選ぶ。メニューは MyCRM と連携しているときだけ使える) */
export const menu = defineSection<"menu", MenuProps, "menus">({
  type: "menu",
  label: "メニュー・料金",
  description: "MyCRM に登録したメニュー・料金を自動で表示",
  variants: [
    { id: "list", label: "一覧表" },
    { id: "columns", label: "2 列の一覧" },
    { id: "cards", label: "カード" },
  ],
  defaults: () => ({ eyebrow: "", heading: "メニュー・料金", lead: "", hiddenMenuIds: [], showDuration: false, note: "表示は税込価格です。髪の長さや状態によって変わる場合があります。" }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
    heading: str(o.heading, 80, d.heading),
    lead: str(o.lead, 400, d.lead),
    hiddenMenuIds: ids(o.hiddenMenuIds),
    showDuration: bool(o.showDuration, d.showDuration),
    note: str(o.note, 400, d.note),
  }),
  needs: ["menus"],
  rich: ["lead", "note"],
  headerLinkLabel: "メニュー",
  headerLinkDefault: true,
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "説明文" },
      { path: "note", label: "注記" },
    ],
    current: (p) => ({ heading: p.heading, lead: p.lead, note: p.note, showDuration: p.showDuration }),
  },
});
