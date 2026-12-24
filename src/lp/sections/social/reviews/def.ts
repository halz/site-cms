import { bool, EYEBROW_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import type { LpReview } from "@/lp/core/sources";

/**
 * Google の口コミをカードで並べる(Google ビジネスプロフィールから取り込んだ口コミ)。
 * sort = rating: 新しい口コミ(REVIEW_POOL 件)の中から評価の高い順 / recent: 新しい順。count = 並べる数
 */
export type ReviewsProps = { eyebrow: string; heading: string; lead: string; count: number; sort: "rating" | "recent"; showSummary: boolean; showNames: boolean; linkLabel: string };
export const REVIEW_COUNTS = [3, 6] as const;
/** 「評価の高い順」で選ぶ元にする、新しい口コミの数(古い口コミばかりにならないように) */
export const REVIEW_POOL = 20;
/** Places API の道で出せる件数の上限(Google が返すのは最大 5 件) */
export const PLACES_REVIEW_COUNT = 5;
const PLACES_NEEDS = { place: "お店の場所", key: "提供側の Places API キー" } as const;
const PLACES_PAUSED = {
  zero: "月の上限が 0（使わない）になっています。公開ページには、Google へのリンクだけが出ます",
  reached: "今月は読み込みの上限に達しました。今月の公開ページには、Google へのリンクだけが出ます",
} as const;

function missingText(missing: ("off" | keyof typeof PLACES_NEEDS)[]) {
  const needs = missing.flatMap((m) => (m === "off" ? [] : [PLACES_NEEDS[m]])).join("と");
  const off = missing.includes("off") ? "提供側がオンにする必要があります" : "";
  return `口コミを出すには、${needs && off ? `${needs}が必要で、${off}` : off || `${needs}が必要です`}（Google ビジネスプロフィールを接続しても出せます）`;
}

export const reviews = defineSection<"reviews", ReviewsProps, "googleReviews" | "googleReviewsMissing">({
  type: "reviews",
  label: "Google の口コミ",
  description: "Google の口コミをカードで並べる",
  variants: [
    { id: "cards", label: "カード" },
    { id: "scroll", label: "横に流す" },
  ],
  defaults: () => ({ eyebrow: "", heading: "Google の口コミ", lead: "", count: 3, sort: "rating", showSummary: true, showNames: true, linkLabel: "Google ですべての口コミを見る" }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
    heading: str(o.heading, 80, d.heading),
    lead: str(o.lead, 400, d.lead),
    count: (REVIEW_COUNTS as readonly number[]).includes(o.count as number) ? (o.count as number) : d.count,
    sort: o.sort === "recent" || o.sort === "rating" ? o.sort : d.sort,
    showSummary: bool(o.showSummary, d.showSummary),
    showNames: bool(o.showNames, d.showNames),
    linkLabel: str(o.linkLabel, 40, d.linkLabel),
  }),
  needs: ["googleReviews"],
  rich: ["lead"],
  headerLinkLabel: "口コミ",
  addGroup: "integration",
  status: ({ googleReviews: g, googleReviewsMissing: missing = ["place", "key"] }) => ({
    ok: g?.via === "places" ? !g.paused : Boolean(g?.items.length),
    text:
      g?.via === "places"
        ? g.paused
          ? PLACES_PAUSED[g.paused]
          : `公開ページで、Google マップの口コミが最大 ${PLACES_REVIEW_COUNT} 件入ります`
        : g
          ? g.items.length
            ? `本文のある口コミ ${g.items.length} 件から並べます${g.average != null ? `（平均 ★${g.average.toFixed(1)}）` : ""}`
            : "本文のある口コミがまだありません"
          : missingText(missing),
    fix: "google",
  }),
  // Google の口コミの本文は AI に見せない・変えない(見出し・説明・リンクの文字だけ)
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "説明文" },
      { path: "linkLabel", label: "Google へのリンクの文字" },
    ],
    current: (p) => ({ heading: p.heading, lead: p.lead, linkLabel: p.linkLabel }),
  },
});

/** 口コミセクションに出す口コミ(評価の高い順 = 星の多い順、同じなら新しい順) */
export function pickReviews(items: LpReview[], sort: ReviewsProps["sort"], count: number): LpReview[] {
  const pool = [...items].sort((a, b) => b.date.localeCompare(a.date)).slice(0, REVIEW_POOL);
  if (sort === "rating") pool.sort((a, b) => b.stars - a.stars || b.date.localeCompare(a.date));
  return pool.slice(0, count);
}
