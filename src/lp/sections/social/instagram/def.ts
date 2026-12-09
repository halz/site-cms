import { bool, EYEBROW_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** 接続した Instagram の新しい投稿を並べる(Instagram・Google 連携)。count = 並べる数 */
export type InstagramProps = { eyebrow: string; heading: string; lead: string; count: number; showButton: boolean; buttonLabel: string };
export const INSTAGRAM_COUNTS = [3, 6, 9, 12] as const;

export const instagram = defineSection<"instagram", InstagramProps, "instagram">({
  type: "instagram",
  label: "Instagram",
  description: "接続した Instagram の新しい投稿を自動で並べる",
  variants: [
    { id: "grid", label: "グリッド" },
    { id: "scroll", label: "横に流す" },
  ],
  // Instagram は新しい投稿 3 件を並べるのが基本(並べる数はあとから変えられる)
  defaults: () => ({ eyebrow: "", heading: "Instagram", lead: "", count: 3, showButton: true, buttonLabel: "Instagram をフォロー" }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
    heading: str(o.heading, 80, d.heading),
    lead: str(o.lead, 400, d.lead),
    count: (INSTAGRAM_COUNTS as readonly number[]).includes(o.count as number) ? (o.count as number) : d.count,
    showButton: bool(o.showButton, d.showButton),
    buttonLabel: str(o.buttonLabel, 40, d.buttonLabel),
  }),
  needs: ["instagram"],
  rich: ["lead"],
  headerLinkLabel: "Instagram",
  addGroup: "integration",
  status: ({ instagram: ig }) => ({
    ok: Boolean(ig),
    text: ig?.connected
      ? `@${ig.username} の投稿 ${ig.posts.length} 件を使えます`
      : ig
        ? `@${ig.username} へのリンク・フォローのボタンを使えます（投稿を並べるには接続が必要）`
        : "Instagram が未設定です。アカウント名を入れるか接続すると使えます",
    fix: "instagram",
  }),
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "説明文" },
      { path: "buttonLabel", label: "ボタンの文字" },
    ],
    current: (p) => ({ heading: p.heading, lead: p.lead, buttonLabel: p.buttonLabel, showButton: p.showButton }),
  },
});
